import mongoose from 'mongoose';

export const SUPPORT_CATEGORIES = [
  'double_debit',
  'seat_issue',
  'qr_problem',
  'cancellation_refund',
  'general',
];

const supportTicketSchema = new mongoose.Schema(
  {
    ticketCode: {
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
    bookingCode: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
    },
    category: {
      type: String,
      enum: SUPPORT_CATEGORIES,
      default: 'general',
    },
    subject: {
      type: String,
      required: [true, 'Support subject is required'],
      trim: true,
      minlength: [3, 'Subject must be at least 3 characters'],
      maxlength: [120, 'Subject cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Please describe the issue (at least 10 characters)'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    status: {
      type: String,
      enum: ['open', 'in_review', 'resolved', 'rejected'],
      default: 'open',
      index: true,
    },
    adminNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Admin note cannot exceed 500 characters'],
    },
    goodwillCreditAmount: {
      type: Number,
      default: 0,
      min: 0,
      max: 5000,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
