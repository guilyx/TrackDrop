import { useState } from 'react';

/** Current time in unix seconds, captured once when the component mounts. */
export function useNow(): number {
  const [now] = useState(() => Math.floor(Date.now() / 1000));
  return now;
}
