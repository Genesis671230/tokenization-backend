const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  // Basic Information
  employeeId: {
    type: String,
    // required: true,
    unique: true
  },
  firstName: {
    type: String,
    required: [true, 'First name is required']
  },
  lastName: {
    type: String,
    // required: [true, 'Last name is required']
  },
  fullName: {
    type: String,
    default: function() {
      return `${this.firstName} ${this.lastName}`;
    }
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    validate: {
      validator: function(v) {
        return /^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/.test(v);
      },
      message: props => `${props.value} is not a valid email!`
    }
  },
  phoneNumber: {
    type: String,
    // required: [true, 'Phone number is required'],
    // validate: {
    //   validator: function(v) {
    //     return /^\+?[\d\s-]{10,}$/.test(v);
    //   },
    //   message: props => `${props.value} is not a valid phone number!`
    // }
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters']
  },

  // Role & Department
  role: {
    type: String,
    enum: ['admin', 'user', 'manager'],
    default: 'user'
  },
  
  lastLogin: Date,
  deleted: {
    type: Boolean,
    default: false
  },

  // Entry Tracking
  entries: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceEntryData'
  }],
  entryCount: {
    type: Number,
    default: 0
  },
  lastEntryDate: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for entry statistics
userSchema.virtual('entryStats').get(function() {
  return {
    total: this.entryCount,
    lastSubmission: this.lastEntryDate
  };
});

// Pre-save middleware to update fullName
userSchema.pre('save', function(next) {
  this.fullName = `${this.firstName} ${this.lastName}`;
  next();
});

const User = mongoose.model('User', userSchema);
module.exports = User;
