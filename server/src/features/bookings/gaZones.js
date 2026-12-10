import { AppError } from '../../middlewares/errorHandler.js';

export const DEFAULT_MAX_GA_PER_BOOKING = 6;

export function slugifyZoneId(name, fallbackIdx = 0) {
  const clean = String(name || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `ZONE_${fallbackIdx + 1}`;
}

/**
 * Normalize Admin-supplied General Admission / Standing Zone configuration.
 */
export function normalizeGaZonesConfig(zones = []) {
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new AppError('At least one General Admission standing zone is required', 400);
  }

  const seenIds = new Set();
  return zones.map((zone, idx) => {
    const name = String(zone?.name || '').trim();
    if (!name) {
      throw new AppError(`Zone #${idx + 1} must have a valid name`, 400);
    }
    const price = Number(zone?.price);
    if (!Number.isFinite(price) || price < 50) {
      throw new AppError(`Zone "${name}" price must be at least ₹50`, 400);
    }
    const capacity = Number(zone?.capacity ?? zone?.totalCapacity);
    if (!Number.isFinite(capacity) || capacity < 10 || capacity > 100000) {
      throw new AppError(`Zone "${name}" capacity must be between 10 and 100,000`, 400);
    }

    let zoneId = String(zone?.zoneId || slugifyZoneId(name, idx)).trim().toUpperCase();
    if (seenIds.has(zoneId)) {
      zoneId = `${zoneId}_${idx + 1}`;
    }
    seenIds.add(zoneId);

    return {
      zoneId,
      name,
      price: Math.round(price),
      capacity: Math.round(capacity),
    };
  });
}

/**
 * Compute remaining spots for one GA zone subtracting confirmed bookings & active holds.
 */
export function computeZoneAvailability({
  zone,
  gaLocks = [],
  excludeUserId = null,
  now = new Date(),
}) {
  const totalCapacity = Math.max(0, Number(zone?.totalCapacity ?? zone?.capacity) || 0);
  const bookedCount = Math.max(0, Number(zone?.bookedCount) || 0);
  let activeLockedCount = 0;

  for (const lock of gaLocks || []) {
    if (lock.zoneId !== zone.zoneId) continue;
    if (excludeUserId && lock.userId?.toString() === String(excludeUserId)) continue;
    if (lock.lockExpiresAt && new Date(lock.lockExpiresAt) > now) {
      activeLockedCount += Math.max(0, Number(lock.quantity) || 0);
    }
  }

  const remainingCapacity = Math.max(0, totalCapacity - bookedCount - activeLockedCount);
  return {
    totalCapacity,
    bookedCount,
    activeLockedCount,
    remainingCapacity,
  };
}

/**
 * Pure validation & pricing calculation for General Admission zone selections.
 */
export function calculateGaSelectionSummary({
  zones = [],
  selections = [],
  gaLocks = [],
  excludeUserId = null,
  maxPerBooking = DEFAULT_MAX_GA_PER_BOOKING,
  now = new Date(),
}) {
  if (!Array.isArray(selections) || selections.length === 0) {
    return { valid: false, reason: 'Select at least 1 standing pass to proceed' };
  }

  const zoneMap = new Map((zones || []).map((z) => [z.zoneId, z]));
  const mergedCounts = new Map();

  for (const sel of selections) {
    const zoneId = String(sel?.zoneId || '').trim().toUpperCase();
    const qty = Math.floor(Number(sel?.quantity) || 0);
    if (!zoneId || qty <= 0) continue;
    mergedCounts.set(zoneId, (mergedCounts.get(zoneId) || 0) + qty);
  }

  if (mergedCounts.size === 0) {
    return { valid: false, reason: 'Select at least 1 pass quantity' };
  }

  let totalHeadcount = 0;
  let subtotal = 0;
  const items = [];

  for (const [zoneId, quantity] of mergedCounts.entries()) {
    const zone = zoneMap.get(zoneId);
    if (!zone) {
      return { valid: false, reason: `Standing zone "${zoneId}" does not exist for this show` };
    }

    const avail = computeZoneAvailability({ zone, gaLocks, excludeUserId, now });
    if (quantity > avail.remainingCapacity) {
      return {
        valid: false,
        reason: `Only ${avail.remainingCapacity} spot(s) left in ${zone.name}`,
      };
    }

    const unitPrice = Math.max(0, Number(zone.effectivePrice ?? zone.price) || 0);
    totalHeadcount += quantity;
    subtotal += unitPrice * quantity;
    items.push({
      zoneId: zone.zoneId,
      name: zone.name,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
    });
  }

  if (totalHeadcount > maxPerBooking) {
    return {
      valid: false,
      reason: `You can book at most ${maxPerBooking} passes per transaction`,
    };
  }

  return {
    valid: true,
    reason: '',
    items,
    totalHeadcount,
    subtotal,
  };
}
