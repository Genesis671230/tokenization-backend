const mongoose = require('mongoose');

const drivingLicenseSchema = new mongoose.Schema({
  // Personal Information
  fullName: {
    type: String,
    required: [true, 'Full name is required']
  },
  fatherName: {
    type: String,
    required: [true, 'Father name is required']
  },
  cnic: {
    type: String,
    required: [true, 'CNIC is required'],
    unique: true,
    validate: {
      validator: function(v) {
        return /^\d{5}-\d{7}-\d{1}$/.test(v);
      },
      message: props => `${props.value} is not a valid CNIC number!`
    }
  },
  dateOfBirth: {
    type: Date,
    required: [true, 'Date of birth is required']
  },
  gender: {
    type: String,
    enum: ['M', 'F', 'O'],
    required: [true, 'Gender is required']
  },
  bloodGroup: {
    type: String,
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    required: [true, 'Blood group is required']
  },

  // Contact Information
  permanentAddress: {
    type: String,
    required: [true, 'Permanent address is required']
  },
  currentAddress: {
    type: String,
    required: [true, 'Current address is required']
  },
  contactNumber: {
    type: String,
    validate: {
      validator: function(v) {
        return /^\d{11}$/.test(v);
      },
      message: props => `${props.value} is not a valid phone number!`
    }
  },

  // License Information
  licenseNumber: {
    type: String,
    required: false,
    unique: true
  },
  issueDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  expiryDate: {
    type: Date,
    required: true
  },
  province: {
    type: String,
    enum: ['Punjab', 'Sindh', 'KPK', 'Balochistan'],
    required: true
  },
  licenseType: {
    type: String,
    enum: ['Learner', 'Regular'],
    required: true
  },
  vehicleTypes: [{
    type: String,
    enum: ['MOTORCYCLE', 'CAR', 'LTV', 'HTV', 'PSV'],
    required: true
  }],

  // Images and Documents
  profileImage: {
    type: String,
    required: [true, 'Profile image is required']
  },
  fingerprint: {
    type: String,
    required: [true, 'Fingerprint image is required']
  },
  signature: {
    type: String
  },

  // Status
  status: {
    type: String,
    enum: ['active', 'expired', 'suspended', 'cancelled'],
    default: 'active'
  },

// Metadata
  qrCode: {
    type: String
  },
  issuingAuthority: {
    type: String,
    required: true
  },
  verificationUrl: {
    type: String
  }
}, {
  timestamps: true
});

// Generate License Number
drivingLicenseSchema.pre('validate', async function(next) {
    try {
      if (this.isNew && !this.licenseNumber) {
        const year = new Date().getFullYear().toString().substr(-2);
        const province = this.province.substr(0, 3).toUpperCase();
        const random = Math.floor(Math.random() * 100000).toString().padStart(5, '0');
        
        // Set license number
        this.licenseNumber = `${province}-${year}-${random}`;
        
        // Generate QR Code URL and Verification URL
        const licenseURL = `https://verify.license.gov.pk/${this.licenseNumber}`;
        this.qrCode = licenseURL;
        this.verificationUrl = licenseURL;
  
        console.log(`Generated License Number: ${this.licenseNumber}`);
        console.log(`QR Code URL: ${this.qrCode}`);
      }
      next();
    } catch (error) {
      next(error);
    }
  });

const DrivingLicense = mongoose.model('DrivingLicense', drivingLicenseSchema);

module.exports = DrivingLicense; 