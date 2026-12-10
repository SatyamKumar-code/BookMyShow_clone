import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema(
  {
    seatId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    tier: {
      type: String,
      default: 'Standard',
    },
    label: {
      type: String,
      trim: true,
      default: 'Friend',
      maxlength: 60,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paid: {
      type: Boolean,
      default: false,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paidByName: {
      type: String,
      default: '',
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const splitSessionSchema = new mongoose.Schema(
  {
    splitCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    venueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      required: true,
    },
    seats: {
      type: [{ seatId: String, tier: String, price: Number }],
      required: true,
    },
    subtotal: {
      type: Number,
      required: true,
    },
    convenienceFee: {
      type: Number,
      required: true,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    participants: {
      type: [participantSchema],
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'completed', 'expired'],
      default: 'open',
      index: true,
    },
    bookingCode: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export const SplitSession = mongoose.model('SplitSession', splitSessionSchema);
