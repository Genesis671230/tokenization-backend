const express = require('express');
const router = express.Router();

const Order = require('../model/schema/order');
const Investor = require('../model/schema/investor');
const SPV = require('../model/schema/spv');
const Token = require('../model/schema/token');
const AuditLog = require('../model/schema/auditLog');
const catchAsync = require('../utills/catchAsync');
const AppError = require('../utills/appError');
const { v4: uuidv4 } = require('uuid');

// Helper function to get request ID
const getRequestId = (req) => req.headers['x-request-id'] || uuidv4();

// Get investor portfolio summary
router.get('/investor/:walletAddress', catchAsync(async (req, res, next) => {
  const { walletAddress } = req.params;
  const { include_history = 'false' } = req.query;

  const normalizedWallet = walletAddress.toLowerCase();

  // Get investor information
  const investor = await Investor.findOne({ wallet_address: normalizedWallet });

  // Get all orders for this investor
  const orders = await Order.find({ investor_wallet: normalizedWallet })
    .populate('spv_id', 'legal_name jurisdiction entity_type')
    .sort({ createdAt: -1 });

  // Calculate portfolio statistics
  const portfolioStats = {
    total_orders: orders.length,
    total_invested: 0,
    total_allocated: 0,
    pending_orders: 0,
    completed_orders: 0,
    cancelled_orders: 0,
    tokens_held: new Map(),
    spvs_invested: new Set(),
    jurisdictions: new Set()
  };

  // Group orders by token and calculate statistics
  const tokenHoldings = {};
  
  orders.forEach(order => {
    portfolioStats.total_invested += order.investment_amount;
    
    if (['allocated', 'settled'].includes(order.status)) {
      portfolioStats.total_allocated += order.investment_amount;
      portfolioStats.completed_orders++;
      
      // Track token holdings
      if (!tokenHoldings[order.token_symbol]) {
        tokenHoldings[order.token_symbol] = {
          token_symbol: order.token_symbol,
          token_address: order.token_address,
          total_invested: 0,
          total_tokens: 0,
          orders_count: 0,
          avg_price: 0,
          spv: order.spv_id
        };
      }
      
      const holding = tokenHoldings[order.token_symbol];
      holding.total_invested += order.investment_amount;
      holding.total_tokens += parseFloat(order.allocated_token_amount || order.expected_token_amount || '0');
      holding.orders_count++;
      holding.avg_price = holding.total_invested / holding.total_tokens;
    } else if (order.status === 'cancelled') {
      portfolioStats.cancelled_orders++;
    } else {
      portfolioStats.pending_orders++;
    }

    if (order.spv_id) {
      portfolioStats.spvs_invested.add(order.spv_id._id?.toString()||'spv_1');
      portfolioStats.jurisdictions.add(order.jurisdiction||'AE');
    }
  });

  // Calculate performance metrics
  const performanceMetrics = {
    allocation_rate: portfolioStats.total_orders > 0 ? 
      (portfolioStats.completed_orders / portfolioStats.total_orders * 100) : 0,
    avg_order_size: portfolioStats.total_orders > 0 ? 
      portfolioStats.total_invested / portfolioStats.total_orders : 0,
    diversification_score: Object.keys(tokenHoldings).length,
    jurisdictional_spread: portfolioStats.jurisdictions.size
  };

  // Compliance summary
  const complianceEvents = await AuditLog.find({
    'actor.wallet_address': normalizedWallet,
    regulatory_event: true
  }).sort({ timestamp: -1 }).limit(10);

  const response = {
    success: true,
    data: {
      investor: investor ? {
        wallet_address: investor.wallet_address,
        identity_address: investor.identity_address,
        jurisdiction: investor.jurisdiction,
        status: investor.status,
        kyc_status: investor.kyc_status,
        classification: investor.classification,
        regulatory_profile: investor.regulatory_profile
      } : null,
      portfolio_summary: {
        ...portfolioStats,
        spvs_invested: portfolioStats.spvs_invested.size,
        jurisdictions: Array.from(portfolioStats.jurisdictions)
      },
      token_holdings: Object.values(tokenHoldings),
      performance_metrics: performanceMetrics,
      compliance_summary: {
        recent_events: complianceEvents.length,
        last_activity: complianceEvents[0]?.timestamp || null,
        regulatory_status: investor?.regulatory_profile?.kyc_valid ? 'compliant' : 'review_required'
      }
    }
  };

  if (include_history === 'true') {
    response.data.order_history = orders.map(order => ({
      id: order._id,
      order_number: order.order_number,
      status: order.status,
      token_symbol: order.token_symbol,
      investment_amount: order.investment_amount,
      investment_currency: order.investment_currency,
      expected_token_amount: order.expected_token_amount,
      allocated_token_amount: order.allocated_token_amount,
      spv: order.spv_id,
      created_at: order.createdAt,
      updated_at: order.updatedAt
    }));
  }

  res.status(200).json(response);
}));

