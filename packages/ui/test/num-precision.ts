import { Num } from '@yawelo-idle/core';

/**
 * Whether `parsed` is within the scientific form's precision of `n` (#129
 * AC4): |parsed - n| is at most half a unit in the third significant figure,
 * 0.005 x 10^e, with room for the last bit of a double. Shared by the unit
 * table (./format-num.test.ts) and the property over every Num
 * (../properties/format-num.test.ts).
 */
export function withinPrecision(parsed: Num, n: Num): boolean {
  const diff = Num.sub(parsed, n);
  const [dm, de] = Num.toTuple(diff);
  const [, e] = Num.toTuple(n);
  if (dm === 0) return true;
  if (de < e - 3) return true;
  return de === e - 3 && Math.abs(dm) <= 5 + 1e-9;
}
