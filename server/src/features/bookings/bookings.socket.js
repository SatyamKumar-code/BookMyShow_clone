export function getShowRoomName(showId) {
  return `show:${showId}`;
}

/**
 * Register Socket.io room join/leave listeners for live seat maps.
 */
export function registerBookingSocketHandlers(io) {
  io.on('connection', (socket) => {
    socket.on('show:join', ({ showId } = {}) => {
      if (!showId) return;
      const room = getShowRoomName(showId);
      socket.join(room);
    });

    socket.on('show:leave', ({ showId } = {}) => {
      if (!showId) return;
      const room = getShowRoomName(showId);
      socket.leave(room);
    });
  });
}

export function emitSeatLocked(io, showId, { seatIds, lockedBy, lockExpiresAt }) {
  if (!io) return;
  io.to(getShowRoomName(showId)).emit('seat:locked', {
    showId,
    seatIds,
    lockedBy,
    lockExpiresAt,
  });
}

export function emitSeatUnlocked(io, showId, { seatIds }) {
  if (!io) return;
  io.to(getShowRoomName(showId)).emit('seat:unlocked', {
    showId,
    seatIds,
  });
}

export function emitSeatBooked(io, showId, { seatIds }) {
  if (!io) return;
  io.to(getShowRoomName(showId)).emit('seat:booked', {
    showId,
    seatIds,
  });
}

export function emitSeatBlocked(io, showId, { seatIds }) {
  if (!io) return;
  io.to(getShowRoomName(showId)).emit('seat:blocked', {
    showId,
    seatIds,
  });
}
