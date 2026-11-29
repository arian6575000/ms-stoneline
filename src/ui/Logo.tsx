import React from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** MS StoneLine mark: a 2×2 tile grid with a marble vein running through it, on the brand gradient (matches the launcher icon). */
export function Logo({ size = 72, plain = false }: { size?: number; plain?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="MS StoneLine logo" accessible>
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#0B4F49" /><Stop offset="1" stopColor="#14786F" /></LinearGradient>
      </Defs>
      {plain ? null : <Rect width="100" height="100" rx="28" fill="url(#lg)" />}
      <Rect x="24" y="24" width="23" height="23" rx="5" fill="#FFFFFF" />
      <Rect x="53" y="24" width="23" height="23" rx="5" fill="#FFFFFF" opacity="0.72" />
      <Rect x="24" y="53" width="23" height="23" rx="5" fill="#FFFFFF" opacity="0.72" />
      <Rect x="53" y="53" width="23" height="23" rx="5" fill="#FFFFFF" />
      <Path d="M20 62 C 36 58, 40 44, 52 46 S 70 36, 82 30" stroke="#F2B45A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
    </Svg>
  );
}
