const mongoose = require('mongoose');

const investmentSchema = new mongoose.Schema({
  txHash: {
    type: String,
    required: [true, 'Transaction hash is required'],
    unique: true,
    trim: true
  },
  investorAddress: {
    type: String,
    required: [true, 'Investor address is required'],
    lowercase: true,
    trim: true
  },
  tokenAddress: {
    type: String,
    required: [true, 'Token address is required'],
    lowercase: true,
    trim: true
  },
  tokenSymbol: {
    type: String,
    required: [true, 'Token symbol is required'],
    trim: true,
    uppercase: true
  },
  investmentAmount: {
    type: Number,
    required: [true, 'Investment amount is required'],
    min: [0, 'Investment amount must be positive']
  },
  investmentCurrency: {
    type: String,
    required: [true, 'Investment currency is required'],
    enum: ['USD', 'EUR', 'AED'],
    default: 'USD'
  },
  tokenAmount: {
    type: Number,
    required: [true, 'Token amount is required'],
    min: [0, 'Token amount must be positive']
  },
  paymentMethod: {
    type: String,
    required: [true, 'Payment method is required'],
    enum: ['USDT', 'USDC', 'ETH', 'crypto'],
    default: 'USDT'
  },
  requiredCryptoAmount: {
    type: Number,
    required: [true, 'Required crypto amount is required'],
    min: [0, 'Required crypto amount must be positive']
  },
  tokenOwnerAddress: {
    type: String,
    required: [true, 'Token owner address is required'],
    lowercase: true,
    trim: true
  },
  status: {
    type: String,
    enum: [
      'pending_confirmation',    // Transaction submitted but not confirmed
      'confirmed',              // Transaction confirmed on blockchain
      'ready_to_mint',          // Ready for token minting
      'minting',                // Tokens being minted
      'completed',              // Tokens minted successfully
      'failed',                 // Transaction or minting failed
      'cancelled'               // Investment cancelled
    ],
    default: 'pending_confirmation'
  },
  mintTxHash: {
    type: String,
    trim: true,
    default: null
  },
  blockNumber: {
    type: Number,
    default: null
  },
  gasUsed: {
    type: Number,
    default: null
  },
  network: {
    type: String,
    default: 'sepolia',
    trim: true
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [500, 'Notes cannot exceed 500 characters']
  },
  issuerNotes: {
    type: String,
    trim: true,
    maxlength: [500, 'Issuer notes cannot exceed 500 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  confirmedAt: {
    type: Date,
    default: null
  },
  mintedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  collection: 'investments'
});

// Indexes for efficient querying
investmentSchema.index({ investorAddress: 1, createdAt: -1 });
investmentSchema.index({ tokenOwnerAddress: 1, status: 1, createdAt: -1 });
investmentSchema.index({ tokenAddress: 1, status: 1 });
investmentSchema.index({ status: 1, createdAt: -1 });
investmentSchema.index({ txHash: 1 }, { unique: true });

// Pre-save middleware to update timestamps
investmentSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Pre-findOneAndUpdate middleware to update timestamps
investmentSchema.pre('findOneAndUpdate', function(next) {
  this.set({ updatedAt: new Date() });
  next();
});

// Virtual for investment ID display
investmentSchema.virtual('investmentId').get(function() {
  return `INV-${this._id.toString().slice(-8).toUpperCase()}`;
});

// Ensure virtual fields are serialized
investmentSchema.set('toJSON', { virtuals: true });

const Investment = mongoose.model('Investment', investmentSchema);

module.exports = Investment; 