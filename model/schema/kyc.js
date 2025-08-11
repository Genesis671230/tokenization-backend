const mongoose = require('mongoose');

// Define KYC Status enum
const KYCStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  VERIFIED: 'VERIFIED'
};

// Define Investment Status enum
const InvestmentStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
};

// KYC Schema
const kycSchema = new mongoose.Schema({
  // Personal Information
  firstName: {
    type: String,
    required: true,
    maxlength: 50,
    trim: true
  },
  lastName: {
    type: String,
    required: true,
    maxlength: 50,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  
  // Optional fields
  phone: {
    type: String,
    required: false,
    trim: true
  },
  dateOfBirth: {
    type: Date,
    required: false
  },
  gender: {
    type: String,
    required: false,
    trim: true
  },
  nationality: {
    type: String,
    required: false,
    trim: true
  },
  
  // Address Information (optional)
  address: {
    type: String,
    required: false,
    trim: true
  },
  city: {
    type: String,
    required: false,
    trim: true
  },
  country: {
    type: String,
    required: false,
    trim: true
  },
  
  // Identity Information (optional)
  idType: {
    type: String,
    required: false,
    trim: true
  },
  idNumber: {
    type: String,
    required: false,
    trim: true
  },
  
  // Financial Information (optional)
  occupation: {
    type: String,
    required: false,
    trim: true
  },
  annualIncome: {
    type: String,
    required: false,
    trim: true
  },
  
  // Document URLs (optional)
  idDocumentUrl: {
    type: String,
    required: false,
    trim: true
  },
  addressProofUrl: {
    type: String,
    required: false,
    trim: true
  },
  
  // Status and Metadata
  status: {
    type: String,
    enum: Object.values(KYCStatus),
    default: KYCStatus.PENDING,
    required: true
  },
  walletAddress: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  onChainId: {
    type: String,
    required: false
  },
  
  // Optional fields for review process
  rejectionReason: {
    type: String,
    required: false,
    trim: true
  },
  reviewedBy: {
    type: String,
    required: false,
    trim: true
  },
  reviewedAt: {
    type: Date,
    required: false
  },
  notes: {
    type: String,
    required: false,
    trim: true
  }
}, {
  timestamps: true, // This adds createdAt and updatedAt fields automatically
  collection: 'kyc'
});

// Create indexes for better query performance
kycSchema.index({ email: 1 });
kycSchema.index({ walletAddress: 1 });
kycSchema.index({ status: 1 });
kycSchema.index({ createdAt: -1 });

// Virtual for full name
kycSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Ensure virtual fields are serialized
kycSchema.set('toJSON', { virtuals: true });
kycSchema.set('toObject', { virtuals: true });

// Pre-save middleware to ensure email is lowercase
kycSchema.pre('save', function(next) {
  if (this.email) {
    this.email = this.email.toLowerCase();
  }
  next();
});

// Static method to find by wallet address
kycSchema.statics.findByWalletAddress = function(walletAddress) {
  return this.findOne({ walletAddress: walletAddress });
};

// Static method to find by email
kycSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

// Instance method to approve KYC
kycSchema.methods.approve = function(reviewedBy, notes) {
  this.status = KYCStatus.APPROVED;
  this.reviewedBy = reviewedBy;
  this.reviewedAt = new Date();
  if (notes) this.notes = notes;
  return this.save();
};

// Instance method to reject KYC
kycSchema.methods.reject = function(reviewedBy, rejectionReason, notes) {
  this.status = KYCStatus.REJECTED;
  this.reviewedBy = reviewedBy;
  this.reviewedAt = new Date();
  this.rejectionReason = rejectionReason;
  if (notes) this.notes = notes;
  return this.save();
};

// Instance method to mark as under review
kycSchema.methods.markUnderReview = function(reviewedBy, notes) {
  this.status = KYCStatus.UNDER_REVIEW;
  this.reviewedBy = reviewedBy;
  this.reviewedAt = new Date();
  if (notes) this.notes = notes;
  return this.save();
};

// Instance method to verify KYC
kycSchema.methods.verify = function(reviewedBy, notes) {
  this.status = KYCStatus.VERIFIED;
  this.reviewedBy = reviewedBy;
  this.reviewedAt = new Date();
  if (notes) this.notes = notes;
  return this.save();
};

const KYC = mongoose.model('KYC', kycSchema);

module.exports = {
  KYC,
  KYCStatus,
  InvestmentStatus
};