// Get SPV portfolio and performance
router.get('/spv/:spvId', catchAsync(async (req, res, next) => {
  const { spvId } = req.params;
  const { period = '30d', include_orders = 'false' } = req.query;

  const spv = await SPV.findById(spvId);
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  // Calculate date range for period
  const endDate = new Date();
  const startDate = new Date();
  
  switch (period) {
    case '7d':
      startDate.setDate(endDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(endDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(endDate.getDate() - 90);
      break;
    case '1y':
      startDate.setFullYear(endDate.getFullYear() - 1);
      break;
    default:
      startDate.setDate(endDate.getDate() - 30);
  }

  // Get all orders for this SPV
  const orders = await Order.find({ 
    spv_id: spvId,
    createdAt: { $gte: startDate, $lte: endDate }
  }).sort({ createdAt: -1 });

  // Calculate SPV statistics
  const spvStats = {
    total_orders: orders.length,
    total_raised: 0,
    total_allocated: 0,
    pending_orders: 0,
    completed_orders: 0,
    rejected_orders: 0,
    unique_investors: new Set(),
    tokens_issued: new Map(),
    avg_order_size: 0,
    allocation_rate: 0
  };

  const tokenMetrics = {};
  const investorMetrics = {};

  orders.forEach(order => {
    spvStats.total_raised += order.investment_amount;
    spvStats.unique_investors.add(order.investor_wallet);

    // Track by token
    if (!tokenMetrics[order.token_symbol]) {
      tokenMetrics[order.token_symbol] = {
        token_symbol: order.token_symbol,
        token_address: order.token_address,
        orders: 0,
        total_raised: 0,
        total_allocated: 0,
        unique_investors: new Set()
      };
    }

    const tokenMetric = tokenMetrics[order.token_symbol];
    tokenMetric.orders++;
    tokenMetric.total_raised += order.investment_amount;
    tokenMetric.unique_investors.add(order.investor_wallet);

    // Track by investor
    if (!investorMetrics[order.investor_wallet]) {
      investorMetrics[order.investor_wallet] = {
        wallet: order.investor_wallet,
        orders: 0,
        total_invested: 0,
        tokens: new Set()
      };
    }

    const investorMetric = investorMetrics[order.investor_wallet];
    investorMetric.orders++;
    investorMetric.total_invested += order.investment_amount;
    investorMetric.tokens.add(order.token_symbol);

    // Count by status
    switch (order.status) {
      case 'allocated':
      case 'settled':
        spvStats.completed_orders++;
        spvStats.total_allocated += order.investment_amount;
        tokenMetric.total_allocated += order.investment_amount;
        break;
      case 'rejected':
        spvStats.rejected_orders++;
        break;
      default:
        spvStats.pending_orders++;
    }
  });

  // Calculate derived metrics
  spvStats.avg_order_size = spvStats.total_orders > 0 ? 
    spvStats.total_raised / spvStats.total_orders : 0;
  spvStats.allocation_rate = spvStats.total_orders > 0 ? 
    (spvStats.completed_orders / spvStats.total_orders * 100) : 0;

  // Get compliance profile
  const complianceProfile = spv.getComplianceProfile();
  const validationResult = spv.isValidForTokenIssuance();

  // Recent compliance events
  const complianceEvents = await AuditLog.find({
    'entity.type': 'spv',
    'entity.id': spvId,
    regulatory_event: true
  }).sort({ timestamp: -1 }).limit(10);

  const response = {
    success: true,
    data: {
      spv: {
        id: spv._id,
        legal_name: spv.legal_name,
        jurisdiction: spv.jurisdiction,
        entity_type: spv.entity_type,
        status: spv.status,
        can_issue_tokens: spv.can_issue_tokens
      },
      period_summary: {
        period,
        start_date: startDate,
        end_date: endDate,
        ...spvStats,
        unique_investors: spvStats.unique_investors.size
      },
      token_performance: Object.values(tokenMetrics).map(metric => ({
        ...metric,
        unique_investors: metric.unique_investors.size,
        allocation_rate: metric.orders > 0 ? 
          ((metric.total_allocated / metric.total_raised) * 100) : 0
      })),
      top_investors: Object.values(investorMetrics)
        .sort((a, b) => b.total_invested - a.total_invested)
        .slice(0, 10)
        .map(metric => ({
          ...metric,
          tokens: metric.tokens.size
        })),
      compliance_status: {
        profile: complianceProfile,
        validation: validationResult,
        recent_events: complianceEvents.length,
        last_compliance_check: complianceEvents[0]?.timestamp || null
      }
    }
  };

  if (include_orders === 'true') {
    response.data.recent_orders = orders.slice(0, 50).map(order => ({
      id: order._id,
      order_number: order.order_number,
      status: order.status,
      investor_wallet: order.investor_wallet,
      token_symbol: order.token_symbol,
      investment_amount: order.investment_amount,
      investment_currency: order.investment_currency,
      created_at: order.createdAt
    }));
  }

  res.status(200).json(response);
}));

// Get comprehensive analytics dashboard
router.get('/analytics', catchAsync(async (req, res, next) => {
  const { 
    jurisdiction, 
    start_date, 
    end_date,
    granularity = 'daily'
  } = req.query;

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

  // Overall platform statistics
  const [totalStats] = await Order.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: null,
        total_orders: { $sum: 1 },
        total_investment: { $sum: '$investment_amount' },
        total_allocated: {
          $sum: {
            $cond: [
              { $in: ['$status', ['allocated', 'settled']] },
              '$investment_amount',
              0
            ]
          }
        },
        unique_investors: { $addToSet: '$investor_wallet' },
        unique_tokens: { $addToSet: '$token_symbol' },
        unique_spvs: { $addToSet: '$spv_id' }
      }
    }
  ]);

  // Time series data based on granularity
  let groupByFormat;
  switch (granularity) {
    case 'hourly':
      groupByFormat = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
        hour: { $hour: '$createdAt' }
      };
      break;
    case 'daily':
      groupByFormat = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' }
      };
      break;
    case 'weekly':
      groupByFormat = {
        year: { $year: '$createdAt' },
        week: { $week: '$createdAt' }
      };
      break;
    case 'monthly':
      groupByFormat = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' }
      };
      break;
    default:
      groupByFormat = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' }
      };
  }

  const timeSeriesData = await Order.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: groupByFormat,
        orders: { $sum: 1 },
        investment_volume: { $sum: '$investment_amount' },
        unique_investors: { $addToSet: '$investor_wallet' }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.hour': 1 } }
  ]);

  // Status distribution
  const statusDistribution = await Order.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        total_amount: { $sum: '$investment_amount' }
      }
    }
  ]);

  // Jurisdiction breakdown
  const jurisdictionBreakdown = await Order.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$jurisdiction',
        orders: { $sum: 1 },
        total_investment: { $sum: '$investment_amount' },
        unique_investors: { $addToSet: '$investor_wallet' }
      }
    }
  ]);

  // Token performance
  const tokenPerformance = await Order.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: {
          token_symbol: '$token_symbol',
          token_address: '$token_address'
        },
        orders: { $sum: 1 },
        total_raised: { $sum: '$investment_amount' },
        unique_investors: { $addToSet: '$investor_wallet' },
        avg_order_size: { $avg: '$investment_amount' }
      }
    },
    { $sort: { total_raised: -1 } },
    { $limit: 20 }
  ]);

  // Compliance metrics
  const complianceMetrics = await AuditLog.aggregate([
    {
      $match: {
        timestamp: dateFilter.createdAt || { $gte: new Date(0) },
        regulatory_event: true
      }
    },
    {
      $group: {
        _id: '$action',
        count: { $sum: 1 },
        success_rate: {
          $avg: {
            $cond: [{ $eq: ['$result', 'success'] }, 1, 0]
          }
        }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      summary: {
        ...totalStats,
        unique_investors: totalStats?.unique_investors?.length || 0,
        unique_tokens: totalStats?.unique_tokens?.length || 0,
        unique_spvs: totalStats?.unique_spvs?.length || 0,
        allocation_rate: totalStats?.total_orders > 0 ? 
          ((totalStats.total_allocated || 0) / (totalStats.total_investment || 1) * 100) : 0
      },
      time_series: timeSeriesData.map(item => ({
        ...item,
        unique_investors: item.unique_investors.length,
        period: item._id
      })),
      status_distribution: statusDistribution,
      jurisdiction_breakdown: jurisdictionBreakdown.map(item => ({
        ...item,
        unique_investors: item.unique_investors.length
      })),
      token_performance: tokenPerformance.map(item => ({
        ...item,
        unique_investors: item.unique_investors.length
      })),
      compliance_metrics: complianceMetrics,
      metadata: {
        generated_at: new Date(),
        period: { start_date, end_date },
        granularity,
        jurisdiction_filter: jurisdiction || 'all'
      }
    }
  });
}));

