import { completionLengthSec, creditedSeconds } from './watch-credit';

describe('creditedSeconds', () => {
  it.each([
    // [previous, position, elapsed, expected, case]
    [0, 15, 15, 15, 'normal 1× report'],
    [0, 30, 15, 30, '2× report'],
    [100, 95, 15, 0, 'rewind'],
    [100, 100, 15, 0, 'no movement'],
    [19, 24, 0, 0, '+5 s a moment after the previous report (seek pair)'],
    [19, 24, 0.01, 0, '+5 s 10 ms later'],
    [0, 35, 15, 35, 'exactly at the limit (15×2 + 5)'],
    [0, 30, 12, 29, 'late report at 2×: capped, not dropped'],
    [0, 60, 15, 35, 'up to twice the limit: capped'],
    [0, 71, 15, 0, 'more than twice the limit: a seek'],
    [0, 45, 600, 45, 'long pause: the per-report cap applies'],
    [0, 90, 600, 45, 'long pause, step up to twice the cap: capped'],
    [0, 91, 600, 0, 'long pause, step over twice the cap: a seek'],
    [0, 300, 600, 0, 'jump after a long pause'],
    [0, 10, -5, 0, 'server clock behind: nothing'],
  ])('%p → %p after %p s = %p (%s)', (prev, pos, elapsed, expected, _case) => {
    expect(creditedSeconds(prev as number, pos as number, elapsed as number)).toBe(expected);
  });
});

describe('completionLengthSec', () => {
  it.each([
    // [stored, reported, maxPosition, expected, case]
    [100, 100, 0, 100, 'stored and reported agree'],
    [734, 600, 0, 600, 'real video shorter than stored: reported wins'],
    [100, 10, 0, 50, 'client claims a far shorter video: floor at half of stored'],
    [100, 300, 0, 100, 'client claims longer: stored wins'],
    [100, undefined, 0, 100, 'no reported length'],
    [0, 60, 0, 60, 'no stored length: reported'],
    [0, 1, 90, 90, 'no stored length, tiny claim: furthest position'],
    [0, undefined, 0, 0, 'nothing known: no auto-completion'],
  ])('stored %p, reported %p, max %p = %p (%s)', (stored, reported, max, expected, _case) => {
    expect(completionLengthSec(stored as number, reported as number | undefined, max as number)).toBe(expected);
  });
});
