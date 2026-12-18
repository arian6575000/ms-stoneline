// 7-day demo: pure rules (no Expo imports, unit-tested). The start time is stored by licenseClient in the Android Keystore.
export const DEMO_DAYS = 7;
const DAY = 86400000;
const SLACK = 3600000; // a clock set back by more than an hour counts as tampering

export type DemoStatus = { state: 'active'; msLeft: number; daysLeft: number; endsAt: number } | { state: 'expired' } | { state: 'clock' };

/** `lastSeen` = latest time the app has ever seen on the phone clock (moving the clock back cannot extend the demo). */
export function demoStatus(start: number, now: number, lastSeen?: number): DemoStatus {
  if (now < start - SLACK || (lastSeen && now < lastSeen - SLACK)) return { state: 'clock' };
  const endsAt = start + DEMO_DAYS * DAY;
  if (now >= endsAt) return { state: 'expired' };
  const msLeft = endsAt - now;
  return { state: 'active', msLeft, daysLeft: Math.ceil(msLeft / DAY), endsAt };
}

/** Short text for the floating badge: "6 days left", "Last day", "5 h left". */
export function demoLabel(msLeft: number): string {
  if (msLeft <= 3600000 * 20) { const h = Math.max(1, Math.ceil(msLeft / 3600000)); return h >= 20 ? 'Last day' : `${h} h left`; }
  const d = Math.ceil(msLeft / DAY);
  return d <= 1 ? 'Last day' : `${d} days left`;
}
