const mongoose = require('mongoose');

// Investor classification schema for different jurisdictions
const classificationSchema = new mongoose.Schema({
  mas: {
    type: String,
    enum: ['retail', 'accredited', 'institutional', 'expert', null],
    default: null
  },
  finma: {
    type: String,
    enum: ['retail', 'professional', 'institutional', null],
    default: null
  },
  uae: {
    type: String,
    enum: ['retail', 'professional_client', 'market_counterparty', 'qualified_investor', null],
    default: null
  },
  fsra: {
    type: String,
    enum: ['retail', 'professional', 'eligible_counterparty', null],
    default: null
  },
  dfsa: {
    type: String,
    enum: ['retail', 'professional', 'market_counterparty', null],
    default: null
  },
  source: {
    type: String,
    enum: ['ops', 'self_attested', 'issuer', 'third_party', null],
    default: null
  },
  effective_at: {
    type: Date,
    default: Date.now
  },
  verified_by: {
    type: String,
    default: null
  }
}, { _id: false });

// Sanctions screening schema
const sanctionsScreeningSchema = new mongoose.Schema({
  provider: {
    type: String,
    enum: ['trulioo', 'sumsub', 'compliance_api', 'worldcheck', 'manual', null],
    default: null
  },
  last_screened_at: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ['clear', 'review', 'match', 'blocked', null],
    default: null
  },
  ref_id: {
    type: String,
    default: null
  },
  risk_score: {
    type: Number,
    min: 0,
    max: 100,
    default: null
  },
  notes: {
    type: String,
    default: null
  }
}, { _id: false });

// PDPA/GDPR compliance schema
const privacyComplianceSchema = new mongoose.Schema({
  consent_version: {
    type: String,
    required: true,
    default: '1.0'
  },
  consent_at: {
    type: Date,
    required: true,
    default: Date.now
  },
  marketing_consent: {
    type: Boolean,
    default: false
  },
  data_processing_consent: {
    type: Boolean,
    default: true
  },
  withdrawal_at: {
    type: Date,
    default: null
  }
}, { _id: false });

// Tax residency schema
const taxResidencySchema = new mongoose.Schema({
  country: {
    type: String,
    required: true,
    length: 2  // ISO-3166 alpha-2
  },
  tin: {
    type: String,
    default: null
  },
  is_primary: {
    type: Boolean,
    default: true
  },
  crs_reportable: {
    type: Boolean,
    default: false
  }
}, { _id: false });

// Main investor schema
const investorSchema = new mongoose.Schema({
  wallet_address: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/,
    index: true
  },
  identity_address: {
    type: String,
    default: null,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  
  // Personal Information
  email: {
    type: String,
    default: null,
    lowercase: true,
    trim: true,
    sparse: true,
    index: true
  },
  phone: {
    type: String,
    default: null,
    trim: true
  },
  full_name: {
    type: String,
    default: null,
    trim: true
  },
  date_of_birth: {
    type: Date,
    default: null
  },
  
  // Geographic & Regulatory
  jurisdiction: {
    type: String,
    required: true,
    length: 2,  // ISO-3166 alpha-2: AE, SG, CH, etc.
    uppercase: true,
    index: true
  },
  nationality: {
    type: String,
    default: null,
    length: 2,
    uppercase: true
  },
  tax_residencies: [taxResidencySchema],
  
  // Regulatory Classification
  classification: {
    type: classificationSchema,
    default: () => ({})
  },
  
  // Compliance & Risk
  sanctions_screening: {
    type: sanctionsScreeningSchema,
    default: () => ({})
  },
  aml_risk_rating: {
    type: String,
    enum: ['low', 'medium', 'high', 'prohibited', null],
    default: null
  },
  
  // Privacy & Consent
  pdpa_gdpr: {
    type: privacyComplianceSchema,
    default: () => ({})
  },
  
  // KYC Reference
  kyc_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'KYC',
    default: null
  },
  kyc_status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'expired', null],
    default: null
  },
  kyc_approved_at: {
    type: Date,
    default: null
  },
  kyc_expires_at: {
    type: Date,
    default: null
  },
  
  // Investment Limits & Preferences
  investment_limits: {
    max_single_investment: {
      type: Number,
      default: null
    },
    max_total_exposure: {
      type: Number,
      default: null
    },
    currency: {
      type: String,
      enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR'],
      default: 'USD'
    }
  },
  preferred_currencies: [{
    type: String,
    enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR', 'USDC', 'USDT']
  }],
  
  // Operational Status
  status: {
    type: String,
    enum: ['active', 'suspended', 'blocked', 'closed'],
    default: 'active',
    index: true
  },
  blocked_reason: {
    type: String,
    default: null
  },
  blocked_at: {
    type: Date,
    default: null
  },
  
  // Metadata
  created_by: {
    type: String,
    default: 'system'
  },
  last_activity_at: {
    type: Date,
    default: Date.now
  },
  notes: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  collection: 'investors'
});

