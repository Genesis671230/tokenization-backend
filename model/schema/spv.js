const mongoose = require('mongoose');

// Director schema
const directorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  role: {
    type: String,
    enum: ['chairman', 'director', 'independent_director', 'ceo', 'cfo', 'cto', 'secretary'],
    required: true
  },
  wallet_address: {
    type: String,
    default: null,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  identity_address: {
    type: String,
    default: null,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  nationality: {
    type: String,
    length: 2,
    uppercase: true
  },
  appointed_at: {
    type: Date,
    required: true,
    default: Date.now
  },
  resigned_at: {
    type: Date,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, { _id: false });

// Bank account schema
const bankAccountSchema = new mongoose.Schema({
  bank_name: {
    type: String,
    required: true,
    trim: true
  },
  account_name: {
    type: String,
    required: true,
    trim: true
  },
  account_number: {
    type: String,
    required: true,
    trim: true
  },
  iban: {
    type: String,
    default: null,
    trim: true
  },
  swift_code: {
    type: String,
    default: null,
    trim: true
  },
  currency: {
    type: String,
    required: true,
    enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR'],
    uppercase: true
  },
  is_primary: {
    type: Boolean,
    default: false
  },
  is_active: {
    type: Boolean,
    default: true
  },
  opened_at: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

// License schema for regulated entities
const licenseSchema = new mongoose.Schema({
  license_type: {
    type: String,
    required: true,
    enum: ['fund_management', 'investment_advisor', 'collective_investment_scheme', 'digital_asset', 'other']
  },
  license_number: {
    type: String,
    required: true,
    trim: true
  },
  regulator: {
    type: String,
    required: true,
    enum: ['FSRA', 'DFSA', 'MAS', 'FINMA', 'VARA', 'DLD', 'other']
  },
  jurisdiction: {
    type: String,
    required: true,
    length: 2,
    uppercase: true
  },
  issued_at: {
    type: Date,
    required: true
  },
  expires_at: {
    type: Date,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  },
  conditions: [{
    type: String,
    trim: true
  }]
}, { _id: false });

// Auditor schema
const auditorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  license_number: {
    type: String,
    required: true,
    trim: true
  },
  jurisdiction: {
    type: String,
    required: true,
    length: 2,
    uppercase: true
  },
  appointed_at: {
    type: Date,
    required: true,
    default: Date.now
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, { _id: false });

// Legal address schema
const addressSchema = new mongoose.Schema({
  street: {
    type: String,
    required: true,
    trim: true
  },
  city: {
    type: String,
    required: true,
    trim: true
  },
  state: {
    type: String,
    default: null,
    trim: true
  },
  postal_code: {
    type: String,
    required: true,
    trim: true
  },
  country: {
    type: String,
    required: true,
    length: 2,
    uppercase: true
  },
  is_registered_office: {
    type: Boolean,
    default: true
  }
}, { _id: false });

// Main SPV schema
const spvSchema = new mongoose.Schema({
  legal_name: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  trading_name: {
    type: String,
    default: null,
    trim: true
  },
  
  // Regulatory Information
  jurisdiction: {
    type: String,
    required: true,
    enum: ['AE', 'SG', 'CH', 'US', 'GB', 'other'],
    uppercase: true,
    index: true
  },
  regulatory_zone: {
    type: String,
    enum: ['ADGM', 'DIFC', 'mainland_uae', 'singapore', 'switzerland', 'other'],
    default: null
  },
  entity_type: {
    type: String,
    required: true,
    enum: ['SPV', 'Fund', 'LLC', 'AG', 'Ltd', 'LLP', 'Foundation', 'Trust', 'other']
  },
  company_number: {
    type: String,
    required: true,
    trim: true,
    unique: true,
    index: true
  },
  
  // Regulatory Oversight
  primary_regulator: {
    type: String,
    enum: ['FSRA', 'DFSA', 'MAS', 'FINMA', 'VARA', 'DLD', 'SEC', 'FCA', 'other', null],
    default: null
  },
  licenses: [licenseSchema],
  
  // Corporate Structure
  incorporation_date: {
    type: Date,
    required: true
  },
  financial_year_end: {
    type: String,
    required: true,
    match: /^\d{2}-\d{2}$/  // MM-DD format
  },
  share_capital: {
    authorized: {
      type: Number,
      required: true,
      default: 1000000
    },
    issued: {
      type: Number,
      required: true,
      default: 1000
    },
    currency: {
      type: String,
      required: true,
      enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR'],
      default: 'USD'
    }
  },
  
  // Addresses
  addresses: [addressSchema],
  
  // Management
  directors: [directorSchema],
  
  // Banking
  bank_accounts: [bankAccountSchema],
  
  // Professional Services
  auditor: {
    type: auditorSchema,
    default: null
  },
  legal_counsel: {
    firm_name: {
      type: String,
      default: null,
      trim: true
    },
    contact_person: {
      type: String,
      default: null,
      trim: true
    },
    jurisdiction: {
      type: String,
      default: null,
      length: 2,
      uppercase: true
    }
  },
  corporate_secretary: {
    firm_name: {
      type: String,
      default: null,
      trim: true
    },
    contact_person: {
      type: String,
      default: null,
      trim: true
    }
  },
  
  // Business Operations
  business_description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  investment_strategy: {
    type: String,
    default: null,
    trim: true,
    maxlength: 5000
  },
  target_investors: [{
    type: String,
    enum: ['retail', 'accredited', 'professional', 'institutional', 'family_office', 'sovereign_wealth']
  }],
  
  // Compliance & Risk
  aml_program: {
    policy_version: {
      type: String,
      default: null
    },
    last_review_date: {
      type: Date,
      default: null
    },
    mlro_name: {
      type: String,
      default: null,
      trim: true
    }
  },
  fatca_giin: {
    type: String,
    default: null,
    trim: true
  },
  crs_registration: {
    type: Boolean,
    default: false
  },
  
  // Token Issuance Powers
  can_issue_tokens: {
    type: Boolean,
    default: true
  },
  max_token_offerings: {
    type: Number,
    default: null
  },
  authorized_token_types: [{
    type: String,
    enum: ['equity', 'debt', 'hybrid', 'utility', 'asset_backed', 'fund_units']
  }],
  
  // Operational Status
  status: {
    type: String,
    enum: ['active', 'dormant', 'liquidating', 'dissolved'],
    default: 'active',
    index: true
  },
  
  // Contact Information
  contact_email: {
    type: String,
    default: null,
    lowercase: true,
    trim: true
  },
  contact_phone: {
    type: String,
    default: null,
    trim: true
  },
  website: {
    type: String,
    default: null,
    trim: true
  },
  
  // Metadata
  created_by: {
    type: String,
    required: true,
    default: 'system'
  },
  notes: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  collection: 'spvs'
});

// Indexes for efficient querying
spvSchema.index({ jurisdiction: 1, status: 1 });
spvSchema.index({ primary_regulator: 1 });
spvSchema.index({ 'licenses.regulator': 1, 'licenses.is_active': 1 });
spvSchema.index({ 'directors.is_active': 1 });
spvSchema.index({ incorporation_date: -1 });
spvSchema.index({ created_at: -1 });

// Virtual for primary address
spvSchema.virtual('primary_address').get(function() {
  return this.addresses?.find(addr => addr.is_registered_office) || this.addresses?.[0] || null;
});

// Virtual for active directors
spvSchema.virtual('active_directors').get(function() {
  return this.directors?.filter(dir => dir.is_active) || [];
});

// Virtual for active licenses
spvSchema.virtual('active_licenses').get(function() {
  return this.licenses?.filter(lic => lic.is_active && 
    (!lic.expires_at || lic.expires_at > new Date())) || [];
});

// Methods
spvSchema.methods.isValidForTokenIssuance = function() {
  const activeLicenses = this.active_licenses;
  const hasActiveDirectors = this.active_directors.length > 0;
  const hasActiveBankAccount = this.bank_accounts?.some(acc => acc.is_active) || false;
  
  return {
    valid: this.status === 'active' && 
           this.can_issue_tokens && 
           hasActiveDirectors && 
           hasActiveBankAccount,
    reasons: {
      entity_active: this.status === 'active',
      can_issue: this.can_issue_tokens,
      has_directors: hasActiveDirectors,
      has_banking: hasActiveBankAccount,
      has_licenses: activeLicenses.length > 0
    }
  };
};

spvSchema.methods.getComplianceProfile = function() {
  return {
    jurisdiction: this.jurisdiction,
    regulator: this.primary_regulator,
    entity_type: this.entity_type,
    licenses: this.active_licenses.map(lic => ({
      type: lic.license_type,
      regulator: lic.regulator,
      number: lic.license_number,
      expires: lic.expires_at
    })),
    aml_program: this.aml_program,
    fatca_registered: !!this.fatca_giin,
    crs_registered: this.crs_registration
  };
};

// Pre-save middleware
spvSchema.pre('save', function(next) {
  // Ensure only one primary bank account per currency
  if (this.bank_accounts?.length > 0) {
    const currencies = new Set();
    this.bank_accounts.forEach(account => {
      if (account.is_primary) {
        if (currencies.has(account.currency)) {
          account.is_primary = false;
        } else {
          currencies.add(account.currency);
        }
      }
    });
  }
  
  next();
});

// Ensure virtual fields are serialized
spvSchema.set('toJSON', { virtuals: true });

const SPV = mongoose.model('SPV', spvSchema);

module.exports = SPV; 