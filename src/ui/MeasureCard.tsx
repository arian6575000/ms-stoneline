// Shareable "measurement card": the calculation drawn as one clean picture (PNG), every zone with every area.
// Always the light palette so the image looks the same on every phone, whatever theme the app is in. Ends with the company credit.
import React from 'react';
import { Text, View } from 'react-native';
import { CREDIT } from '../lib/brand';
import { Fmt } from '../lib/format';
import { fontFamily, light } from '../lib/theme';
import { CalcView } from '../lib/tileCalc';

export const CARD_WIDTH = 360;
const c = light;
const DARK = '#0B4A44';
const t = (size: number, color: string, weight: 'regular' | 'semibold' | 'bold' = 'regular') => ({ fontFamily: fontFamily[weight], fontSize: size, color });

function Pill({ text }: { text: string }) {
  return <View style={{ backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={t(11, '#FFFFFF', 'semibold')}>{text}</Text></View>;
}

export function MeasureCard({ biz, phone, title, subtitle, date, view }: { biz: string; phone?: string; title: string; subtitle?: string; date: string; view: CalcView }) {
  const zones = view.zones.filter((z) => z.rows.length);
  const areas = zones.reduce((a, z) => a + z.rows.filter((r) => !r.cut).length, 0);
  const net = Math.round(zones.reduce((a, z) => a + z.net, 0) * 100) / 100;
  return (
    <View collapsable={false} style={{ width: CARD_WIDTH, backgroundColor: '#FFFFFF', paddingBottom: 12 }}>
      <View style={{ backgroundColor: DARK, padding: 16 }}>
        <Text style={t(11, '#DBF0EC', 'semibold')}>{[biz, phone].filter(Boolean).join('  ·  ').toUpperCase()}</Text>
        <Text style={[t(22, '#FFFFFF', 'bold'), { marginTop: 4 }]}>Measurement sheet</Text>
        <Text style={[t(13, '#DBF0EC'), { marginTop: 2 }]} numberOfLines={2}>{[title, subtitle].filter(Boolean).join(' · ')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          <Pill text={date} />
          {zones.length > 1 ? <Pill text={`${zones.length} zones`} /> : null}
          <Pill text={`${areas} ${areas === 1 ? 'area' : 'areas'}`} />
        </View>
      </View>

      {zones.map((z, zi) => (
        <View key={zi} style={{ marginHorizontal: 12, marginTop: 12, borderWidth: 1, borderColor: c.border, borderRadius: 12, overflow: 'hidden' }}>
          <View style={{ backgroundColor: c.primarySoft, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[t(14, DARK, 'bold'), { flex: 1 }]} numberOfLines={1}>{view.zones.length > 1 ? z.name : 'Areas'}</Text>
            {z.tile ? <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, borderWidth: 1, borderColor: c.borderStrong, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={t(10.5, DARK, 'semibold')}>Tile {z.tile}</Text></View> : null}
          </View>
          {z.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderTopWidth: 1, borderTopColor: c.border }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={t(12.5, r.cut ? c.danger : c.text, 'semibold')}>{r.label}</Text>
                <Text style={t(10.5, r.cut ? c.danger : c.textMuted)}>{r.dims}</Text>
              </View>
              <Text style={t(12.5, r.cut ? c.danger : c.text, 'bold')}>{r.cut ? '− ' : ''}{Fmt.qty(r.area)}</Text>
            </View>
          ))}
          <View style={{ backgroundColor: '#F6F7F5', borderTopWidth: 1, borderTopColor: c.borderStrong, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Line k="Net area" v={`${Fmt.qty(z.net)} ${view.unit}`} />
            <Line k={`Wastage ${Fmt.qty(z.wastePct)}%`} v={`+ ${Fmt.qty(z.wastage)} ${view.unit}`} />
            {z.pieces || z.boxes ? <Line k="Tiles / boxes" v={[z.pieces ? `${z.pieces} tiles` : '', z.boxes ? `${z.boxes} boxes` : ''].filter(Boolean).join(' · ')} /> : null}
            <View style={{ marginTop: 6, backgroundColor: c.primary, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={t(13, '#FFFFFF', 'bold')}>Order {Fmt.qty(z.total)} {view.unit}</Text>
              {z.amount > 0 ? <Text style={t(13, '#FFFFFF', 'bold')}>{Fmt.money(z.amount)}</Text> : null}
            </View>
          </View>
        </View>
      ))}

      <View style={{ margin: 12, marginBottom: 0, backgroundColor: DARK, borderRadius: 12, padding: 14 }}>
        {zones.length > 1 ? <Tot k="Net area, all zones" v={`${Fmt.qty(net)} ${view.unit}`} /> : null}
        {view.pieces ? <Tot k="Tiles" v={`${view.pieces}`} /> : null}
        {view.boxes ? <Tot k="Boxes" v={`${view.boxes}`} /> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: zones.length > 1 || view.pieces || view.boxes ? 1 : 0, borderTopColor: 'rgba(255,255,255,0.3)', marginTop: 6, paddingTop: 8 }}>
          <Text style={t(14, '#FFFFFF', 'bold')}>Order {Fmt.qty(view.total)} {view.unit}</Text>
          {view.amount > 0 ? <Text style={t(20, '#FFFFFF', 'bold')}>{Fmt.money(view.amount)}</Text> : null}
        </View>
      </View>

      <Text style={[t(10, c.textMuted), { textAlign: 'center', marginTop: 10 }]}>{CREDIT}</Text>
    </View>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
      <Text style={t(12, c.textMuted)}>{k}</Text>
      <Text style={t(12, c.text, 'semibold')}>{v}</Text>
    </View>
  );
}
function Tot({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
      <Text style={t(12.5, '#DBF0EC')}>{k}</Text>
      <Text style={t(12.5, '#FFFFFF', 'semibold')}>{v}</Text>
    </View>
  );
}
