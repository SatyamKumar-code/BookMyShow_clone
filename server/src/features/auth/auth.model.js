import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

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
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function hashPasswordIfModified(next) {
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
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
