/**
 * Resolve the active dynamic pricing rule for a Show based on occupancy,
 * hours remaining before showtime, and weekend schedule (when opt-in enabled).
 */
export function resolveShowPricingContext(show, now = new Date()) {
  const cfg = show?.pricingConfig;
  const seats = show?.seats || [];
  const totalSeats = seats.length;
  const bookedCount = seats.filter((s) => s.status === 'booked').length;
  const occupancyPercent = totalSeats > 0 ? Math.round((bookedCount / totalSeats) * 100) : 0;

  if (!cfg?.enabled) {
    return {
      enabled: false,
      occupancyPercent,
      appliedRule: 'standard',
      adjustmentPercent: 0,
      badgeLabel: null,
    };
  }

  const surgeThreshold = Number(cfg.surgeThresholdPercent ?? 70);
  const surgePercent = Math.max(0, Number(cfg.surgeMultiplierPercent ?? 15));
  const earlyHours = Math.max(1, Number(cfg.earlyBirdHoursBefore ?? 48));
  const earlyDiscount = Math.max(0, Number(cfg.earlyBirdDiscountPercent ?? 15));
  const weekendSurge = Math.max(0, Number(cfg.weekendSurgePercent ?? 10));

  const showStart = show.startTime ? new Date(show.startTime) : null;
  const hoursRemaining = showStart
    ? (showStart.getTime() - new Date(now).getTime()) / (60 * 60 * 1000)
    : 0;

  if (occupancyPercent >= surgeThreshold && surgePercent > 0) {
    return {
      enabled: true,
      occupancyPercent,
      appliedRule: 'high_demand_surge',
      adjustmentPercent: surgePercent,
      badgeLabel: `Filling Fast (${occupancyPercent}% full) · +${surgePercent}% Surge`,
    };
  }

  if (hoursRemaining >= earlyHours && earlyDiscount > 0) {
    return {
      enabled: true,
      occupancyPercent,
      appliedRule: 'early_bird',
      adjustmentPercent: -earlyDiscount,
      badgeLabel: `Early Bird Deal · ${earlyDiscount}% Off`,
    };
  }

  if (showStart && [0, 5, 6].includes(showStart.getDay()) && weekendSurge > 0) {
    return {
      enabled: true,
      occupancyPercent,
      appliedRule: 'weekend_surge',
      adjustmentPercent: weekendSurge,
      badgeLabel: `Weekend Prime · +${weekendSurge}%`,
    };
  }

  return {
    enabled: true,
    occupancyPercent,
    appliedRule: 'standard',
    adjustmentPercent: 0,
    badgeLabel: 'Standard Dynamic Rate',
  };
}

/**
 * Pure dynamic seat price calculator.
 */
export function computeDynamicSeatPrice({
  basePrice,
  show = null,
  context = null,
  now = new Date(),
}) {
  const numericBase = Math.max(0, Number(basePrice) || 0);
  const pricingCtx = context || resolveShowPricingContext(show, now);

  if (!pricingCtx.enabled || pricingCtx.adjustmentPercent === 0) {
    return {
      basePrice: numericBase,
      effectivePrice: numericBase,
      appliedRule: pricingCtx.appliedRule,
      adjustmentPercent: 0,
      badgeLabel: pricingCtx.badgeLabel,
    };
  }

  const effectivePrice = Math.max(
    50,
    Math.round(numericBase * (1 + pricingCtx.adjustmentPercent / 100))
  );

  return {
    basePrice: numericBase,
    effectivePrice,
    appliedRule: pricingCtx.appliedRule,
    adjustmentPercent: pricingCtx.adjustmentPercent,
    badgeLabel: pricingCtx.badgeLabel,
  };
}
