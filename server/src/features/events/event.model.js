import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: [140, 'Title cannot exceed 140 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      enum: ['Movie', 'Concert', 'Comedy', 'Sports'],
      default: 'Movie',
      index: true,
    },
    genres: {
      type: [String],
      default: [],
    },
    languages: {
      type: [String],
      default: ['English'],
    },
    formats: {
      type: [String],
      default: ['2D'],
    },
    durationMinutes: {
      type: Number,
      default: 120,
      min: [15, 'Duration must be at least 15 minutes'],
    },
    censorRating: {
      type: String,
      enum: ['U', 'UA', 'UA 13+', 'UA 16+', 'A', 'S'],
      default: 'UA',
    },
    castCrew: {
      type: [
        {
          name: { type: String, required: true, trim: true, maxlength: 80 },
          role: { type: String, trim: true, default: 'Cast', maxlength: 60 },
          _id: false,
        },
      ],
      default: [],
    },
    releaseDate: {
      type: Date,
      default: Date.now,
    },
    releaseStatus: {
      type: String,
      enum: ['now_showing', 'coming_soon'],
      default: 'now_showing',
      index: true,
    },
    releaseSubscribersCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    releaseSubscribers: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: [],
      select: false,
    },
    rating: {
      type: Number,
      default: 8.5,
      min: 0,
      max: 10,
    },
    votesCount: {
      type: Number,
      default: 1200,
      min: 0,
    },
    interestedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    interestedUsers: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: [],
      select: false,
    },
    posterUrl: {
      type: String,
      required: [true, 'Poster URL is required'],
      trim: true,
    },
    bannerUrl: {
      type: String,
      trim: true,
      default: '',
    },
    trailerUrl: {
      type: String,
      trim: true,
      default: '',
    },
    cities: {
      type: [String],
      default: [],
      index: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ title: 'text', description: 'text', genres: 'text' });

export const Event = mongoose.model('Event', eventSchema);