// Export portfolio data for compliance reporting
router.get('/export', catchAsync(async (req, res, next) => {
  const { 
    format = 'json', 
    entity_type, 
    entity_id, 
    start_date, 
    end_date,
    include_pii = 'false'
  } = req.query;

  const requestId = getRequestId(req);
  const exportedBy = req.user?.wallet_address || 'system';

  // Date filter
  const dateFilter = {};
  if (start_date) dateFilter.$gte = new Date(start_date);
  if (end_date) dateFilter.$lte = new Date(end_date);

  let exportData = {};
  let entityDescription = '';

  if (entity_type === 'investor' && entity_id) {
    // Export investor portfolio
    const orders = await Order.find({
      investor_wallet: entity_id.toLowerCase(),
      ...(Object.keys(dateFilter).length > 0 && { createdAt: dateFilter })
    }).populate('spv_id', 'legal_name jurisdiction');

    exportData = {
      entity_type: 'investor',
      entity_id: entity_id,
      orders: orders.map(order => ({
        order_id: order._id,
        order_number: order.order_number,
        status: order.status,
        token_symbol: order.token_symbol,
        token_address: order.token_address,
        investment_amount: order.investment_amount,
        investment_currency: order.investment_currency,
        spv_name: order.spv_id?.legal_name,
        jurisdiction: order.jurisdiction,
        created_at: order.createdAt,
        ...(include_pii === 'true' && {
          investor_wallet: order.investor_wallet,
          investor_identity: order.investor_identity
        })
      }))
    };
    entityDescription = `Investor ${entity_id}`;

  } else if (entity_type === 'spv' && entity_id) {
    // Export SPV portfolio
    const orders = await Order.find({
      spv_id: entity_id,
      ...(Object.keys(dateFilter).length > 0 && { createdAt: dateFilter })
    });

    const spv = await SPV.findById(entity_id);
    
    exportData = {
      entity_type: 'spv',
      entity_id: entity_id,
      spv_details: spv,
      orders: orders.map(order => ({
        order_id: order._id,
        order_number: order.order_number,
        status: order.status,
        token_symbol: order.token_symbol,
        investment_amount: order.investment_amount,
        investment_currency: order.investment_currency,
        jurisdiction: order.jurisdiction,
        created_at: order.createdAt,
        ...(include_pii === 'true' && {
          investor_wallet: order.investor_wallet
        })
      }))
    };
    entityDescription = `SPV ${spv?.legal_name || entity_id}`;

  } else {
    return next(new AppError('Invalid entity_type or missing entity_id', 400));
  }

  // Create audit log for data export
  await AuditLog.createEntry({
    action: 'DATA_EXPORT',
    actor: { 
      type: 'admin',
      id: exportedBy,
      ip_address: req.ip
    },
    entity: { 
      type: entity_type, 
      id: entity_id,
      description: entityDescription
    },
    request_id: requestId,
    regulatory_event: true,
    requires_reporting: true,
    result: 'success',
    metadata: {
      format,
      include_pii: include_pii === 'true',
      record_count: exportData.orders?.length || 0,
      date_range: { start_date, end_date }
    }
  });

  // Return data based on format
  if (format === 'csv') {
    // Convert to CSV format
    const csvData = exportData.orders.map(order => 
      Object.values(order).join(',')
    ).join('\n');
    
    const csvHeaders = Object.keys(exportData.orders[0] || {}).join(',');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${entity_type}_${entity_id}_export.csv"`);
    res.send(csvHeaders + '\n' + csvData);
  } else {
    res.status(200).json({
      success: true,
      data: {
        ...exportData,
        export_metadata: {
          generated_at: new Date(),
          format,
          include_pii: include_pii === 'true',
          request_id: requestId
        }
      }
    });
  }
})); 




module.exports = router;