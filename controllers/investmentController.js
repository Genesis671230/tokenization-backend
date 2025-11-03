const Order = require('../model/schema/order');
const Investor = require('../model/schema/investor');
const SPV = require('../model/schema/spv');
const Token = require('../model/schema/token');
const AuditLog = require('../model/schema/auditLog');
const catchAsync = require('../utills/catchAsync');
const AppError = require('../utills/appError');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');

// Helper function to get request ID
const getRequestId = (req) => req.headers['x-request-id'] || uuidv4();

// Helper function to get investor jurisdiction from wallet
const getInvestorJurisdiction = async (walletAddress) => {
  try {
    const investor = await Investor.findOne({ wallet_address: walletAddress.toLowerCase() });
    return investor?.jurisdiction || 'AE'; // Default to UAE
  } catch (error) {
    return 'AE';
  }
};

// Helper function to check eligibility via existing KYC service
const checkTokenEligibility = async (walletAddress, tokenAddress) => {
  try {
    const response = await axios.get(
      `http://localhost:5001/api/v1/kyc/eligibility/${walletAddress}/${tokenAddress}`
    );
    return response.data;
  } catch (error) {
    console.error('Eligibility check failed:', error.message);
    return {
      success: false,
      data: {
        eligible: false,
        hasIdentity: false,
        reason: 'Eligibility check failed',
        requiredClaims: [],
        userClaims: [],
        missingClaims: []
      }
    };
  }
};

// Create new investment order
exports.createOrder = catchAsync(async (req, res, next) => {
  const {
    investor_wallet,
    token_address,
    investment_amount,
    investment_currency = 'USD',
    payment_method = 'wallet',
    network_id = null,
    delivery_address = null
  } = req.body;

  const requestId = getRequestId(req);
  
  // Validate required fields
  if (!investor_wallet || !token_address || !investment_amount) {
    return next(new AppError('Missing required fields: investor_wallet, token_address, investment_amount', 400));
  }

  // Normalize addresses
  const normalizedWallet = investor_wallet;
  const normalizedToken = token_address;
  const normalizedDelivery = delivery_address ? delivery_address : normalizedWallet;

  // Get token information
  const token = await Token.findOne({ address: normalizedToken });
  if (!token) {
    return next(new AppError('Token not found', 404));
  }

  // Get SPV information (if token has spvId field)
  if (token.spvId) {
    const spv = await SPV.findById(token.spvId);
    if (!spv) {
      return next(new AppError('Token issuer (SPV) not found', 404));
    }

    // Check SPV validity for token issuance
    const spvValidation = spv.isValidForTokenIssuance();
    if (!spvValidation.valid) {
      await AuditLog.createEntry({
        action: 'ORDER_CREATE',
        actor: { type: 'investor', wallet_address: normalizedWallet },
        entity: { type: 'order', id: 'failed', description: 'SPV validation failed' },
        request_id: requestId,
        result: 'failure',
        error_code: 'SPV_INVALID',
        error_message: `SPV not valid for token issuance: ${JSON.stringify(spvValidation.reasons)}`,
        regulatory_event: true
      });
      return next(new AppError('Token issuer is not authorized for token issuance', 400));
    }
  }

  // Check eligibility
  const eligibilityResult = await checkTokenEligibility(normalizedWallet, normalizedToken);
  if (!eligibilityResult.success || !eligibilityResult.data.eligible) {
    await AuditLog.createEntry({
      action: 'ELIGIBILITY_CHECK',
      actor: { type: 'investor', wallet_address: normalizedWallet },
      entity: { type: 'order', id: 'failed', description: 'Eligibility check failed' },
      request_id: requestId,
      result: 'failure',
      error_code: 'NOT_ELIGIBLE',
      error_message: eligibilityResult.data.reason || 'Not eligible',
      regulatory_event: true,
      metadata: { eligibility_data: eligibilityResult.data }
    });
    return next(new AppError(`Investment not permitted: ${eligibilityResult.data.reason}`, 403));
  }

  // Get investor jurisdiction
  const jurisdiction = await getInvestorJurisdiction(normalizedWallet)||'AE';

  // Validate investment limits
  const minInvestment = parseFloat(token.minInvestment || '0');
  const maxInvestment = parseFloat(token.maxInvestment || '1000000000');
  
  if (investment_amount < minInvestment || investment_amount > maxInvestment) {
    return next(new AppError(
      `Investment amount must be between ${minInvestment} and ${maxInvestment} ${investment_currency}`, 
      400
    ));
  }

  // Calculate token amount and fees
  const tokenPrice = parseFloat(token.initialPrice || '1');
  const totalFees = 0; // Calculate based on fee structure if needed
  const netInvestment = investment_amount - totalFees;
  const expectedTokenAmount = (netInvestment / tokenPrice).toString();

  // Create order
  const orderData = {
    investor_wallet: normalizedWallet,
    investor_identity: eligibilityResult.data.identityAddress,
    token_address: normalizedToken,
    token_symbol: token.symbol,
    // spv_id: spv||"spv_1",
    investment_amount,
    investment_currency,
    token_price: tokenPrice,
    expected_token_amount: expectedTokenAmount,
    total_fees: totalFees,
    net_investment: netInvestment,
    payment_details: {
      method: payment_method,
      network_id: network_id
    },
    eligibility_snapshot: eligibilityResult.data,
    jurisdiction: jurisdiction||'AE',
    delivery_address: normalizedDelivery,
    created_by: 'investor'
  };

  const order = await Order.create(orderData);

  // Create audit log
  await AuditLog.createEntry({
    action: 'ORDER_CREATE',
    actor: { 
      type: 'investor', 
      wallet_address: normalizedWallet,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    },
    entity: { 
      type: 'order', 
      id: order._id.toString(),
      description: `Order for ${expectedTokenAmount} ${token.symbol} tokens`
    },
    request_id: requestId,
    jurisdiction: 'AE',
    regulatory_event: true,
    result: 'success',
    metadata: {
      token_address: normalizedToken,
      investment_amount,
      investment_currency,
      expected_tokens: expectedTokenAmount
    },
    tags: ['investment', 'order_creation', jurisdiction.toLowerCase()]
  });

  res.status(201).json({
    success: true,
    data: {
      order: {
        id: order._id,
        order_number: order.order_number,
        status: order.status,
        investment_amount: order.investment_amount,
        investment_currency: order.investment_currency,
        expected_token_amount: order.expected_token_amount,
        token_symbol: order.token_symbol,
        eligibility: {
          eligible: eligibilityResult.data.eligible,
          missing_claims: eligibilityResult.data.missingClaims
        },
        created_at: order.createdAt
      }
    }
  });
});

