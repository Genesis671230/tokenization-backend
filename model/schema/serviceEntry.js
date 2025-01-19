const mongoose = require('mongoose');

// Schema for translations (en/ar)
const translationSchema = new mongoose.Schema({
  en: { type: String, required: true },
  ar: { type: String, required: true }
}, { _id: false });

// Schema for required fields
const requiredFieldSchema = new mongoose.Schema({
  label: translationSchema,
  name: { type: String, required: true },
  placeholder: translationSchema,
  type: { 
    type: String, 
    required: true,
    enum: ['text', 'number', 'date', 'option']
  },
  validation: { type: String },
  max_length: { type: Number },
  default_value: { type: String, default: '' },
  validation_error_message: translationSchema
}, { _id: false });

// Main service schema
const serviceEntrySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  id: {
    type: String,
    required: true,
    unique: true
  },
  required_fields: [requiredFieldSchema]
}, {
  timestamps: true,
  versionKey: false
});

const ServiceEntry = mongoose.model('Service', serviceEntrySchema);

module.exports = ServiceEntry; 