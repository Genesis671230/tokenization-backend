const mongoose = require('mongoose');

const serviceEntryDataSchema = new mongoose.Schema({
  serviceId: {
    type: String,
    required: true,
    ref: 'Service'
  },
  serviceName: {
    type: String,
    required: true
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'User'
  },
  data: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed'],
    default: 'pending'
  }
}, {
  timestamps: true
});

const ServiceEntryData = mongoose.model('ServiceEntryData', serviceEntryDataSchema);

module.exports = ServiceEntryData; 