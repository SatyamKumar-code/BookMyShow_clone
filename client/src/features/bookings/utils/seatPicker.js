/**
 * Find the best contiguous block of `desiredCount` available seats
 * without crossing aisle gaps (`isAisleAfter`), preferring center rows and center columns.
 */
export function findBestContiguousSeats(seats = [], desiredCount = 2, currentUserId = null) {
  const count = Math.max(1, Math.min(6, Number(desiredCount) || 1));
  const now = Date.now();

  const isSeatOpen = (seat) => {
    if (seat.status === 'available') return true;
    if (seat.status === 'locked') {
      const expired = !seat.lockExpiresAt || new Date(seat.lockExpiresAt).getTime() <= now;
      const ownedBySelf = currentUserId && seat.lockedBy?.toString() === currentUserId;
      return expired || ownedBySelf;
    }
    return false;
  };

  // Group seats by row preserving auditorium order
  const rowOrder = [];
  const rowMap = new Map();
  let maxCol = 0;

  for (const seat of seats) {
    if (!rowMap.has(seat.row)) {
      rowMap.set(seat.row, []);
      rowOrder.push(seat.row);
    }
    rowMap.get(seat.row).push(seat);
    if (seat.number > maxCol) maxCol = seat.number;
  }

  const idealRowIdx = Math.floor(rowOrder.length * 0.55);
  const idealCenterCol = (maxCol + 1) / 2;
  let bestCandidate = null;

  rowOrder.forEach((rowLabel, rowIdx) => {
    const rowSeats = rowMap.get(rowLabel).sort((a, b) => a.number - b.number);
    const segments = [];
    let currentSegment = [];

    for (const seat of rowSeats) {
      if (isSeatOpen(seat)) {
        currentSegment.push(seat);
        if (seat.isAisleAfter) {
          if (currentSegment.length >= count) segments.push(currentSegment);
          currentSegment = [];
        }
      } else {
        if (currentSegment.length >= count) segments.push(currentSegment);
        currentSegment = [];
      }
    }
    if (currentSegment.length >= count) {
      segments.push(currentSegment);
    }

    for (const segment of segments) {
      for (let i = 0; i <= segment.length - count; i += 1) {
        const slice = segment.slice(i, i + count);
        const avgCol = slice.reduce((sum, s) => sum + s.number, 0) / count;
        const rowDistance = Math.abs(rowIdx - idealRowIdx);
        const colDistance = Math.abs(avgCol - idealCenterCol);
        const score = rowDistance * 3 + colDistance;

        if (!bestCandidate || score < bestCandidate.score) {
          bestCandidate = {
            score,
            seatIds: slice.map((s) => s.seatId),
          };
        }
      }
    }
  });

  if (bestCandidate) {
    return bestCandidate.seatIds;
  }

  // Fallback: return first `count` available seats even if split across rows/aisles
  return seats
    .filter(isSeatOpen)
    .slice(0, count)
    .map((s) => s.seatId);
}

/**
 * Compute an auditorium sightline / position quality tag for seat hover tooltips.
 */
export function getSeatViewQuality({ seat, rowIndex = 0, totalRows = 1, maxCol = 1 }) {
  if (!seat) return '';
  const centerCol = (maxCol + 1) / 2;
  const distFromCenter = Math.abs((Number(seat.number) || 1) - centerCol);
  const isNearHorizontalCenter = distFromCenter <= Math.max(1.5, maxCol * 0.2);

  if (rowIndex >= totalRows - 2 && totalRows >= 5) {
    return isNearHorizontalCenter ? 'Sweet Spot Acoustic · Center' : 'Front Screen View';
  }
  if (rowIndex <= 1 && totalRows >= 4) {
    return isNearHorizontalCenter ? 'Elevated Lounge View' : 'Panoramic Rear View';
  }
  if (isNearHorizontalCenter) {
    return 'Sweet Spot Acoustic · Center';
  }
  if (seat.isAisleAfter) {
    return 'Aisle Easy-Exit';
  }
  return 'Balanced View';
}