// Update order status
exports.updateOrderStatus = catchAsync(async (req, res, next) => {
  const { orderId } = req.params;
  const { status, payment_tx_hash, allocation_tx_hash, notes, reason } = req.body;
  
  const requestId = getRequestId(req);
  const changedBy = req.user?.wallet_address || req.body.changed_by || 'system';

  const order = await Order.findById(orderId);
  if (!order) {
    return next(new AppError('Order not found', 404));
  }

  // Validate status transition
  if (!order.canTransitionTo(status)) {
    return next(new AppError(
      `Invalid status transition from ${order.status} to ${status}`, 
      400
    ));
  }

  const previousStatus = order.status;
  const updateData = { status };

  // Handle specific status updates
  switch (status) {
    case 'payment_confirmed':
      if (payment_tx_hash) {
        updateData['payment_details.tx_hash'] = payment_tx_hash.toLowerCase();
        updateData['payment_details.confirmed_at'] = new Date();
      }
      break;
    case 'allocated':
      if (allocation_tx_hash) {
        updateData.allocation_tx_hash = allocation_tx_hash.toLowerCase();
        updateData.allocation_date = new Date();
        updateData.allocated_token_amount = order.expected_token_amount;
      }
      break;
    case 'approved':
      updateData.approved_by = changedBy;
      break;
  }

  // Update order
  await order.updateStatus(status, changedBy, reason, notes);
  Object.assign(order, updateData);
  await order.save();

  // Create audit log
  await AuditLog.createEntry({
    action: 'ORDER_STATUS_CHANGE',
    actor: { 
      type: 'system', // or 'admin' based on who's updating
      id: changedBy,
      ip_address: req.ip
    },
    entity: { 
      type: 'order', 
      id: order._id.toString(),
      description: `Order ${order.order_number}`
    },
    diff: {
      before: { status: previousStatus },
      after: { status: status },
      changes: [{
        field: 'status',
        old_value: previousStatus,
        new_value: status
      }]
    },
    request_id: requestId,
    jurisdiction: order.jurisdiction,
    regulatory_event: ['approved', 'rejected', 'allocated', 'settled'].includes(status),
    result: 'success',
    metadata: {
      payment_tx_hash,
      allocation_tx_hash,
      notes,
      reason
    }
  });

  res.status(200).json({
    success: true,
    data: {
      order: {
        id: order._id,
        order_number: order.order_number,
        status: order.status,
        settlement_status: order.settlement_status,
        updated_at: order.updatedAt
      }
    }
  });
});

