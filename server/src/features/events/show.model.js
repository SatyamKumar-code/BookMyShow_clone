import mongoose from 'mongoose';

const seatSubSchema = new mongoose.Schema(
  {
    seatId: {
      type: String,
      required: true,
    },
    row: {
      type: String,
      required: true,
    },
    number: {
      type: Number,
      required: true,
    },
    isAisleAfter: {
      type: Boolean,
      default: false,
    },
    tier: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['available', 'locked', 'booked', 'blocked'],
      default: 'available',
    },
    lockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lockExpiresAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const showSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    venueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      required: true,
      index: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    format: {
      type: String,
      default: '2D',
    },
    language: {
      type: String,
      default: 'English',
    },
    isCancelled: {
      type: Boolean,
      default: false,
      index: true,
    },
    cancelReason: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    pricingConfig: {
      enabled: { type: Boolean, default: false },
      earlyBirdDiscountPercent: { type: Number, default: 15 },
      earlyBirdHoursBefore: { type: Number, default: 48 },
      surgeThresholdPercent: { type: Number, default: 70 },
      surgeMultiplierPercent: { type: Number, default: 15 },
      weekendSurgePercent: { type: Number, default: 10 },
    },
    seatingMode: {
      type: String,
      enum: ['seated', 'general_admission'],
      default: 'seated',
    },
    zones: {
      type: [
        {
          zoneId: { type: String, required: true, uppercase: true, trim: true },
          name: { type: String, required: true, trim: true },
          price: { type: Number, required: true },
          totalCapacity: { type: Number, required: true, min: 1 },
          bookedCount: { type: Number, default: 0, min: 0 },
          _id: false,
        },
      ],
      default: [],
    },
    gaLocks: {
      type: [
        {
          userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          zoneId: { type: String, required: true, uppercase: true },
          quantity: { type: Number, required: true, min: 1 },
          lockExpiresAt: { type: Date, required: true },
          _id: false,
        },
      ],
      default: [],
    },
    seats: {
      type: [seatSubSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

showSchema.index({ eventId: 1, city: 1, startTime: 1 });

/**
 * Deterministically build an array of seat subdocuments from a Venue layoutConfig.
 */
export function generateSeatsFromLayout(layoutConfig) {
  const rowCount = Number(layoutConfig?.rows) || 8;
  const colCount = Number(layoutConfig?.cols) || 12;
  const aisles = new Set((layoutConfig?.aisles || []).map(Number));
  const tiers = layoutConfig?.tiers || [];

  const rowTierMap = new Map();
  for (const tier of tiers) {
    for (const rowLabel of tier.rows || []) {
      rowTierMap.set(String(rowLabel).toUpperCase(), {
        name: tier.name,
        price: Number(tier.price),
      });
    }
  }

  const fallbackTier = tiers[0] || { name: 'Standard', price: 250 };
  const seats = [];

  for (let r = 0; r < rowCount; r += 1) {
    const rowLabel = String.fromCharCode(65 + r);
    const tierInfo = rowTierMap.get(rowLabel) || {
      name: fallbackTier.name,
      price: Number(fallbackTier.price),
    };

    for (let c = 1; c <= colCount; c += 1) {
      seats.push({
        seatId: `${rowLabel}${c}`,
        row: rowLabel,
        number: c,
        isAisleAfter: aisles.has(c),
        tier: tierInfo.name,
        price: tierInfo.price,
        status: 'available',
        lockedBy: null,
        lockExpiresAt: null,
      });
    }
  }

  return seats;
}

/**
 * Initialize Show standing-zone inventory buckets from a Venue zones config.
 */
export function generateZonesFromLayout(zones = []) {
  return (zones || []).map((z) => ({
    zoneId: String(z.zoneId || z.name || 'GA').trim().toUpperCase(),
    name: String(z.name || 'General Admission').trim(),
    price: Number(z.price) || 499,
    totalCapacity: Math.max(1, Number(z.capacity ?? z.totalCapacity) || 100),
    bookedCount: 0,
  }));
}

export const Show = mongoose.model('Show', showSchema);
