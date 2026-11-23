/**
 * Pure JavaScript RFC4122 v4 UUID generator.
 * Eliminates dependence on Node crypto or react-native-get-random-values polyfills,
 * guaranteeing 100% crash-free execution inside Expo Go on all devices.
 */
export function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
