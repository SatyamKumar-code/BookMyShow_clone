import mongoose from 'mongoose';

const concessionLineItemSchema = new mongoose.Schema(
  {
    snackId: { type: mongoose.Schema.Types.ObjectId, ref: 'SnackItem', required: true },
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1, max: 10 },
  },
  { _id: false }
);

const concessionOrderSchema = new mongoose.Schema(
  {
    orderCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    bookingCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: true,
      index: true,
    },
    venueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    items: {
      type: [concessionLineItemSchema],
      required: true,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
    },
    deliveryMode: {
      type: String,
      enum: ['counter_pickup', 'in_seat'],
      default: 'counter_pickup',
    },
    seatLabel: {
      type: String,
      default: '',
      trim: true,
    },
    pickupPin: {
      type: String,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ['wallet', 'upi', 'card'],
      default: 'upi',
    },
    walletAmountUsed: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['preparing', 'ready', 'delivered', 'cancelled'],
      default: 'preparing',
      index: true,
    },
    updatedByStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    readyAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const ConcessionOrder = mongoose.model('ConcessionOrder', concessionOrderSchema);
