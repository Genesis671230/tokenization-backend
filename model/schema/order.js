const mongoose = require('mongoose');

// Status history schema for audit trail
const statusHistorySchema = new mongoose.Schema({
  status: {
    type: String,
    required: true
  },
  changed_at: {
    type: Date,
    required: true,
    default: Date.now
  },
  changed_by: {
    type: String,
    default: 'system'
  },
  reason: {
    type: String,
    default: null
  },
  notes: {
    type: String,
    default: null
  }
}, { _id: false });

// Payment details schema
const paymentDetailsSchema = new mongoose.Schema({
  method: {
    type: String,
    enum: ['wallet', 'bank_wire', 'card', 'other'],
    required: true
  },
  network_id: {
    type: Number,
    default: null  // For wallet payments
  },
  tx_hash: {
    type: String,
    default: null,
    lowercase: true
  },
  bank_reference: {
    type: String,
    default: null,
    trim: true
  },
  card_last_four: {
    type: String,
    default: null,
    trim: true
  },
  provider: {
    type: String,
    enum: ['circle', 'fireblocks', 'stripe', 'bank_manual', 'metamask', 'other', null],
    default: null
  },
  provider_reference: {
    type: String,
    default: null,
    trim: true
  },
  confirmed_at: {
    type: Date,
    default: null
  },
  confirmation_block: {
    type: Number,
    default: null
  }
}, { _id: false });

// Fee structure schema
const feeStructureSchema = new mongoose.Schema({
  management_fee_pct: {
    type: Number,
    default: 0,
    min: 0,
    max: 10  // 10% max
  },
  performance_fee_pct: {
    type: Number,
    default: 0,
    min: 0,
    max: 50  // 50% max
  },
  subscription_fee: {
    type: Number,
    default: 0,
    min: 0
  },
  currency: {
    type: String,
    enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR', 'USDC', 'USDT'],
    default: 'USD'
  }
}, { _id: false });

// Contact information schema
const investorContactSchema = new mongoose.Schema({
  name: {
    type: String,
    default: null,
    trim: true
  },
  email: {
    type: String,
    default: null,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    default: null,
    trim: true
  }
}, { _id: false });

// Investor declarations (compliance acknowledgements)
const declarationsSchema = new mongoose.Schema({
  terms_accepted: {
    type: Boolean,
    required: true,
    default: false
  },
  us_person: {
    type: Boolean,
    default: null
  },
  pep_status: {
    type: String,
    enum: ['none', 'self', 'family', 'associate', null],
    default: null
  },
  marketing_consent: {
    type: Boolean,
    default: false
  }
}, { _id: false });