// Indexes for efficient querying
investorSchema.index({ jurisdiction: 1, status: 1 });
investorSchema.index({ 'classification.mas': 1 });
investorSchema.index({ 'classification.finma': 1 });
investorSchema.index({ 'classification.uae': 1 });
investorSchema.index({ 'sanctions_screening.status': 1 });
investorSchema.index({ kyc_status: 1, kyc_expires_at: 1 });
investorSchema.index({ created_at: -1 });

// Virtual for full regulatory profile
investorSchema.virtual('regulatory_profile').get(function() {
  const jurisdiction = this.jurisdiction?.toLowerCase();
  const classKey = {
    'sg': 'mas',
    'ch': 'finma', 
    'ae': 'uae'
  }[jurisdiction] || 'uae';
  
  return {
    jurisdiction: this.jurisdiction,
    classification: this.classification?.[classKey] || null,
    aml_risk: this.aml_risk_rating,
    sanctions_clear: this.sanctions_screening?.status === 'clear',
    kyc_valid: this.kyc_status === 'approved' && 
              (!this.kyc_expires_at || this.kyc_expires_at > new Date())
  };
});

// Methods
investorSchema.methods.isEligibleForToken = function(tokenRequirements) {
  const profile = this.regulatory_profile;
  
  // Basic checks
  if (!profile.kyc_valid || !profile.sanctions_clear) {
    return { eligible: false, reason: 'KYC or sanctions issues' };
  }
  
  // Jurisdiction check
  if (tokenRequirements.country_whitelist && 
      !tokenRequirements.country_whitelist.includes(this.jurisdiction)) {
    return { eligible: false, reason: 'Jurisdiction not permitted' };
  }
  
  // Classification check (if specified)
  if (tokenRequirements.min_classification) {
    const classifications = {
      'retail': 1,
      'accredited': 2, 
      'professional': 2,
      'institutional': 3
    };
    
    const userLevel = classifications[profile.classification] || 0;
    const requiredLevel = classifications[tokenRequirements.min_classification] || 0;
    
    if (userLevel < requiredLevel) {
      return { eligible: false, reason: 'Insufficient investor classification' };
    }
  }
  
  return { eligible: true, reason: 'All requirements met' };
};

investorSchema.methods.updateActivity = function() {
  this.last_activity_at = new Date();
  return this.save();
};

// Pre-save middleware
investorSchema.pre('save', function(next) {
  if (this.wallet_address) {
    this.wallet_address = this.wallet_address.toLowerCase();
  }
  if (this.identity_address) {
    this.identity_address = this.identity_address.toLowerCase();
  }
  next();
});

// Ensure virtual fields are serialized
investorSchema.set('toJSON', { virtuals: true });

const Investor = mongoose.model('Investor', investorSchema);

module.exports = Investor; 