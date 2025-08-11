const mongoose = require('mongoose');

const complianceModuleSchema = new mongoose.Schema({
  moduleKey: {
    type: String,
    required: false,
    enum: ['CountryAllowModule', 'CountryRestrictModule', 'MaxBalanceModule', 'TimeRestrictModule', 'TransferRestrictModule']
  },
  proxyAddress: {
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  implementationAddress: {
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  complianceSettings: {
    type: [mongoose.Schema.Types.Mixed],
    required: false
  },
  deploymentHash: {
    type: String,
    match: /^0x[a-fA-F0-9]{64}$/
  },
  deployedAt: {
    type: Date,
    default: Date.now
  },
  gasUsed: {
    type: String
  },
  status: {
    type: String,
    enum: ['deployed', 'failed', 'pending'],
    default: 'deployed'
  },
  error: {
    type: String
  }
});

const claimDataSchema = new mongoose.Schema({
  claimTopics: [{
    type: String,
    required: false
  }],
  claimTopicsIds: [{
    type: Number,
    required: false
  }],
  claimTopicsHashed: [{
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{64}$/
  }],
  claimIssuers: [{
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/
  }],
  issuerClaims: {
    type: [[String]],
    required: false
  },
  issuerClaimsHashed: {
    type: [[String]],
    required: false
  }
});

const tokenAgentSchema = new mongoose.Schema({
  address: {
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  role: {
    type: String,
    enum: ['owner', 'irAgent', 'tokenAgent'],
    required: false
  },
  addedAt: {
    type: Date,
    default: Date.now
  }
});

const deploymentInfoSchema = new mongoose.Schema({
  tokenAddress: {
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/,
    unique: true
  },
  tokenLockSmartContract: {
    type: String,
    required: false,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  contractSuite: {
    identityRegistryAddress: {
      type: String,
      required: false,
      match: /^0x[a-fA-F0-9]{40}$/
    },
    identityRegistryStorageAddress: {
      type: String,
      required: false,
      match: /^0x[a-fA-F0-9]{40}$/
    },
    trustedIssuerRegistryAddress: {
      type: String,
      required: false,
      match: /^0x[a-fA-F0-9]{40}$/
    },
    claimTopicsRegistryAddress: {
      type: String,
      required: false,
      match: /^0x[a-fA-F0-9]{40}$/
    },
    modularComplianceAddress: {
      type: String,
      required: false,
      match: /^0x[a-fA-F0-9]{40}$/
    }
  },
  deploymentHash: {
    type: String,
    match: /^0x[a-fA-F0-9]{64}$/
  },
  blockNumber: {
    type: Number
  },
  gasUsed: {
    type: String
  },
  gasPrice: {
    type: String
  },
  deployedAt: {
    type: Date,
    default: Date.now
  },
  network: {
    type: String,
    required: false,
    default: 'holesky'
  },
  explorerLink: {
    type: String
  }
});

const tokenSchema = new mongoose.Schema({
  // Basic Token Information
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  symbol: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    maxlength: 100
  },
  address: {
    type: String,
    required: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  decimals: {
    type: Number,
    required: true,
    min: 0,
    max: 18,
    default: 18
  },
  prefix: {
    type: String,
    required: false,
    trim: true,
    // uppercase: true,
    // minlength: 2,
    // match: /^[A-Z]+$/
  },    
  
  // Token Agents and Roles
  ownerAddress: {
    type: String,
    required: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  ownerName: {
    type: String,
    trim: true,
    maxlength: 500
  },
  ownerEmail: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 255
  },
  ownerJurisdiction: {
    type: String,
    default: 'US',
    maxlength: 10
  },
  irAgentAddress: {
    type: String,
    required: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  tokenAgentAddress: {
    type: String,
    required: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  tokenAgents: [tokenAgentSchema],
  
  // Token Economics
  initialPrice: {
    type: String,
    required: true,
    default: '1.00'
  },
  currency: {
    type: String,
    default: 'USD',
    uppercase: true,
    maxlength: 3
  },
  minInvestment: {
    type: String,
    default: '1000'
  },
  maxInvestment: {
    type: String,
    default: '1000000'
  },
  
  // Deployment Information
  deploymentInfo: {
    type: deploymentInfoSchema,
    required: false
  },
  
  // Compliance Configuration
  complianceModules: [complianceModuleSchema],
  kycRequired: {
    type: Boolean,
    default: true
  },
  amlRequired: {
    type: Boolean,
    default: true
  },
  accreditedOnly: {
    type: Boolean,
    default: false
  },
  requiredClaims: [{
    type: String,
    default: ['IDENTITY_CLAIM']
  }],
  trustedIssuers: [{
    type: String,
    match: /^0x[a-fA-F0-9]{40}$/
  }],
  
  // Claim Data
  claimData: {
    type: claimDataSchema,
    required: false
  },
  
  // Token Status and Lifecycle
  status: {
    type: String,
    enum: ['creating', 'deployed', 'active', 'paused', 'frozen', 'failed'],
    default: 'creating'
  },
  
  // Additional Metadata
  totalSupply: {
    type: String,
    default: '0'
  },
  maxSupply: {
    type: String
  },
  circulatingSupply: {
    type: String,
    default: '0'
  },
  
  // Asset Information (Optional - for future use)
  assetType: {
    type: String
  },
  assetCategory: {
    type: String
  },
  assetDescription: {
    type: String
  },
  assetValue: {
    type: String
  },
  assetCurrency: {
    type: String,
    default: 'USD'
  },
  estimatedValue: {
    type: String
  },
  
  // Compliance and Regulatory
  jurisdiction: {
    type: String,
    default: 'US'
  },
  regulatoryFramework: {
    type: String
  },
  
  // Frontend Display
  logoUrl: {
    type: String
  },
  description: {
    type: String,
    maxlength: 5000
  },
  website: {
    type: String
  },
  whitepaper: {
    type: String
  },
  socialLinks: {
    type: Map,
    of: String,
    default: new Map()
  },
  
  // Analytics and Metrics
  metrics: {
    totalTransactions: {
      type: Number,
      default: 0
    },
    totalHolders: {
      type: Number,
      default: 0
    },
    lastTransactionAt: {
      type: Date
    },
    totalVolume: {
      type: String,
      default: '0'
    }
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  // Creator Information
  createdBy: {
    type: String,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  
  // Operational Flags
  isActive: {
    type: Boolean,
    default: true
  },
  isPublic: {
    type: Boolean,
    default: false
  },
  isTradeable: {
    type: Boolean,
    default: false
  },
  
  // Error Handling
  lastError: {
    type: String
  },
  lastErrorAt: {
    type: Date
  }
}, {
  timestamps: true,
  versionKey: false
});

// Indexes for performance
tokenSchema.index({ 'deploymentInfo.tokenAddress': 1 }, { unique: true });
tokenSchema.index({ symbol: 1 });
tokenSchema.index({ prefix: 1 });
tokenSchema.index({ ownerAddress: 1 });
tokenSchema.index({ status: 1 });
tokenSchema.index({ createdAt: -1 });
tokenSchema.index({ 'complianceModules.moduleKey': 1 });

// Pre-save middleware to update timestamps
tokenSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Virtual for frontend compatibility
tokenSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

tokenSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

// Static methods
tokenSchema.statics.findByAddress = function(address) {
  return this.findOne({ 'deploymentInfo.tokenAddress': address });
};

tokenSchema.statics.findByOwner = function(ownerAddress) {
  return this.find({ ownerAddress: ownerAddress });
};

tokenSchema.statics.findBySymbol = function(symbol) {
  return this.findOne({ symbol: symbol.toUpperCase() });
};

tokenSchema.statics.findActiveTokens = function() {
  return this.find({ status: 'active', isActive: true });
};

// Instance methods
tokenSchema.methods.updateStatus = function(newStatus) {
  this.status = newStatus;
  this.updatedAt = Date.now();
  return this.save();
};

tokenSchema.methods.addError = function(error) {
  this.lastError = error;
  this.lastErrorAt = Date.now();
  return this.save();
};

tokenSchema.methods.incrementTransactionCount = function() {
  this.metrics.totalTransactions += 1;
  this.metrics.lastTransactionAt = Date.now();
  return this.save();
};

const Token = mongoose.model('Token', tokenSchema);

module.exports = Token;
