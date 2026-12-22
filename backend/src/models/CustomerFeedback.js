const mongoose = require('mongoose');

const customerFeedbackSchema = new mongoose.Schema(
  {
    customerId: { type: Number, default: null, index: true },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    tableNumber: { type: String, trim: true, maxlength: 30, default: 'General' },
    billId: { type: Number, default: null },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      index: true
    },
    category: {
      type: String,
      enum: ['food', 'service', 'ambiance', 'cleanliness', 'overall'],
      default: 'overall',
      index: true
    },
    comment: {
      type: String,
      required: [true, 'Comment is required'],
      trim: true,
      minlength: 3,
      maxlength: 1000
    },
    tags: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['new', 'reviewed', 'resolved', 'archived'],
      default: 'new',
      index: true
    },
    staffResponse: { type: String, trim: true, maxlength: 1000, default: '' },
    respondedBy: { type: String, trim: true, maxlength: 120, default: null },
    activityLogRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ActivityLog',
      default: null
    }
  },
  {
    timestamps: true,
    collection: 'customer_feedback'
  }
);

customerFeedbackSchema.index({ createdAt: -1, status: 1 });

module.exports = mongoose.models.CustomerFeedback || mongoose.model('CustomerFeedback', customerFeedbackSchema);
