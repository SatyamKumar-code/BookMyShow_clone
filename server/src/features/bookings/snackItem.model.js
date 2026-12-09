import mongoose from 'mongoose';

const snackItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Snack name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Popcorn', 'Beverage', 'Combo', 'Snacks'],
      default: 'Combo',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    price: {
      type: Number,
      required: true,
      min: [10, 'Price must be at least 10 INR'],
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const SnackItem = mongoose.model('SnackItem', snackItemSchema);
