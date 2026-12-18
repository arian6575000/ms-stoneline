// Wrap the app: children render only with a valid license. useLicense() gives plan / features / days left.
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { Button, Card, Credit, Field, Pressy, Screen, T } from '../ui/kit';
import { Logo } from '../ui/Logo';
import { elevation, radius, space } from '../lib/theme';
import { getDeviceId } from './deviceId';
import { activateLicense, CheckResult, checkSavedLicense, demoStartedAt, startDemo } from './licenseClient';
import { demoLabel } from './demo';
import type { Payload } from './licenseCore';
import { FeatureKey, featureOn } from './permissions';

export interface LicenseInfo { payload: Payload; daysLeft: number | null; demo?: boolean; endsAt?: number }
const Ctx = createContext<LicenseInfo | null>(null);
export const useLicense = () => useContext(Ctx);
export const useCan = () => { const i = useContext(Ctx); return (k: FeatureKey) => featureOn(i?.payload.features, k); };

const MESSAGES: Record<string, string> = {
  format: '', signature: 'This license key is not valid. Check that you copied the whole key.', project: 'This license belongs to a different app.',
  machine: 'This license was issued for a different device. Send us the Device ID shown above.', expired: 'This license has expired. Contact us to renew.',
  demoEnded: 'Your 7-day demo has ended. Send your Device ID to RetailX Solution, then paste the license key you receive.',
  clock: 'The phone clock looks wrong. Set the correct date and time, then try again.',
  config: 'License verification is not configured in this build. Contact RetailX Solution.',
};

export default function LicenseGate({ children }: { children: ReactNode }) {
  const { toast } = useApp();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<'loading' | 'ok' | 'locked'>('loading');
  const [info, setInfo] = useState<LicenseInfo | null>(null);
  const [error, setError] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoUsed, setDemoUsed] = useState(true); // true until we know, so the demo button never flashes

  const apply = useCallback((r: CheckResult) => {
    if (r.ok) { setInfo({ payload: r.payload, daysLeft: r.daysLeft, demo: r.demo, endsAt: r.endsAt }); setState('ok'); setError(''); }
    else { setState('locked'); setInfo(null); setError(MESSAGES[r.demo && r.reason === 'expired' ? 'demoEnded' : r.reason] ?? ''); }
    demoStartedAt().then((t) => setDemoUsed(!!t));
  }, []);
  const recheck = useCallback(async () => apply(await checkSavedLicense()), [apply]);

  useEffect(() => { getDeviceId().then(setDeviceId).catch(() => {}); recheck(); }, [recheck]);
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s === 'active') recheck(); }); return () => sub.remove(); }, [recheck]);

  const activate = async () => {
    setBusy(true);
    try { const r = await activateLicense(input); apply(r); if (r.ok) toast('License activated', 'success'); else if (r.reason === 'format') setError('That does not look like a license key.'); }
    finally { setBusy(false); }
  };
  const demo = async () => { setBusy(true); try { const r = await startDemo(); apply(r); if (r.ok) toast('7-day demo started', 'success'); } finally { setBusy(false); } };
  const paste = async () => { try { setInput((await Clipboard.getStringAsync()).trim()); } catch { /* ignore */ } };
  const copyId = async () => { try { await Clipboard.setStringAsync(deviceId); toast('Device ID copied', 'success'); } catch { /* ignore */ } };

  if (state === 'loading') return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.primary} /></View>;
  if (state === 'ok') return <Ctx.Provider value={info}>{children}{info?.demo && info.endsAt ? <DemoBadge endsAt={info.endsAt} /> : null}</Ctx.Provider>;

  return (
    <Screen contentStyle={{ paddingTop: 0 }} pad={false}>
      <LinearGradient colors={[c.gradientA, c.gradientB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: insets.top + space.xxl, paddingBottom: 72, paddingHorizontal: space.xl, borderBottomLeftRadius: radius.xl + 8, borderBottomRightRadius: radius.xl + 8 }}>
        <Logo size={56} />
        <T v="display" color="#FFFFFF" style={{ marginTop: space.lg }}>Activate{'\n'}MS StoneLine</T>
        <T v="body" color="rgba(255,255,255,0.85)" style={{ marginTop: space.sm }}>Send your Device ID to RetailX Solution, then paste the license key you receive.</T>
      </LinearGradient>
      <View style={{ paddingHorizontal: space.lg, marginTop: -44 }}>
        <Card raised style={elevation.mid}>
          <T v="overline" color={c.textMuted}>Your Device ID</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm }}>
            <T v="heading" selectable style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{deviceId || '…'}</T>
            <Pressy onPress={copyId} accessibilityLabel="Copy device ID" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="copy-outline" size={20} color={c.onPrimarySoft} /></Pressy>
          </View>
        </Card>
        <View style={{ marginTop: space.xl }}>
          <Field label="License key" value={input} onChangeText={(v) => { setInput(v); setError(''); }} placeholder="Paste your license key" multiline autoCapitalize="none" autoCorrect={false} icon="key-outline" error={error || undefined}
            right={<Pressy onPress={paste} accessibilityLabel="Paste from clipboard" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}><T v="label" color={c.primary}>Paste</T></Pressy>} />
          <Button block icon="shield-checkmark" label="Activate license" onPress={activate} loading={busy} disabled={!input.trim()} />
          {!demoUsed ? <Button block variant="soft" icon="time-outline" label="Try free for 7 days" onPress={demo} disabled={busy} style={{ marginTop: space.md }} /> : null}
        </View>
        <Credit style={{ marginTop: space.xxl }} />
      </View>
    </Screen>
  );
}

/** Small floating pill over the top of the screen while the demo runs. It never takes touches, so nothing underneath is blocked. */
function DemoBadge({ endsAt }: { endsAt: number }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(id); }, []);
  const left = endsAt - Date.now();
  const soon = left < 86400000 * 2;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, alignItems: 'center', zIndex: 50 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: soon ? c.warning : c.primary, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, opacity: 0.92 }}>
        <Ionicons name="time-outline" size={12} color={soon ? c.bg : c.onPrimary} />
        <T v="caption" color={soon ? c.bg : c.onPrimary} style={{ fontSize: 11, lineHeight: 14 }}>Demo · {demoLabel(left)}</T>
      </View>
    </View>
  );
}
