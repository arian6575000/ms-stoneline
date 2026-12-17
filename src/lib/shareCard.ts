// Turn a rendered view into a PNG file and open the share sheet (WhatsApp, Gmail, Files…). Share only: nothing is saved to the gallery.
import type { RefObject } from 'react';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

/** `ref` must point at a mounted, non-collapsable view. Returns false when sharing is not available on this device. */
export async function sharePng(ref: RefObject<unknown>, dialogTitle: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const uri = await captureRef(ref as RefObject<any>, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
  return true;
}
