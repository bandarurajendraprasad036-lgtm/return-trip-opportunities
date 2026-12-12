import { useEffect, useState } from 'react';

/** The value once it has stopped changing for `delay` ms, so typing does not trigger a lookup per key. */
export function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
