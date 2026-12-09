import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { User } from './features/auth/auth.model.js';
import { Event } from './features/events/event.model.js';
import { Venue } from './features/events/venue.model.js';
import { generateSeatsFromLayout, Show } from './features/events/show.model.js';
import { PromoCode } from './features/bookings/promoCode.model.js';
import { SnackItem } from './features/bookings/snackItem.model.js';
import { invalidateEventsCache } from './features/admin/admin.service.js';

async function runSeed() {
  await connectDB();
  await connectRedis();

  console.log('[Seed] Creating demo accounts...');
  await User.deleteMany({ email: { $in: ['admin@bookmyshow.local', 'user@bookmyshow.local'] } });

  await User.create([
    {
      name: 'BMS Admin',
      email: 'admin@bookmyshow.local',
      passwordHash: 'Admin@123',
      role: 'admin',
      preferredCity: 'Mumbai',
    },
    {
      name: 'Aarav Mehta',
      email: 'user@bookmyshow.local',
      passwordHash: 'User@123',
      role: 'user',
      preferredCity: 'Mumbai',
    },
  ]);

  console.log('[Seed] Resetting demo venues, events, and shows...');
  await Show.deleteMany({});
  await Venue.deleteMany({});
  await Event.deleteMany({});

  const venues = await Venue.insertMany([
    {
      name: 'PVR ICON: Phoenix Palladium',
      city: 'Mumbai',
      address: 'Lower Parel, Mumbai',
      screenName: 'IMAX Laser Audi 1',
      layoutConfig: {
        rows: 8,
        cols: 12,
        aisles: [6],
        tiers: [
          { name: 'Recliner', rows: ['A', 'B'], price: 650 },
          { name: 'Executive', rows: ['C', 'D', 'E'], price: 380 },
          { name: 'Normal', rows: ['F', 'G', 'H'], price: 240 },
        ],
      },
    },
    {
      name: 'INOX: Garuda Mall',
      city: 'Bengaluru',
      address: 'Magrath Road, Ashok Nagar, Bengaluru',
      screenName: 'Insignia Screen 2',
      layoutConfig: {
        rows: 7,
        cols: 10,
        aisles: [5],
        tiers: [
          { name: 'Royal', rows: ['A', 'B'], price: 520 },
          { name: 'Club', rows: ['C', 'D', 'E'], price: 320 },
          { name: 'Classic', rows: ['F', 'G'], price: 210 },
        ],
      },
    },
    {
      name: 'PVR Director’s Cut: Ambience Mall',
      city: 'Delhi-NCR',
      address: 'Vasant Kunj, New Delhi',
      screenName: 'Luxe Audi 3',
      layoutConfig: {
        rows: 8,
        cols: 12,
        aisles: [4, 8],
        tiers: [
          { name: 'Prime Sofa', rows: ['A', 'B'], price: 700 },
          { name: 'Gold', rows: ['C', 'D', 'E', 'F'], price: 420 },
          { name: 'Silver', rows: ['G', 'H'], price: 260 },
        ],
      },
    },
  ]);

  const events = await Event.insertMany([
    {
      title: 'Interstellar: Beyond the Horizon',
      slug: 'interstellar-beyond-horizon',
      description:
        'A team of explorers journeys through a newly discovered wormhole in space to secure humanity’s survival across distant galaxies.',
      category: 'Movie',
      genres: ['Sci-Fi', 'Adventure', 'Drama'],
      languages: ['English', 'Hindi'],
      formats: ['IMAX 2D', '2D'],
      durationMinutes: 169,
      rating: 9.4,
      votesCount: 84500,
      posterUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1400&h=600&q=80',
      trailerUrl: 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
      cities: ['Mumbai', 'Bengaluru', 'Delhi-NCR'],
      isFeatured: true,
    },
    {
      title: 'Mumbai Midnight Symphony',
      slug: 'mumbai-midnight-symphony',
      description:
        'An electrifying orchestral-electronic crossover live concert featuring 40 musicians and synchronized stage visuals.',
      category: 'Concert',
      genres: ['Music', 'Electronic'],
      languages: ['English', 'Hindi'],
      formats: ['Live'],
      durationMinutes: 150,
      rating: 9.1,
      votesCount: 19200,
      posterUrl: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1400&h=600&q=80',
      trailerUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      cities: ['Mumbai', 'Delhi-NCR'],
      isFeatured: true,
    },
    {
      title: 'The Crimson Heist',
      slug: 'the-crimson-heist',
      description:
        'A razor-sharp thriller following an elite negotiator racing against time inside Mumbai’s high-stakes financial district.',
      category: 'Movie',
      genres: ['Action', 'Thriller'],
      languages: ['Hindi', 'Tamil', 'Telugu'],
      formats: ['2D', '4DX'],
      durationMinutes: 146,
      rating: 8.7,
      votesCount: 41300,
      posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&h=600&q=80',
      trailerUrl: 'https://www.youtube.com/watch?v=EXeTwQWrcwY',
      cities: ['Mumbai', 'Bengaluru', 'Delhi-NCR'],
      isFeatured: false,
    },
    {
      title: 'Late Night Standup Jam',
      slug: 'late-night-standup-jam',
      description:
        'Unfiltered crowd work, observational comedy, and surprise guest sets in an intimate auditorium setting.',
      category: 'Comedy',
      genres: ['Standup', 'Comedy'],
      languages: ['English', 'Hindi'],
      formats: ['Live'],
      durationMinutes: 95,
      rating: 8.9,
      votesCount: 7400,
      posterUrl: 'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1527224538127-2104bb71c51b?auto=format&fit=crop&w=1400&h=600&q=80',
      cities: ['Bengaluru', 'Mumbai'],
      isFeatured: false,
    },
    {
      title: 'Premier T20 Derby Night',
      slug: 'premier-t20-derby-night',
      description:
        'Floodlit stadium atmosphere screening and VIP fan-zone hospitality experience for the season’s biggest cricket clash.',
      category: 'Sports',
      genres: ['Cricket', 'Sports'],
      languages: ['English', 'Hindi'],
      formats: ['Live'],
      durationMinutes: 210,
      rating: 9.3,
      votesCount: 56800,
      posterUrl: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1400&h=600&q=80',
      cities: ['Mumbai', 'Bengaluru', 'Delhi-NCR'],
      isFeatured: true,
    },
    {
      title: 'Monsoon Melodies Live',
      slug: 'monsoon-melodies-live',
      description:
        'Acoustic indie soul and timeless cinema classics reimagined under warm stage lights.',
      category: 'Concert',
      genres: ['Music', 'Romance'],
      languages: ['Hindi', 'Marathi'],
      formats: ['Live'],
      durationMinutes: 130,
      rating: 8.8,
      votesCount: 11200,
      posterUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&h=900&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&h=600&q=80',
      cities: ['Mumbai', 'Delhi-NCR'],
      isFeatured: false,
    },
  ]);

  const now = new Date();
  const makeDateAtHour = (dayOffset, hour, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const showDocs = [];
  for (const event of events) {
    for (const venue of venues) {
      if (!event.cities.includes(venue.city)) continue;

      const slots = [
        makeDateAtHour(0, 18, 30),
        makeDateAtHour(0, 21, 15),
        makeDateAtHour(1, 16, 0),
        makeDateAtHour(1, 20, 0),
      ];

      for (const startTime of slots) {
        showDocs.push({
          eventId: event._id,
          venueId: venue._id,
          city: venue.city,
          startTime,
          format: event.formats[0] || '2D',
          language: event.languages[0] || 'English',
          seats: generateSeatsFromLayout(venue.layoutConfig),
        });
      }
    }
  }

  await Show.insertMany(showDocs);

  await PromoCode.deleteMany({ code: { $in: ['BMS100', 'WEEKEND20', 'FIRST50'] } });
  await PromoCode.insertMany([
    {
      code: 'BMS100',
      description: 'Flat ₹100 off on orders above ₹500',
      discountType: 'flat',
      discountValue: 100,
      minOrderAmount: 500,
      isActive: true,
    },
    {
      code: 'WEEKEND20',
      description: '20% off up to ₹150 on movie tickets',
      discountType: 'percent',
      discountValue: 20,
      maxDiscount: 150,
      minOrderAmount: 300,
      isActive: true,
    },
    {
      code: 'FIRST50',
      description: 'Flat ₹50 off on any show',
      discountType: 'flat',
      discountValue: 50,
      minOrderAmount: 200,
      isActive: true,
    },
  ]);

  await SnackItem.deleteMany({});
  await SnackItem.insertMany([
    {
      name: 'Classic Salted Popcorn (Large)',
      category: 'Popcorn',
      description: 'Freshly popped theater butter-salted popcorn',
      price: 240,
      isAvailable: true,
    },
    {
      name: 'Caramel Popcorn & 2 Pepsi Combo',
      category: 'Combo',
      description: 'Large caramel tub + two chilled 400ml Pepsi cups',
      price: 420,
      isAvailable: true,
    },
    {
      name: 'Loaded Nachos with Cheese Dip',
      category: 'Snacks',
      description: 'Crispy corn tortilla chips with warm jalapeno cheese',
      price: 260,
      isAvailable: true,
    },
    {
      name: 'Iced Cold Coffee (350ml)',
      category: 'Beverage',
      description: 'Chilled espresso blend topped with cream',
      price: 190,
      isAvailable: true,
    },
  ]);

  await invalidateEventsCache();

  console.log(
    `[Seed] Seeded 2 users, ${venues.length} venues, ${events.length} events, ${showDocs.length} shows, 3 promos & 4 snacks.`
  );
  console.log('[Seed] Demo Admin: admin@bookmyshow.local / Admin@123');
  console.log('[Seed] Demo User:  user@bookmyshow.local / User@123');

  await disconnectRedis();
  await mongoose.connection.close();
}

runSeed().catch(async (err) => {
  console.error('[Seed] Failed:', err);
  await disconnectRedis();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  process.exit(1);
});
