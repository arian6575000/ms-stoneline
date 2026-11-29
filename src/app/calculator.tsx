import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../ctx/ThemeContext';
import { Button, EmptyState, Header } from '../ui/kit';
import { CalculatorSheet } from '../ui/CalculatorSheet';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

export default function Calculator() {
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const [open, setOpen] = useState(true);
  if (!can('tools.calculator')) return <LockedScreen title="Calculator" feature="The tile calculator" />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Calculator" subtitle="Area, wastage, tiles and boxes" back />
      <EmptyState icon="calculator" title="Tile & marble calculator" message="Add the rooms you measured, deduct doors and cut-outs, add wastage — get the exact order quantity." action="Open calculator" onAction={() => setOpen(true)} />
      <View style={{ paddingHorizontal: 24 }}><Button variant="ghost" label="Back" onPress={() => router.back()} block /></View>
      <CalculatorSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}
