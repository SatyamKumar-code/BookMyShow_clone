import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['booking', 'refund', 'waitlist', 'referral', 'system'],
      default: 'system',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    link: {
      type: String,
      default: '',
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Notification = mongoose.model('Notification', notificationSchema);

/**
 * Safely create a persistent in-app notification without failing primary flows.
 */
export async function createInAppNotification({
  userId,
  type = 'system',
  title,
  message,
  link = '',
}) {
  try {
    if (!userId || mongoose.connection.readyState !== 1) return null;
    return await Notification.create({
      userId,
      type,
      title: String(title || 'Notification').slice(0, 120),
      message: String(message || '').slice(0, 300),
      link: String(link || ''),
    });
  } catch (err) {
    console.warn('[Notification] Create failed:', err.message);
    return null;
  }
}
