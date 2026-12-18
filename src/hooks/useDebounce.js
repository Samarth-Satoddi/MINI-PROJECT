import { useEffect, useState } from "react";

/**
 * Delays updating the returned value until `delay` ms pass without changes.
 */
export function useDebounce(value, delay = 280) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