// Get orders by investor
exports.getOrdersByInvestor = catchAsync(async (req, res, next) => {
  const { investorWallet } = req.params;
  const { status, token_symbol, page = 1, limit = 20 } = req.query;

  const filter = {
    investor_wallet: investorWallet.toLowerCase()
  };

  if (status) filter.status = status;
  if (token_symbol) filter.token_symbol = token_symbol.toUpperCase();

  const orders = await Order.find(filter)
    .populate('spv_id', 'legal_name jurisdiction')
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Order.countDocuments(filter);

  res.status(200).json({
    success: true,
    data: {
      orders: orders.map(order => ({
        id: order._id,
        order_number: order.order_number,
        status: order.status,
        settlement_status: order.settlement_status,
        token_symbol: order.token_symbol,
        investment_amount: order.investment_amount,
        investment_currency: order.investment_currency,
        expected_token_amount: order.expected_token_amount,
        allocated_token_amount: order.allocated_token_amount,
        spv: order.spv_id,
        compliance_status: order.getComplianceStatus(),
        created_at: order.createdAt,
        updated_at: order.updatedAt
      })),
      pagination: {
        current_page: parseInt(page),
        total_pages: Math.ceil(total / limit),
        total_orders: total,
        has_next: page < Math.ceil(total / limit),
        has_prev: page > 1
      }
    }
  });
});

// Get orders by SPV (issuer)
exports.getOrdersBySPV = catchAsync(async (req, res, next) => {
  const { spvId } = req.params;
  const { status, token_address, page = 1, limit = 20 } = req.query;

  const filter = { spv_id: spvId };
  if (status) filter.status = status;
  if (token_address) filter.token_address = token_address.toLowerCase();

  const orders = await Order.find({})
    // .populate('spv_id', 'legal_name jurisdiction')
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Order.countDocuments();

  // Calculate aggregations
  const aggregations = await Order.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        total_investment: { $sum: '$investment_amount' },
        total_orders: { $sum: 1 },
        total_allocated: { 
          $sum: { 
            $cond: [
              { $in: ['$status', ['allocated', 'settled']] },
              '$investment_amount',
              0
            ]
          }
        }
      }
    }
  ]);

  const stats = aggregations[0] || {
    total_investment: 0,
    total_orders: 0,
    total_allocated: 0
  };

  res.status(200).json({
    success: true,
    data: {
      orders,
      statistics: stats,
      pagination: {
        current_page: parseInt(page),
        total_pages: Math.ceil(total / limit),
        total_orders: total
      }
    }
  });
});

// Get order details
exports.getOrderDetails = catchAsync(async (req, res, next) => {
  const { orderId } = req.params;

  const order = await Order.findById(orderId)
    .populate('spv_id', 'legal_name jurisdiction entity_type')
    .lean();

  if (!order) {
    return next(new AppError('Order not found', 404));
  }

  // Get related audit logs
  const auditLogs = await AuditLog.find({
    'entity.type': 'order',
    'entity.id': orderId
  }).sort({ timestamp: -1 }).limit(10);

  res.status(200).json({
    success: true,
    data: {
      order: {
        ...order,
        compliance_status: order.getComplianceStatus ? order.getComplianceStatus() : null
      },
      audit_trail: auditLogs.map(log => ({
        action: log.action,
        timestamp: log.timestamp,
        actor: log.actor,
        result: log.result,
        metadata: log.metadata
      }))
    }
  });
});