// Main order schema
const orderSchema = new mongoose.Schema({
  // Core Order Information
  order_number: {
    type: String,
    // required: true,
    unique: true,
    index: true
  },
  
  // Parties
  investor_wallet: {
    type: String,
    required: true,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/,
    index: true
  },
  investor_identity: {
    type: String,
    default: null,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  investor_contact: {
    type: investorContactSchema,
    default: () => ({})
  },
  
  // Token & Investment Details
  token_address: {
    type: String,
    required: true,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/,
    index: true
  },
  token_symbol: {
    type: String,
    required: true,
    uppercase: true,
    trim: true
  },
  spv_id: {
    type: String,
    default: 'spv_1',
    index: true
  },
  
  // Financial Terms
  investment_amount: {
    type: Number,
    required: true,
    min: 0
  },
  investment_currency: {
    type: String,
    required: true,
    enum: ['USD', 'AED', 'CHF', 'SGD', 'EUR', 'USDC', 'USDT'],
    uppercase: true
  },
  token_price: {
    type: Number,
    required: true,
    min: 0
  },
  expected_token_amount: {
    type: String,  // Use string to avoid precision issues
    required: true
  },
  
  // Fees
  fees: {
    type: feeStructureSchema,
    default: () => ({})
  },
  total_fees: {
    type: Number,
    default: 0,
    min: 0
  },
  net_investment: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Payment Information
  payment_details: {
    type: paymentDetailsSchema,
    required: true
  },
  
  // Order Status
  status: {
    type: String,
    enum: [
      'draft',
      'pending_payment',
      'payment_pending',
      'payment_confirmed',
      'compliance_review',
      'approved',
      'rejected',
      'allocated',
      'settled',
      'cancelled',
      'failed'
    ],
    default: 'pending_payment',
    index: true
  },
  
  // Compliance & Eligibility
  eligibility_snapshot: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  declarations: {
    type: declarationsSchema,
    required: true,
    default: () => ({ terms_accepted: false })
  },
  compliance_notes: {
    type: String,
    default: null
  },
  kyc_verified_at: {
    type: Date,
    default: null
  },
  sanctions_cleared_at: {
    type: Date,
    default: null
  },
  
  // Allocation Details
  allocated_token_amount: {
    type: String,
    default: null
  },
  allocation_tx_hash: {
    type: String,
    default: null,
    lowercase: true
  },
  allocation_date: {
    type: Date,
    default: null
  },
  
  // Risk & Limits
  risk_assessment: {
    level: {
      type: String,
      enum: ['low', 'medium', 'high', null],
      default: null
    },
    factors: [{
      factor: String,
      score: Number,
      description: String
    }],
    overall_score: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    }
  },
  
  // Regulatory
  jurisdiction: {
    type: String,
    // required: true,
    length: 2,
    uppercase: true
  },
  regulatory_exemption: {
    type: String,
    default: null
  },
  suitability_assessment: {
    conducted_at: {
      type: Date,
      default: null
    },
    conducted_by: {
      type: String,
      default: null
    },
    outcome: {
      type: String,
      enum: ['suitable', 'unsuitable', 'conditionally_suitable', null],
      default: null
    },
    notes: {
      type: String,
      default: null
    }
  },
  
  // Settlement & Delivery
  settlement_method: {
    type: String,
    enum: ['onchain_direct', 'custodial', 'nominee', 'other'],
    default: 'onchain_direct'
  },
  delivery_address: {
    type: String,
    default: null,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  
  // Audit Trail
  status_history: [statusHistorySchema],
  
  // External References
  offchain_reference: {
    type: String,
    default: null,
    trim: true
  },
  crm_id: {
    type: String,
    default: null,
    trim: true
  },
  
  // Important Dates
  subscription_deadline: {
    type: Date,
    default: null
  },
  settlement_deadline: {
    type: Date,
    default: null
  },
  
  // Metadata
  created_by: {
    type: String,
    default: 'investor'
  },
  reviewed_by: {
    type: String,
    default: null
  },
  approved_by: {
    type: String,
    default: null
  },
  notes: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  collection: 'orders'
});

// Indexes for efficient querying
orderSchema.index({ investor_wallet: 1, created_at: -1 });
orderSchema.index({ token_address: 1, status: 1, created_at: -1 });
orderSchema.index({ spv_id: 1, status: 1 });
orderSchema.index({ status: 1, created_at: -1 });
orderSchema.index({ jurisdiction: 1, status: 1 });
orderSchema.index({ 'payment_details.tx_hash': 1 }, { sparse: true });
orderSchema.index({ order_number: 1 }, { unique: true });
orderSchema.index({ 'investor_contact.email': 1 }, { sparse: true });

// Virtual for order display ID
orderSchema.virtual('display_id').get(function() {
  return this.order_number || `ORD-${this._id.toString().slice(-8).toUpperCase()}`;
});

// Virtual for current status
orderSchema.virtual('current_status').get(function() {
  return this.status_history?.length > 0 
    ? this.status_history[this.status_history.length - 1]
    : { status: this.status, changed_at: this.created_at, changed_by: 'system' };
});

// Virtual for settlement status
orderSchema.virtual('settlement_status').get(function() {
  if (this.status === 'settled') return 'complete';
  if (this.allocated_token_amount && this.allocation_tx_hash) return 'allocated';
  if (this.status === 'approved') return 'pending_allocation';
  return 'none';
});

// Methods
orderSchema.methods.updateStatus = function(newStatus, changedBy = 'system', reason = null, notes = null) {
  this.status = newStatus;
  this.status_history.push({
    status: newStatus,
    changed_at: new Date(),
    changed_by: changedBy,
    reason: reason,
    notes: notes
  });
  return this.save();
};

orderSchema.methods.canTransitionTo = function(newStatus) {
  const validTransitions = {
    'draft': ['pending_payment', 'cancelled'],
    'pending_payment': ['payment_pending', 'cancelled'],
    'payment_pending': ['payment_confirmed', 'failed', 'cancelled'],
    'payment_confirmed': ['compliance_review', 'approved', 'rejected'],
    'compliance_review': ['approved', 'rejected'],
    'approved': ['allocated', 'cancelled'],
    'allocated': ['settled'],
    'rejected': [],
    'settled': [],
    'cancelled': [],
    'failed': ['pending_payment']
  };
  
  return validTransitions[this.status]?.includes(newStatus) || false;
};

orderSchema.methods.calculateTokenAmount = function() {
  if (!this.net_investment || !this.token_price) return '0';
  return (this.net_investment / this.token_price).toString();
};

orderSchema.methods.getComplianceStatus = function() {
  const snapshot = this.eligibility_snapshot;
  return {
    eligible: snapshot?.eligible || false,
    has_identity: snapshot?.hasIdentity || false,
    missing_claims: snapshot?.missingClaims || [],
    kyc_verified: !!this.kyc_verified_at,
    sanctions_cleared: !!this.sanctions_cleared_at,
    overall_compliant: snapshot?.eligible && !!this.kyc_verified_at && !!this.sanctions_cleared_at
  };
};

// Pre-save middleware
orderSchema.pre('save', function(next) {
  // Generate order number if not set
  if (!this.order_number) {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substr(2, 4).toUpperCase();
    this.order_number = `ORD-${timestamp}-${random}`;
  }
  
  // Calculate net investment if not set
  if (this.investment_amount && !this.net_investment) {
    this.net_investment = this.investment_amount - (this.total_fees || 0);
  }
  
  // Ensure status history is initialized
  if (this.isNew && this.status_history.length === 0) {
    this.status_history.push({
      status: this.status,
      changed_at: new Date(),
      changed_by: this.created_by || 'system'
    });
  }
  
  next();
});

// Pre-findOneAndUpdate middleware
orderSchema.pre('findOneAndUpdate', function(next) {
  this.set({ updated_at: new Date() });
  next();
});

// Ensure virtual fields are serialized
orderSchema.set('toJSON', { virtuals: true });

const Order = mongoose.model('Order', orderSchema);

module.exports = Order; 