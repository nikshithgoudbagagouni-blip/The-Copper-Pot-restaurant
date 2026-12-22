const mongoose = require('mongoose');

const restaurantNotificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      minlength: 2,
      maxlength: 140
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      minlength: 2,
      maxlength: 500
    },
    channel: {
      type: String,
      enum: ['kitchen', 'waiter', 'admin', 'customer'],
      default: 'admin',
      index: true
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true
    },
    tableId: { type: Number, default: null },
    status: {
      type: String,
      enum: ['unread', 'read', 'acknowledged'],
      default: 'unread',
      index: true
    },
    acknowledgedBy: { type: String, trim: true, maxlength: 120, default: null },
    acknowledgedAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    collection: 'restaurant_notifications'
  }
);

restaurantNotificationSchema.index({ createdAt: -1, channel: 1, status: 1 });

module.exports =
  mongoose.models.RestaurantNotification ||
  mongoose.model('RestaurantNotification', restaurantNotificationSchema);
