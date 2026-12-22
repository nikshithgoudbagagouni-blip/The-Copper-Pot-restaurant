const mongoose = require('mongoose');

const auditEventSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: [true, 'Event type is required'],
      trim: true,
      maxlength: 100,
      index: true
    },
    entityType: {
      type: String,
      required: [true, 'Entity type is required'],
      trim: true,
      maxlength: 60
    },
    entityId: { type: String, trim: true, maxlength: 64, default: null },
    actorName: { type: String, trim: true, maxlength: 120, default: 'System' },
    actorRole: { type: String, trim: true, maxlength: 30, default: 'system' },
    ipAddress: { type: String, trim: true, maxlength: 64, default: null },
    outcome: {
      type: String,
      enum: ['success', 'failure', 'blocked'],
      default: 'success',
      index: true
    },
    activityLogRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ActivityLog',
      default: null
    },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  {
    timestamps: true,
    collection: 'audit_events'
  }
);

auditEventSchema.index({ createdAt: -1, eventType: 1 });

module.exports = mongoose.models.AuditEvent || mongoose.model('AuditEvent', auditEventSchema);
