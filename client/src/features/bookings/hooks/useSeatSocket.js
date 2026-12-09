import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../app/queryKeys.js';
import { getSocket } from '../../../app/socketClient.js';

/**
 * Subscribe to real-time seat lock/unlock/booked events for a showtime room.
 */
export function useSeatSocket(showId) {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!showId) return undefined;

    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }

    const handleConnect = () => {
      setIsConnected(true);
      socket.emit('show:join', { showId });
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    const updateSeatStatuses = (seatIds, updater) => {
      const targetSet = new Set(seatIds);
      queryClient.setQueryData(queryKeys.showSeats(showId), (prevShow) => {
        if (!prevShow?.seats) return prevShow;
        return {
          ...prevShow,
          seats: prevShow.seats.map((seat) =>
            targetSet.has(seat.seatId) ? updater(seat) : seat
          ),
        };
      });
    };

    const handleSeatLocked = ({ showId: evtShowId, seatIds, lockedBy, lockExpiresAt }) => {
      if (evtShowId !== showId) return;
      updateSeatStatuses(seatIds, (seat) => ({
        ...seat,
        status: 'locked',
        lockedBy,
        lockExpiresAt,
      }));
    };

    const handleSeatUnlocked = ({ showId: evtShowId, seatIds }) => {
      if (evtShowId !== showId) return;
      updateSeatStatuses(seatIds, (seat) => ({
        ...seat,
        status: 'available',
        lockedBy: null,
        lockExpiresAt: null,
      }));
    };

    const handleSeatBooked = ({ showId: evtShowId, seatIds }) => {
      if (evtShowId !== showId) return;
      updateSeatStatuses(seatIds, (seat) => ({
        ...seat,
        status: 'booked',
        lockedBy: null,
        lockExpiresAt: null,
      }));
    };

    const handleSeatBlocked = ({ showId: evtShowId, seatIds }) => {
      if (evtShowId !== showId) return;
      updateSeatStatuses(seatIds, (seat) => ({
        ...seat,
        status: 'blocked',
        lockedBy: null,
        lockExpiresAt: null,
      }));
    };

    if (socket.connected) {
      handleConnect();
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('seat:locked', handleSeatLocked);
    socket.on('seat:unlocked', handleSeatUnlocked);
    socket.on('seat:booked', handleSeatBooked);
    socket.on('seat:blocked', handleSeatBlocked);

    return () => {
      socket.emit('show:leave', { showId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('seat:locked', handleSeatLocked);
      socket.off('seat:unlocked', handleSeatUnlocked);
      socket.off('seat:booked', handleSeatBooked);
      socket.off('seat:blocked', handleSeatBlocked);
    };
  }, [showId, queryClient]);

  return { isConnected };
}