// Cancel order
exports.cancelOrder = catchAsync(async (req, res, next) => {
  const { orderId } = req.params;
  const { reason, notes } = req.body;
  
  const requestId = getRequestId(req);
  const cancelledBy = req.user?.wallet_address || req.body.cancelled_by || 'system';

  const order = await Order.findById(orderId);
  if (!order) {
    return next(new AppError('Order not found', 404));
  }

  // Check if order can be cancelled
  if (!order.canTransitionTo('cancelled')) {
    return next(new AppError(
      `Order in status '${order.status}' cannot be cancelled`, 
      400
    ));
  }

  const previousStatus = order.status;
  await order.updateStatus('cancelled', cancelledBy, reason, notes);

  // Create audit log
  await AuditLog.createEntry({
    action: 'ORDER_CANCEL',
    actor: { 
      type: 'investor', 
      wallet_address: order.investor_wallet,
      ip_address: req.ip
    },
    entity: { 
      type: 'order', 
      id: order._id.toString(),
      description: `Order ${order.order_number} cancelled`
    },
    diff: {
      before: { status: previousStatus },
      after: { status: 'cancelled' },
      changes: [{
        field: 'status',
        old_value: previousStatus,
        new_value: 'cancelled'
      }]
    },
    request_id: requestId,
    jurisdiction: order.jurisdiction,
    regulatory_event: true,
    result: 'success',
    metadata: { reason, notes }
  });

  res.status(200).json({
    success: true,
    data: {
      order: {
        id: order._id,
        order_number: order.order_number,
        status: order.status,
        cancelled_reason: reason
      }
    }
  });
});

// Get compliance dashboard for regulators/admins
exports.getComplianceDashboard = catchAsync(async (req, res, next) => {
  const { jurisdiction, start_date, end_date } = req.query;
  
  const dateFilter = {};
  if (start_date) dateFilter.$gte = new Date(start_date);
  if (end_date) dateFilter.$lte = new Date(end_date);

  const matchFilter = {};
  if (Object.keys(dateFilter).length > 0) {
    matchFilter.createdAt = dateFilter;
  }
  if (jurisdiction) {
    matchFilter.jurisdiction = jurisdiction.toUpperCase();
  }

  // Get aggregated statistics
  const pipeline = [
    { $match: matchFilter },
    {
      $group: {
        _id: {
          status: '$status',
          jurisdiction: '$jurisdiction'
        },
        count: { $sum: 1 },
        total_investment: { $sum: '$investment_amount' },
        avg_investment: { $avg: '$investment_amount' }
      }
    },
    { $sort: { '_id.jurisdiction': 1, '_id.status': 1 } }
  ];

  const statistics = await Order.aggregate(pipeline);

  // Get recent high-risk orders
  const highRiskOrders = await Order.find({
    ...matchFilter,
    'risk_assessment.level': { $in: ['high', 'critical'] }
  })
  .populate('spv_id', 'legal_name jurisdiction')
  .sort({ createdAt: -1 })
  .limit(10);

  // Get compliance issues
  const complianceIssues = await Order.find({
    ...matchFilter,
    $or: [
      { 'eligibility_snapshot.eligible': false },
      { status: 'rejected' },
      { 'compliance_notes': { $ne: null } }
    ]
  })
  .populate('spv_id', 'legal_name jurisdiction')
  .sort({ createdAt: -1 })
  .limit(20);

  res.status(200).json({
    success: true,
    data: {
      statistics,
      high_risk_orders: highRiskOrders,
      compliance_issues: complianceIssues,
      summary: {
        total_orders: statistics.reduce((sum, stat) => sum + stat.count, 0),
        total_investment: statistics.reduce((sum, stat) => sum + stat.total_investment, 0),
        jurisdictions: [...new Set(statistics.map(stat => stat._id.jurisdiction))]
      }
    }
  });
});

// Legacy endpoints for backward compatibility
exports.createInvestment = exports.createOrder;
exports.getInvestmentsByIssuer = exports.getOrdersBySPV;
exports.getInvestmentsByInvestor = exports.getOrdersByInvestor;
exports.updateInvestmentStatus = exports.updateOrderStatus;
exports.getPendingInvestments = catchAsync(async (req, res, next) => {
  const orders = await Order.find({
    status: { $in: ['pending_payment', 'payment_confirmed', 'approved'] }
  }).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      investments: orders, // Keep the legacy field name
      count: orders.length
    }
  });
}); 