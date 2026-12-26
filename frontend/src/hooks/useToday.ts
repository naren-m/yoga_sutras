import { useSyncExternalStore } from 'react';

const today = () => new Date().toDateString();

// Browsers slow timers in hidden tabs, so also look when the tab comes back.
export function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, 60000);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** The visitor's local date, as midnight. The component renders again when the date changes. */
export function useToday(): Date {
  return new Date(useSyncExternalStore(subscribe, today, today));
}
