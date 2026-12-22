const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: [true, 'Action is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    module: {
      type: String,
      enum: ['auth', 'menu', 'orders', 'billing', 'tables', 'files', 'streams', 'system'],
      default: 'system',
      index: true
    },
    actorId: { type: Number, default: null },
    actorName: { type: String, trim: true, maxlength: 120, default: 'System' },
    actorRole: {
      type: String,
      enum: ['admin', 'waiter', 'kitchen', 'customer', 'system'],
      default: 'system',
      index: true
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'error'],
      default: 'info',
      index: true
    },
    details: { type: String, trim: true, maxlength: 1000, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  {
    timestamps: true,
    collection: 'activity_logs'
  }
);

activityLogSchema.index({ createdAt: -1, module: 1 });

module.exports = mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);
