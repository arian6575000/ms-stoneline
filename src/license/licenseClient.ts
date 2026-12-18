// License check for MS StoneLine (offline, Ed25519). Storage: Android Keystore via expo-secure-store.
import * as SecureStore from "expo-secure-store";
import { hasFeature, Payload, Reason, verifyLicense, VerifyResult } from "./licenseCore";
import { getDeviceId, getLegacyDeviceId } from "./deviceId";
import { demoStatus } from "./demo";
import { FEATURE_DEFAULTS } from "./permissions";
import { ACCEPT_LEGACY_DEVICE_ID, KEY_CONFIGURED, PROJECT_CODE, PUBLIC_KEY_HEX } from "./config";

export type CheckResult = (VerifyResult | { ok: false; reason: "config" }) & { demo?: boolean; endsAt?: number };

const K_LICENSE = "msl_license";
const K_LASTSEEN = "msl_lastseen";
const K_DEMO = "msl_demo_start";
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function check(license: string): Promise<CheckResult> {
  if (!KEY_CONFIGURED) return { ok: false, reason: "config" };
  const seen = await SecureStore.getItemAsync(K_LASTSEEN, opts);
  const lastSeen = seen ? parseInt(seen, 10) || undefined : undefined;
  const base = { publicKeyHex: PUBLIC_KEY_HEX, projectCode: PROJECT_CODE, lastSeen };
  let r = verifyLicense(license, { ...base, machineId: await getDeviceId() });
  if (!r.ok && r.reason === "machine" && ACCEPT_LEGACY_DEVICE_ID) r = verifyLicense(license, { ...base, machineId: await getLegacyDeviceId() });
  // The signing key is specific to this project, so a Hub key without project_code is valid; one with a different project_code is rejected inside verifyLicense.
  if (r.ok) await SecureStore.setItemAsync(K_LASTSEEN, String(Math.max(Date.now(), lastSeen ?? 0)), opts);
  return r;
}

/** User pasted a license: save it only if valid. */
export async function activateLicense(license: string): Promise<CheckResult> {
  const r = await check(license);
  if (r.ok) await SecureStore.setItemAsync(K_LICENSE, license.trim(), opts);
  return r;
}

/** When the 7-day demo was started on this phone (null = never). It can only be started once. */
export async function demoStartedAt(): Promise<number | null> {
  try { const v = await SecureStore.getItemAsync(K_DEMO, opts); const n = v ? parseInt(v, 10) : 0; return n > 0 ? n : null; } catch { return null; }
}

async function checkDemo(): Promise<CheckResult> {
  const start = await demoStartedAt();
  if (!start) return { ok: false, reason: "format" };
  const seen = await SecureStore.getItemAsync(K_LASTSEEN, opts);
  const lastSeen = seen ? parseInt(seen, 10) || undefined : undefined;
  const s = demoStatus(start, Date.now(), lastSeen);
  if (s.state === "clock") return { ok: false, reason: "clock", demo: true };
  if (s.state === "expired") return { ok: false, reason: "expired", demo: true };
  await SecureStore.setItemAsync(K_LASTSEEN, String(Math.max(Date.now(), lastSeen ?? 0)), opts);
  const features = Object.fromEntries(Object.keys(FEATURE_DEFAULTS).map((k) => [k, true]));
  const payload: Payload = {
    machine_id: "demo", client_name: "Demo", plan_name: "Demo (7 days)", max_users: 1, created_at: new Date(start).toISOString().slice(0, 10),
    expiry_date: new Date(s.endsAt).toISOString().slice(0, 10), is_lifetime: false, features,
  };
  return { ok: true, payload, daysLeft: s.daysLeft, demo: true, endsAt: s.endsAt };
}

/** Start the 7-day demo (once per phone). Already started → just reports where it stands. */
export async function startDemo(): Promise<CheckResult> {
  if (!(await demoStartedAt())) {
    const now = Date.now();
    await SecureStore.setItemAsync(K_DEMO, String(now), opts);
    const seen = await SecureStore.getItemAsync(K_LASTSEEN, opts);
    await SecureStore.setItemAsync(K_LASTSEEN, String(Math.max(now, seen ? parseInt(seen, 10) || 0 : 0)), opts);
  }
  return checkDemo();
}

/** Call on every app start and when the app returns to foreground. A real license always wins; without one the demo (if started) is checked. */
export async function checkSavedLicense(): Promise<CheckResult> {
  let saved: string | null = null;
  try { saved = await SecureStore.getItemAsync(K_LICENSE, opts); } catch { /* keystore unavailable */ }
  if (!saved) return checkDemo();
  return check(saved);
}

export const can = (p: Payload, feature: string) => hasFeature(p, feature);

export const REASON_KEYS: Record<Reason | "config", string> = {
  format: "licFormat", signature: "licSignature", project: "licProject", machine: "licMachine", expired: "licExpired", clock: "licClock", config: "licConfig",
};
