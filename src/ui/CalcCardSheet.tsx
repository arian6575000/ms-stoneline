// Preview of the measurement card + "Share image" (PNG). Used from the calculator and from bill / quotation lines.
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { Fmt } from '../lib/format';
import { sharePng } from '../lib/shareCard';
import { space } from '../lib/theme';
import { calcView, CalcState } from '../lib/tileCalc';
import { Button, T } from './kit';
import { MeasureCard } from './MeasureCard';
import { Sheet } from './Sheet';

export interface CardMeta { title: string; subtitle?: string }

export function CalcCardSheet({ visible, onClose, state, meta }: { visible: boolean; onClose: () => void; state: CalcState | null; meta: CardMeta }) {
  const { c } = useTheme();
  const { settings, toast } = useApp();
  const ref = useRef<any>(null); // the card view captured by sharePng
  const [busy, setBusy] = useState(false);
  const view = useMemo(() => (state ? calcView(state) : null), [state]);
  const empty = !view || !view.zones.some((z) => z.rows.length);

  const share = async () => {
    setBusy(true);
    try { if (!(await sharePng(ref, meta.title))) toast('Sharing is not available on this device', 'error'); }
    catch { toast('Could not create the image', 'error'); } finally { setBusy(false); }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Share calculation" tall footer={<Button block icon="share-social" label="Share image" onPress={share} loading={busy} disabled={empty} />}>
      {empty ? <T v="body" color={c.textMuted}>Enter at least one area to create the image.</T> : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingBottom: space.md }}>
          <View ref={ref} collapsable={false} style={{ borderWidth: 1, borderColor: c.border }}>
            <MeasureCard biz={settings.businessName} phone={settings.phone} title={meta.title} subtitle={meta.subtitle} date={Fmt.date(Date.now())} view={view!} />
          </View>
        </ScrollView>
      )}
    </Sheet>
  );
}
