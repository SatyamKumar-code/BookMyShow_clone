import mongoose from 'mongoose';

const waitlistSchema = new mongoose.Schema(
  {
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    seatsWanted: {
      type: Number,
      default: 2,
      min: 1,
      max: 6,
    },
    status: {
      type: String,
      enum: ['waiting', 'notified'],
      default: 'waiting',
      index: true,
    },
    notifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

waitlistSchema.index({ showId: 1, userId: 1 }, { unique: true });

export const Waitlist = mongoose.model('Waitlist', waitlistSchema);
