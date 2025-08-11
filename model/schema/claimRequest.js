const mongoose = require('mongoose');

const ClaimRequestSchema = new mongoose.Schema({
    investorWallet: { type: String, required: true, index: true },
    identityAddress: { type: String, required: true },
    tokenAddress: { type: String, required: true, index: true },
    issuerAddress: { type: String, required: false, index: true },
    claimTopic: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'KEY_ADDED', 'SIGNED', 'ADDED', 'REJECTED'], default: 'PENDING', index: true },
    signature: { type: String },
    claimData: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('ClaimRequest', ClaimRequestSchema);