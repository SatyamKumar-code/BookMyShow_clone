import mongoose from 'mongoose';

const bookedSeatSchema = new mongoose.Schema(
  {
    seatId: { type: String, required: true },
    tier: { type: String, required: true },
    price: { type: Number, required: true },
  },
  { _id: false }
);

const bookedSnackSchema = new mongoose.Schema(
  {
    snackId: { type: mongoose.Schema.Types.ObjectId, ref: 'SnackItem' },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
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
      type: [bookedSeatSchema],
      required: true,
    },
    seatingMode: {
      type: String,
      enum: ['seated', 'general_admission'],
      default: 'seated',
    },
    gaItems: {
      type: [
        {
          zoneId: { type: String, required: true, uppercase: true },
          name: { type: String, required: true },
          quantity: { type: Number, required: true, min: 1 },
          unitPrice: { type: Number, required: true },
          _id: false,
        },
      ],
      default: [],
    },
    totalHeadcount: {
      type: Number,
      default: 0,
    },
    subtotal: {
      type: Number,
      required: true,
    },
    promoCode: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    snacks: {
      type: [bookedSnackSchema],
      default: [],
    },
    snacksTotal: {
      type: Number,
      default: 0,
    },
    convenienceFee: {
      type: Number,
      required: true,
      default: 0,
    },
    passFeeWaived: {
      type: Boolean,
      default: false,
    },
    passFeeSaved: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    walletAmountUsed: {
      type: Number,
      default: 0,
    },
    giftCardCode: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
    },
    giftCardAmountUsed: {
      type: Number,
      default: 0,
    },
    customerGstin: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
    },
    companyName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    razorpayOrderId: {
      type: String,
      default: '',
    },
    razorpayPaymentId: {
      type: String,
      default: '',
    },
    qrCodeDataUrl: {
      type: String,
      default: '',
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'wallet', 'razorpay', 'gift_card'],
      default: 'upi',
    },
    paymentMethodLabel: {
      type: String,
      default: 'UPI',
    },
    cancellationFee: {
      type: Number,
      default: 0,
    },
    refundAmount: {
      type: Number,
      default: 0,
    },
    refundStatus: {
      type: String,
      enum: ['none', 'processed', 'failed'],
      default: 'none',
    },
    refundDestination: {
      type: String,
      enum: ['none', 'original', 'wallet'],
      default: 'none',
    },
    razorpayRefundId: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    entryStatus: {
      type: String,
      enum: ['pending', 'partially_checked_in', 'checked_in', 'missed'],
      default: 'pending',
      index: true,
    },
    checkedInSeats: {
      type: [String],
      default: [],
    },
    qrSignature: {
      type: String,
      default: '',
    },
    qrNonce: {
      type: String,
      default: '',
    },
    transferredFromUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    transferredToEmail: {
      type: String,
      default: '',
    },
    transferredAt: {
      type: Date,
      default: null,
    },
    resaleStatus: {
      type: String,
      enum: ['none', 'listed', 'sold'],
      default: 'none',
      index: true,
    },
    resaleListedAt: {
      type: Date,
      default: null,
    },
    resaleSoldAt: {
      type: Date,
      default: null,
    },
    resalePrice: {
      type: Number,
      default: 0,
    },
    reminderSent: {
      type: Boolean,
      default: false,
      index: true,
    },
    scannedAt: {
      type: Date,
      default: null,
    },
    scannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    scannedGateLabel: {
      type: String,
      default: '',
    },
    scannedVenueName: {
      type: String,
      default: '',
    },
    rescheduledCount: {
      type: Number,
      default: 0,
    },
    rescheduledFrom: {
      type: {
        showId: mongoose.Schema.Types.ObjectId,
        showStartTime: Date,
        venueName: String,
        seats: [String],
        totalAmount: Number,
        rescheduledAt: Date,
      },
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Booking = mongoose.model('Booking', bookingSchema);
