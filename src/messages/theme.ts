import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { usePhoneDark } from '../pixel/scheme';
import { Native } from './native';

export type Colors = typeof LIGHT;
const LIGHT = {
  dark: false,
  page: '#FFFFFF', clear: 'rgba(255,255,255,0)', veil: 'rgba(255,255,255,0.93)',
  ink: '#0B0B0F', dim: '#7C7C82', line: 'rgba(60,60,67,0.16)', bubble: '#E9E9EB',
  glass: 'rgba(255,255,255,0.94)', rim: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.9), 0px 4px 18px rgba(0,0,0,0.13)',
  pop: '#FFFFFF', blue: '#0A7CFF', tint: 'rgba(10,124,255,0.13)', red: '#FF3B30', green: '#1E9440', mark: 'rgba(255,204,0,0.45)',
};
const DARK: Colors = {
  dark: true,
  page: '#000000', clear: 'rgba(0,0,0,0)', veil: 'rgba(0,0,0,0.9)',
  ink: '#FFFFFF', dim: '#98989F', line: 'rgba(120,120,128,0.36)', bubble: '#26262A',
  glass: 'rgba(44,44,48,0.95)', rim: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.2), 0px 4px 18px rgba(0,0,0,0.5)',
  pop: '#3A3A40', blue: '#3D9BFF', tint: 'rgba(61,155,255,0.2)', red: '#FF453A', green: '#30D158', mark: 'rgba(255,204,0,0.42)',
};
/** My own bubbles. */
export const GREEN = ['#33C957', '#22A446'] as const;
export const SEND = '#2DB84F';

export function useColors(): Colors {
  const scheme = useColorScheme();
  return (usePhoneDark() ?? scheme === 'dark') ? DARK : LIGHT;
}

/** The next opening begins in the same colours: Android draws its window before this app is there. */
export function useKeptLook(dark: boolean) {
  useEffect(() => {
    if (Native.saved<string | null>('look', null) !== (dark ? 'dark' : 'light')) Native.save('look', dark ? 'dark' : 'light');
  }, [dark]);
}

/** The same person always has the same colour. */
const FACES = [['#A78BFA', '#7C5CE0'], ['#FFB066', '#F0783C'], ['#5AD8A6', '#22A877'], ['#6FB6FF', '#2E7BEA'], ['#FF8A9A', '#E8465F'], ['#5ED3E0', '#1E9FB5']] as const;
export const GREY_FACE = ['#AEB4C2', '#7E8697'] as const;
export const faceOf = (seed: string) => FACES[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % FACES.length];
