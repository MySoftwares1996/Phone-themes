import { useEffect } from 'react';
import { Easing, useColorScheme } from 'react-native';

import { usePhoneDark } from '../pixel/scheme';
import { Native } from './native';

export type Colors = typeof LIGHT;
const LIGHT = {
  dark: false,
  page: '#F5F4FB', clear: 'rgba(245,244,251,0)', veil: 'rgba(245,244,251,0.93)',
  ink: '#0B0B0F', dim: '#77767F', line: 'rgba(60,60,67,0.12)', bubble: '#FFFFFF', well: '#EEEDF5',
  card: '#FFFFFF', news: ['#E7F0FF', '#F7FAFF'] as [string, string], lift: '0px 5px 18px rgba(70,55,130,0.09)',
  glass: 'rgba(255,255,255,0.94)', rim: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.9), 0px 5px 18px rgba(70,55,130,0.12)',
  pop: '#FFFFFF', blue: '#0A7CFF', tint: 'rgba(10,124,255,0.13)', red: '#FF3B30', green: '#1E9440', mark: 'rgba(255,204,0,0.45)',
};
const DARK: Colors = {
  dark: true,
  page: '#000000', clear: 'rgba(0,0,0,0)', veil: 'rgba(0,0,0,0.9)',
  ink: '#FFFFFF', dim: '#98989F', line: 'rgba(120,120,128,0.26)', bubble: '#222228', well: '#2A2A31',
  card: '#151519', news: ['#111D33', '#14171F'] as [string, string], lift: '0px 5px 18px rgba(0,0,0,0.4)',
  glass: 'rgba(44,44,48,0.95)', rim: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.2), 0px 4px 18px rgba(0,0,0,0.5)',
  pop: '#3A3A40', blue: '#3D9BFF', tint: 'rgba(61,155,255,0.2)', red: '#FF453A', green: '#30D158', mark: 'rgba(255,204,0,0.42)',
};
/** My own bubbles. */
export const GREEN = ['#4FD086', '#27A96B'] as const;
export const SEND = '#2FB574';
/** A page comes and goes like this: it follows the finger at once and comes to rest gently. */
export const GLIDE = Easing.bezier(0.32, 0.72, 0, 1);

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
const FACES = [['#C0AEFF', '#8A72E6'], ['#FFC38A', '#F28A52'], ['#88E2BD', '#35B187'], ['#9CCBFF', '#4F8FEA'], ['#FFADB9', '#EC627A'], ['#8EE0E9', '#2FAABF']] as const;
export const GREY_FACE = ['#C3C8D6', '#9098AA'] as const;
export const faceOf = (seed: string) => FACES[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % FACES.length];
