const Investment = require('../model/schema/investment');
const catchAsync = require('../utills/catchAsync');
const AppError = require('../utills/appError');

// Create new investment transaction
exports.createInvestment = catchAsync(async (req, res, next) => {
  const {
    txHash,
    investorAddress,
    tokenAddress,
    tokenSymbol,
    investmentAmount,
    investmentCurrency,
    tokenAmount,
    paymentMethod,
    requiredCryptoAmount,
    tokenOwnerAddress,
    status = 'pending_confirmation',
    notes
  } = req.body;

  // Validate required fields
  if (!txHash || !investorAddress || !tokenAddress || !tokenSymbol || !investmentAmount || !tokenAmount || !tokenOwnerAddress) {
    return next(new AppError('Missing required investment fields', 400));
  }

  const investment = await Investment.create({
    txHash,
    investorAddress: investorAddress.toLowerCase(),
    tokenAddress: tokenAddress.toLowerCase(),
    tokenSymbol,
    investmentAmount: parseFloat(investmentAmount),
    investmentCurrency,
    tokenAmount: parseFloat(tokenAmount),
    paymentMethod,
    requiredCryptoAmount: parseFloat(requiredCryptoAmount),
    tokenOwnerAddress: tokenOwnerAddress.toLowerCase(),
    status,
    notes,
    createdAt: new Date(),
    updatedAt: new Date()
  });

  res.status(201).json({
    success: true,
    data: {
      investment
    }
  });
});

// Get investments by token issuer (owner)
exports.getInvestmentsByIssuer = catchAsync(async (req, res, next) => {
  const { ownerAddress } = req.params;
  const { status, tokenSymbol } = req.query;

  const filter = {
    tokenOwnerAddress: ownerAddress.toLowerCase()
  };

  if (status) {
    filter.status = status;
  }

  if (tokenSymbol) {
    filter.tokenSymbol = tokenSymbol;
  }

  const investments = await Investment.find(filter)
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      investments,
      count: investments.length
    }
  });
});

// Get investments by investor
exports.getInvestmentsByInvestor = catchAsync(async (req, res, next) => {
  const { investorAddress } = req.params;

  const investments = await Investment.find({
    investorAddress: investorAddress.toLowerCase()
  }).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      investments,
      count: investments.length
    }
  });
});

// Update investment status
exports.updateInvestmentStatus = catchAsync(async (req, res, next) => {
  const { investmentId } = req.params;
  const { status, mintTxHash, notes } = req.body;

  const updateData = {
    status,
    updatedAt: new Date()
  };

  if (mintTxHash) {
    updateData.mintTxHash = mintTxHash;
  }

  if (notes) {
    updateData.issuerNotes = notes;
  }

  const investment = await Investment.findByIdAndUpdate(
    investmentId,
    updateData,
    { new: true, runValidators: true }
  );

  if (!investment) {
    return next(new AppError('Investment not found', 404));
  }

  res.status(200).json({
    success: true,
    data: {
      investment
    }
  });
});

// Get all pending investments
exports.getPendingInvestments = catchAsync(async (req, res, next) => {
  const investments = await Investment.find({
    status: { $in: ['pending_confirmation', 'confirmed', 'ready_to_mint'] }
  }).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      investments,
      count: investments.length
    }
  });
}); 