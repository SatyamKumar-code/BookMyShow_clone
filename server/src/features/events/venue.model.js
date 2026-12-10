import mongoose from 'mongoose';

const tierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    rows: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Each tier must specify at least one row',
      },
    },
    price: {
      type: Number,
      required: true,
      min: [50, 'Ticket price must be at least 50 INR'],
    },
  },
  { _id: false }
);

const gaZoneConfigSchema = new mongoose.Schema(
  {
    zoneId: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: [50, 'Ticket price must be at least 50 INR'] },
    capacity: { type: Number, required: true, min: [10, 'Zone capacity must be at least 10'] },
  },
  { _id: false }
);

const venueSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Venue name is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      index: true,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    screenName: {
      type: String,
      trim: true,
      default: 'Audi 1',
    },
    amenities: {
      type: [String],
      default: ['M-Ticket', 'Food Court'],
    },
    seatingMode: {
      type: String,
      enum: ['seated', 'general_admission'],
      default: 'seated',
    },
    zones: {
      type: [gaZoneConfigSchema],
      default: [],
    },
    layoutConfig: {
      rows: {
        type: Number,
        min: 1,
        max: 20,
        default: 8,
      },
      cols: {
        type: Number,
        min: 4,
        max: 24,
        default: 12,
      },
      aisles: {
        type: [Number],
        default: [6],
      },
      tiers: {
        type: [tierSchema],
        default: [],
      },
    },
  },
  {
    timestamps: true,
  }
);

export const Venue = mongoose.model('Venue', venueSchema);
