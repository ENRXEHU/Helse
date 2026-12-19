import { Platform } from 'react-native';

export type Picked = { base64: string; mediaType: string; uri: string };
export const imagesSupported = Platform.OS === 'web';

// Velg eller ta bilde (nett). Skalerer ned til maks 1280 px og JPEG for rask og billig analyse.
export function pickImage(): Promise<Picked | null> {
  if (Platform.OS !== 'web') return Promise.resolve(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = (globalThis as any).document;
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const url = URL.createObjectURL(file);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const img: any = new (globalThis as any).Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = doc.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl: string = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        resolve({ base64: dataUrl.split(',')[1], mediaType: 'image/jpeg', uri: dataUrl });
      };
      img.onerror = () => resolve(null);
      img.src = url;
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
