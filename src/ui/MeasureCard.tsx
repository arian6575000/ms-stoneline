// Shareable "measurement card": the calculation drawn as one clean picture (PNG). Always the light palette so the image
// looks the same on every phone, whatever theme the app is in. Ends with the company credit like every PDF / export.
import React from 'react';
import { Text, View } from 'react-native';
import { CREDIT } from '../lib/brand';
import { Fmt } from '../lib/format';
import { fontFamily, light } from '../lib/theme';
import { CalcView } from '../lib/tileCalc';

export const CARD_WIDTH = 360;
const c = light;
const t = (size: number, color: string, weight: 'regular' | 'semibold' | 'bold' = 'regular') => ({ fontFamily: fontFamily[weight], fontSize: size, color });

export function MeasureCard({ biz, phone, title, subtitle, date, view }: { biz: string; phone?: string; title: string; subtitle?: string; date: string; view: CalcView }) {
  const zones = view.zones.filter((z) => z.rows.length);
  return (
    <View collapsable={false} style={{ width: CARD_WIDTH, backgroundColor: '#FFFFFF', padding: 18 }}>
      <View style={{ borderBottomWidth: 3, borderBottomColor: c.primary, paddingBottom: 10 }}>
        <Text style={t(18, c.text, 'bold')}>{biz}</Text>
        {phone ? <Text style={t(11, c.textFaint)}>{phone}</Text> : null}
      </View>
      <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={t(10, c.textFaint, 'semibold')}>MEASUREMENT SHEET</Text>
          <Text style={t(15, c.text, 'bold')}>{title}</Text>
          {subtitle ? <Text style={t(11, c.textMuted)}>{subtitle}</Text> : null}
        </View>
        <Text style={t(11, c.textMuted)}>{date}</Text>
      </View>

      {zones.map((z, zi) => (
        <View key={zi} style={{ marginTop: 14 }}>
          {view.zones.length > 1 || z.tile ? <Text style={t(10, c.textFaint, 'semibold')}>{[view.zones.length > 1 ? z.name.toUpperCase() : '', z.tile ? `TILE ${z.tile.toUpperCase()}` : ''].filter(Boolean).join('  ·  ')}</Text> : null}
          <View style={{ marginTop: 4, borderTopWidth: 1, borderTopColor: c.border }}>
            {z.rows.map((r, i) => (
              <View key={i} style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={t(12, r.cut ? c.danger : c.text, 'semibold')}>{r.label}</Text>
                  <Text style={t(10.5, c.textFaint)}>{r.dims}</Text>
                </View>
                <Text style={t(12, r.cut ? c.danger : c.text, 'semibold')}>{r.cut ? '− ' : ''}{Fmt.qty(r.area)} {view.unit}</Text>
              </View>
            ))}
          </View>
          <Line k="Net area" v={`${Fmt.qty(z.net)} ${view.unit}`} />
          <Line k={`Wastage (${Fmt.qty(z.wastePct)}%)`} v={`+ ${Fmt.qty(z.wastage)} ${view.unit}`} />
          <Line k="Order quantity" v={`${Fmt.qty(z.total)} ${view.unit}`} strong />
          {z.pieces ? <Line k="Tiles needed" v={`${z.pieces} pcs`} /> : null}
          {z.boxes ? <Line k="Boxes needed" v={`${z.boxes} boxes`} /> : null}
        </View>
      ))}

      {zones.length > 1 ? (
        <View style={{ marginTop: 14, backgroundColor: c.primarySoft, borderRadius: 10, padding: 10 }}>
          <Line k="Total order" v={`${Fmt.qty(view.total)} ${view.unit}`} strong />
          {view.pieces ? <Line k="Tiles" v={`${view.pieces} pcs`} /> : null}
          {view.boxes ? <Line k="Boxes" v={`${view.boxes}`} /> : null}
        </View>
      ) : null}

      <Text style={[t(9.5, c.textFaint), { textAlign: 'center', marginTop: 16, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }]}>{CREDIT}</Text>
    </View>
  );
}

function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 5 }}>
      <Text style={t(strong ? 13 : 12, strong ? c.text : c.textMuted, strong ? 'bold' : 'regular')}>{k}</Text>
      <Text style={t(strong ? 14 : 12, c.text, strong ? 'bold' : 'semibold')}>{v}</Text>
    </View>
  );
}
