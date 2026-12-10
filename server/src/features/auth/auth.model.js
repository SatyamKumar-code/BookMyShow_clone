import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export function computeLoyaltyTier(points = 0) {
  const n = Number(points) || 0;
  if (n >= 1500) return 'Platinum';
  if (n >= 500) return 'Gold';
  return 'Silver';
}

export function generateReferralCode(name = 'BMS') {
  const prefix =
    String(name || 'BMS')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4) || 'USER';
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BMS${prefix}${suffix}`;
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'staff'],
      default: 'user',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedVenueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      default: null,
      index: true,
    },
    gateLabel: {
      type: String,
      trim: true,
      default: 'Main Gate',
    },
    preferredCity: {
      type: String,
      trim: true,
      default: 'Mumbai',
    },
    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    resetOtpHash: {
      type: String,
      default: '',
      select: false,
    },
    resetOtpExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
    },
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    referralRewarded: {
      type: Boolean,
      default: false,
    },
    loyaltyPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    loyaltyTier: {
      type: String,
      enum: ['Silver', 'Gold', 'Platinum'],
      default: 'Silver',
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    loginOtpHash: {
      type: String,
      default: '',
      select: false,
    },
    loginOtpExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    bmsPass: {
      isActive: { type: Boolean, default: false },
      planCode: { type: String, default: '' },
      planName: { type: String, default: '' },
      startedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
      convenienceWaiversRemaining: { type: Number, default: 0, min: 0 },
      monthlyPerksUsed: { type: Number, default: 0, min: 0 },
    },
    favoriteVenues: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Venue' }],
      default: [],
    },
    favoriteGenres: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function hashPasswordIfModified(next) {
  if (!this.referralCode && this.role === 'user') {
    this.referralCode = generateReferralCode(this.name);
  }
  this.loyaltyTier = computeLoyaltyTier(this.loyaltyPoints);

  if (!this.isModified('passwordHash')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  const isPopulatedVenue = Boolean(
    this.assignedVenueId && this.assignedVenueId._id && this.assignedVenueId.name
  );
  const assignedVenueId = isPopulatedVenue
    ? this.assignedVenueId._id.toString()
    : this.assignedVenueId
      ? this.assignedVenueId.toString()
      : null;

  const assignedVenue = isPopulatedVenue
    ? {
      id: this.assignedVenueId._id.toString(),
      name: this.assignedVenueId.name,
      city: this.assignedVenueId.city,
      screenName: this.assignedVenueId.screenName,
      address: this.assignedVenueId.address || '',
    }
    : null;

  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    isActive: this.isActive !== false,
    assignedVenueId,
    assignedVenue,
    gateLabel: this.gateLabel || 'Main Gate',
    preferredCity: this.preferredCity,
    walletBalance: Number(this.walletBalance) || 0,
    referralCode: this.referralCode || null,
    loyaltyPoints: Number(this.loyaltyPoints) || 0,
    loyaltyTier: this.loyaltyTier || computeLoyaltyTier(this.loyaltyPoints),
    twoFactorEnabled: Boolean(this.twoFactorEnabled),
    favoriteVenues: (this.favoriteVenues || []).map((v) => v?._id?.toString() || v.toString()),
    favoriteGenres: Array.isArray(this.favoriteGenres) ? this.favoriteGenres : [],
    bmsPass: this.bmsPass?.isActive
      ? {
          isActive: Boolean(this.bmsPass.isActive && this.bmsPass.expiresAt && new Date(this.bmsPass.expiresAt) > new Date()),
          planCode: this.bmsPass.planCode || '',
          planName: this.bmsPass.planName || '',
          expiresAt: this.bmsPass.expiresAt,
          convenienceWaiversRemaining: Number(this.bmsPass.convenienceWaiversRemaining) || 0,
        }
      : { isActive: false, planCode: '', planName: '', expiresAt: null, convenienceWaiversRemaining: 0 },
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
