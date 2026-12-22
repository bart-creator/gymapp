import { useEffect, useState } from 'react';

/** Wall clock that re-renders every `intervalMs`; timers derive remaining time from it. */
export function useNow(intervalMs = 250) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
