import { describe, expect, it } from 'vitest';
import {
  BREAK_AFTER_MS,
  breakDue,
  dismissed,
  hidden,
  shown,
  startClock,
} from '../src/break-clock';

/**
 * The break reminder's clock (#1415, Komdigi AD01): play time counts only
 * while the game is in front, and the reminder is due after an hour of it.
 */

const MINUTE = 60 * 1000;

describe('the break clock (#1415)', () => {
  it('waits an hour: the hourly break Nintendo advises', () => {
    expect(BREAK_AFTER_MS).toBe(60 * MINUTE);
  });

  it('is due after an hour in front, and not a moment before', () => {
    const clock = startClock(0, true);
    expect([
      breakDue(clock, BREAK_AFTER_MS - 1),
      breakDue(clock, BREAK_AFTER_MS),
    ]).toEqual([false, true]);
  });

  it('does not count time while the game is hidden', () => {
    // one scenario: 40 minutes in front, 3 hours hidden, 19 minutes in front
    let clock = startClock(0, true);
    clock = hidden(clock, 40 * MINUTE);
    clock = shown(clock, 220 * MINUTE);
    expect([
      breakDue(clock, 239 * MINUTE),
      breakDue(clock, 240 * MINUTE),
    ]).toEqual([false, true]);
  });

  it('counts nothing for a game that starts hidden until it is shown', () => {
    let clock = startClock(0, false);
    expect(breakDue(clock, 5 * BREAK_AFTER_MS)).toBe(false);
    clock = shown(clock, 5 * BREAK_AFTER_MS);
    expect(breakDue(clock, 6 * BREAK_AFTER_MS)).toBe(true);
  });

  it('starts the hour again when the reminder is dismissed', () => {
    const clock = dismissed(startClock(0, true), BREAK_AFTER_MS);
    expect([
      breakDue(clock, 2 * BREAK_AFTER_MS - 1),
      breakDue(clock, 2 * BREAK_AFTER_MS),
    ]).toEqual([false, true]);
  });

  it('starts the hour again from the next showing when dismissed while hidden', () => {
    let clock = hidden(startClock(0, true), BREAK_AFTER_MS);
    clock = dismissed(clock, BREAK_AFTER_MS + MINUTE);
    clock = shown(clock, 3 * BREAK_AFTER_MS);
    expect([
      breakDue(clock, 4 * BREAK_AFTER_MS - 1),
      breakDue(clock, 4 * BREAK_AFTER_MS),
    ]).toEqual([false, true]);
  });

  it('changes nothing when told twice that it is shown or hidden', () => {
    let clock = startClock(0, true);
    clock = shown(clock, 30 * MINUTE);
    clock = hidden(clock, 40 * MINUTE);
    clock = hidden(clock, 50 * MINUTE);
    clock = shown(clock, 100 * MINUTE);
    expect([
      breakDue(clock, 119 * MINUTE),
      breakDue(clock, 120 * MINUTE),
    ]).toEqual([false, true]);
  });
});
