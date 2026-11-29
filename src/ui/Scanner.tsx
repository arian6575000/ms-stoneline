// Full-screen barcode scanner (expo-camera). Calls onCode once per scan, then closes.
import React, { useEffect, useRef } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, T } from './kit';
import { haptic } from '../lib/haptics';
import { space } from '../lib/theme';

export function Scanner({ visible, onClose, onCode, title = 'Scan barcode' }: { visible: boolean; onClose: () => void; onCode: (code: string) => void; title?: string }) {
  const [perm, ask] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const done = useRef(false);
  useEffect(() => { if (visible) { done.current = false; if (perm && !perm.granted && perm.canAskAgain) ask(); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {perm?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data }) => { if (done.current || !data) return; done.current = true; haptic.success(); onCode(String(data)); onClose(); }} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg }}>
            <T v="heading" color="#fff" align="center">Camera access is needed to scan barcodes</T>
            <Button label="Allow camera" onPress={() => ask()} />
          </View>
        )}
        <View style={{ position: 'absolute', top: insets.top + 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center' }}>
          <IconButton icon="close" tone="soft" label="Close scanner" onPress={onClose} />
          <T v="heading" color="#fff" style={{ marginLeft: 8, flex: 1 }}>{title}</T>
        </View>
        {perm?.granted ? <View pointerEvents="none" style={{ position: 'absolute', left: '12%', right: '12%', top: '34%', height: 160, borderRadius: 20, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' }} /> : null}
      </View>
    </Modal>
  );
}
