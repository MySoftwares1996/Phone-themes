import {useEffect, useMemo, useState} from 'react';
import {Native, quiet} from './native';
import {isPromoNumber, numberKey} from './logic/spam';

/**
 * Which of these numbers are flagged as spam: the 140-series rule answers at once, the community list
 * (checked on the phone) fills in a moment later. Returns a test for one number.
 */
export function useSpamFlags(numbers: string[]): (number: string) => boolean {
  const joined = numbers.join('|');
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  useEffect(() => {
    const list = joined ? joined.split('|') : [];
    if (!list.length) return;
    let alive = true;
    Native.spamNumbers(list)
      .then(r => alive && setFlagged(new Set(r.map(numberKey))))
      .catch(quiet);
    return () => {
      alive = false;
    };
  }, [joined]);
  return useMemo(() => (n: string) => isPromoNumber(n) || flagged.has(numberKey(n)), [flagged]);
}
