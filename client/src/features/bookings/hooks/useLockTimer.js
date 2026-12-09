import { useEffect, useState } from 'react';

/**
 * 1-second precision countdown timer for 5-minute seat lock holds.
 */
export function useLockTimer(expiresAtIso, onExpire) {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!expiresAtIso) return 0;
    return Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!expiresAtIso) {
      setSecondsLeft(0);
      return undefined;
    }

    const computeRemaining = () =>
      Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - Date.now()) / 1000));

    setSecondsLeft(computeRemaining());

    const timer = setInterval(() => {
      const next = computeRemaining();
      setSecondsLeft(next);
      if (next <= 0) {
        clearInterval(timer);
        if (onExpire) onExpire();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAtIso, onExpire]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return {
    secondsLeft,
    formattedTime: `${mins}:${secs}`,
    isExpired: Boolean(expiresAtIso) && secondsLeft <= 0,
  };
}
