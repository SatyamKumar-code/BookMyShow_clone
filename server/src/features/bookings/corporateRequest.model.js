import mongoose from 'mongoose';

const corporateRequestSchema = new mongoose.Schema(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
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
    seatsRequested: {
      type: Number,
      required: true,
      min: [7, 'Corporate bulk bookings start at 7 seats'],
      max: [40, 'Corporate bulk bookings are capped at 40 seats per request'],
    },
    companyName: {
      type: String,
      required: [true, 'Company / organization name is required'],
      trim: true,
      maxlength: 100,
    },
    customerGstin: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
    },
    contactEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    status: {
      type: String,
      enum: ['pending', 'quoted', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    quotedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    adminNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const CorporateRequest = mongoose.model('CorporateRequest', corporateRequestSchema);
