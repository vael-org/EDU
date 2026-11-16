/**
 * Watched-time rules for video lessons. The web player reports its position every 15 s of real time
 * (and right before and after a seek) and plays at up to 2×.
 */

export const WATCHED_RATIO_FOR_COMPLETION = 0.9;
const MAX_PLAYBACK_RATE = 2;
const CREDIT_SLACK_SEC = 5;
const MAX_CREDIT_PER_REPORT_SEC = 45;

/**
 * Seconds of video a progress report proves were played: the forward step, as far as it fits the real
 * time elapsed since the previous report. The slack grows with elapsed time, so two reports a moment
 * apart (the pair around a seek) earn nothing. A step a little over the limit (a late report) is capped;
 * a step more than twice the limit is a seek and earns nothing.
 */
export function creditedSeconds(previousSec: number, positionSec: number, elapsedSec: number): number {
  const elapsed = Math.max(elapsedSec, 0);
  const step = positionSec - previousSec;
  const possible = Math.min(elapsed * MAX_PLAYBACK_RATE + Math.min(CREDIT_SLACK_SEC, elapsed), MAX_CREDIT_PER_REPORT_SEC);
  if (step <= 0 || possible <= 0) return 0;
  if (step <= possible) return step;
  return step <= possible * 2 ? Math.floor(possible) : 0;
}

/**
 * The length that 90 % is measured against. The lesson's stored duration is typed in by the instructor
 * and can be longer than the real video, so the player's figure may lower it, but never below half of it.
 * Without a stored duration the player's figure is used, never below the furthest position reached.
 */
export function completionLengthSec(storedSec: number, reportedSec: number | undefined, maxPositionSec: number): number {
  const reported = reportedSec && reportedSec > 0 ? reportedSec : 0;
  if (storedSec > 0) return reported > 0 ? Math.max(Math.min(storedSec, reported), storedSec / 2) : storedSec;
  return Math.max(reported, maxPositionSec);
}
