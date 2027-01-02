import React, {memo} from 'react';
import Svg, {Circle, Defs, G, Mask, Path, Rect} from 'react-native-svg';

/** Simple 24×24 signs drawn with react-native-svg (crisp at any size, same on every phone): lines, and full ones for what is chosen or stands on a button. */
const P = {
  phone: () => <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />,
  phoneEnd: () => <Path d="M3 14.5c5-4.7 13-4.7 18 0l-2.2 2.8-3.6-1.4v-2.6a9.5 9.5 0 00-6.4 0v2.6l-3.6 1.4z" />,
  message: () => <Path d="M4 5h16v11H9l-5 4z" />,
  clock: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  star: () => <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  starFilled: f => <Path fill={f} d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  user: () => (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" />
    </>
  ),
  userPlus: () => (
    <>
      <Circle cx={10} cy={8} r={4} />
      <Path d="M3 21c1-4 4-6 7-6s5 1 6.5 3M19 8v6M16 11h6" />
    </>
  ),
  keypad: f => (
    <>
      {[5, 12, 19].map(x => [5, 11, 17].map(y => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill={f} />))}
      <Circle cx={12} cy={22} r={1.4} fill={f} />
    </>
  ),
  settings: () => (
    <>
      <Circle cx={12} cy={12} r={3.200} />
      <Path d="M10.16 4.32L10.36 2.14A10 10 0 0 1 13.64 2.14L13.84 4.32A7.9 7.9 0 0 1 16.13 5.27L17.81 3.86A10 10 0 0 1 20.14 6.19L18.73 7.87A7.9 7.9 0 0 1 19.68 10.16L21.86 10.36A10 10 0 0 1 21.86 13.64L19.68 13.84A7.9 7.9 0 0 1 18.73 16.13L20.14 17.81A10 10 0 0 1 17.81 20.14L16.13 18.73A7.9 7.9 0 0 1 13.84 19.68L13.64 21.86A10 10 0 0 1 10.36 21.86L10.16 19.68A7.9 7.9 0 0 1 7.87 18.73L6.19 20.14A10 10 0 0 1 3.86 17.81L5.27 16.13A7.9 7.9 0 0 1 4.32 13.84L2.14 13.64A10 10 0 0 1 2.14 10.36L4.32 10.16A7.9 7.9 0 0 1 5.27 7.87L3.86 6.19A10 10 0 0 1 6.19 3.86L7.87 5.27A7.9 7.9 0 0 1 10.16 4.32Z" />
    </>
  ),
  clockFill: f => (
    <Path fill={f} stroke="none" fillRule="evenodd" d="M12 2.4a9.6 9.6 0 100 19.2 9.6 9.6 0 000-19.2zm.9 4.5a.9.9 0 00-1.8 0v4.2H7.7a.9.9 0 000 1.8H12a.9.9 0 00.9-.9z" />
  ),
  personCircle: f => (
    <Path
      fill={f}
      stroke="none"
      fillRule="evenodd"
      d="M12 2.4a9.6 9.6 0 100 19.2 9.6 9.6 0 000-19.2zm0 3.7a3.5 3.5 0 110 7 3.5 3.5 0 010-7zm0 13.9a8 8 0 01-5.7-2.4c1-2.1 3.1-3.3 5.7-3.3s4.7 1.2 5.7 3.3A8 8 0 0112 20z"
    />
  ),
  grid: f => <>{[5, 12, 19].map(x => [5, 12, 19].map(y => <Circle key={`${x}${y}`} cx={x} cy={y} r={2.3} fill={f} stroke="none" />))}</>,
  filter: () => <Path d="M3.5 7h17M6.8 12.2h10.4M10 17.4h4" />,
  dots: f => <>{[5, 12, 19].map(x => <Circle key={x} cx={x} cy={12} r={2} fill={f} stroke="none" />)}</>,
  videoFill: f => (
    <>
      <Rect x={1.8} y={5.8} width={14} height={12.4} rx={3.6} fill={f} stroke="none" />
      <Path fill={f} stroke="none" d="M17.2 10.5l3.7-2.6c.6-.4 1.3 0 1.3.7v6.8c0 .7-.7 1.1-1.3.7l-3.7-2.6z" />
    </>
  ),
  micFill: f => (
    <>
      <Rect x={8.6} y={2.6} width={6.8} height={11.6} rx={3.4} fill={f} stroke="none" />
      <Path d="M5.4 11.2a6.6 6.6 0 0013.2 0M12 18v3M8.8 21h6.4" />
    </>
  ),
  micOffFill: f => (
    <>
      <Defs>
        <Mask id="cut">
          <Rect x={0} y={0} width={24} height={24} fill="#fff" />
          <Path d="M3 4.6L19.8 21.4" stroke="#000" strokeWidth={2} />
        </Mask>
      </Defs>
      <G mask="url(#cut)">
        <Rect x={8.6} y={2.6} width={6.8} height={11.6} rx={3.4} fill={f} stroke="none" />
        <Path d="M5.4 11.2a6.6 6.6 0 0013.2 0M12 18v3M8.8 21h6.4" />
      </G>
      <Path d="M4.2 3.2L21 20" />
    </>
  ),
  speakerFill: f => (
    <>
      <Path fill={f} stroke="none" d="M1.8 9.9c0-.7.5-1.2 1.2-1.2h2.7l4-3.5c.7-.6 1.7-.1 1.7.8v12c0 .9-1 1.4-1.7.8l-4-3.5H3c-.7 0-1.2-.5-1.2-1.2z" />
      <Path d="M14.4 9.2a4.4 4.4 0 010 5.6M17.1 6.9a8 8 0 010 10.2M19.8 4.7a11.6 11.6 0 010 14.6" />
    </>
  ),
  pauseFill: f => (
    <>
      <Rect x={5.8} y={4.5} width={4.4} height={15} rx={1.5} fill={f} stroke="none" />
      <Rect x={13.8} y={4.5} width={4.4} height={15} rx={1.5} fill={f} stroke="none" />
    </>
  ),
  recordRing: f => (
    <>
      <Circle cx={12} cy={12} r={9.2} />
      <Circle cx={12} cy={12} r={4.8} fill={f} stroke="none" />
    </>
  ),
  stop: f => <Rect x={6} y={6} width={12} height={12} rx={3} fill={f} stroke="none" />,
  wave: () => <Path d="M3.5 10.5v3M7.75 7.5v9M12 4v16M16.25 8v8M20.5 10.5v3" />,
  addCall: f => (
    <>
      <Path
        fill={f}
        stroke="none"
        transform="translate(-1 3.400) scale(.9)"
        d="M19.23 15.26l-2.54-.29c-.61-.07-1.21.14-1.64.57l-1.84 1.84c-2.83-1.44-5.15-3.75-6.59-6.59l1.85-1.85c.43-.43.64-1.03.57-1.64l-.29-2.52c-.08-.7-.65-1.23-1.33-1.23H5.05c-.75 0-1.4.65-1.33 1.4.53 9.08 7.79 16.33 16.86 16.86.74.05 1.39-.6 1.39-1.35v-1.73c.01-.68-.52-1.25-1.22-1.32z"
      />
      <Path d="M17.5 2.8v7M14 6.3h7" />
    </>
  ),
  trashFill: f => (
    <Path
      fill={f}
      stroke="none"
      d="M9.7 2.6h4.6c.7 0 1.3.5 1.4 1.2l.2 1.3h3.8a.9.9 0 010 1.8H4.3a.9.9 0 010-1.8h3.8l.2-1.3c.1-.7.7-1.2 1.4-1.2zM5.4 8.4h13.2l-.8 10.6c-.1 1.4-1.2 2.4-2.6 2.4H8.8c-1.4 0-2.5-1-2.6-2.4z"
    />
  ),
  bellFill: f => <Path fill={f} stroke="none" d="M12 2.6a1.3 1.3 0 00-1.3 1.3v.5A6.3 6.3 0 005.7 10.6v3.7c0 .5-.2.9-.5 1.3l-1 1.2c-.5.7-.1 1.6.8 1.6h14c.9 0 1.3-.9.8-1.6l-1-1.2c-.3-.4-.5-.8-.5-1.3v-3.7a6.3 6.3 0 00-5-6.2v-.5A1.3 1.3 0 0012 2.6zM9.6 19.7a2.5 2.5 0 004.8 0z" />,
  gift: () => <Path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7.5 6 7.5 4.8S8.7 3 9.7 3c1.5 0 2.3 1.8 2.3 4.5zM12 7.5c3 0 4.5-1.5 4.5-2.7S15.3 3 14.3 3C12.8 3 12 4.8 12 7.5z" />,
  back: () => <Path d="M15 5l-7 7 7 7" />,
  chevron: () => <Path d="M9 5l7 7-7 7" />,
  more: f => (
    <>
      <Circle cx={12} cy={5} r={1.6} fill={f} />
      <Circle cx={12} cy={12} r={1.6} fill={f} />
      <Circle cx={12} cy={19} r={1.6} fill={f} />
    </>
  ),
  search: () => (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
    </>
  ),
  block: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M5.6 5.6l12.8 12.8" />
    </>
  ),
  trash: () => <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  edit: () => <Path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  share: () => (
    <>
      <Circle cx={6} cy={12} r={2.5} />
      <Circle cx={18} cy={6} r={2.5} />
      <Circle cx={18} cy={18} r={2.5} />
      <Path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
    </>
  ),
  plus: () => <Path d="M12 5v14M5 12h14" />,
  close: () => <Path d="M6 6l12 12M18 6L6 18" />,
  check: () => <Path d="M5 12l5 5 9-10" />,
  mic: () => (
    <>
      <Rect x={9} y={3} width={6} height={11} rx={3} />
      <Path d="M5 11a7 7 0 0014 0M12 18v3" />
    </>
  ),
  micOff: () => (
    <>
      <Path d="M15 10V6a3 3 0 00-6 0v5a3 3 0 004.5 2.6M5 11a7 7 0 0011 5.7M19 11a7 7 0 01-.6 2.8M12 18v3M3 3l18 18" />
    </>
  ),
  speaker: () => <Path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />,
  bluetooth: () => <Path d="M7 7l10 10-5 4V3l5 4L7 17" />,
  headset: () => <Path d="M4 15v-3a8 8 0 0116 0v3M4 15h3v5H4zM17 15h3v5h-3z" />,
  pause: () => <Path d="M9 5v14M15 5v14" />,
  merge: () => <Path d="M6 4v5a6 6 0 006 6v5M18 4v5a6 6 0 01-6 6" />,
  swap: () => <Path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />,
  record: f => <Circle cx={12} cy={12} r={6} fill={f} />,
  people: () => (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 010 7M18 14.8c2 .7 3.2 2.5 3.5 5.2" />
    </>
  ),
  backspace: () => <Path d="M8 5h12v14H8l-6-7zM12 9l5 5M17 9l-5 5" />,
  info: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  download: () => <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  voicemail: () => (
    <>
      <Circle cx={6.5} cy={12} r={3.5} />
      <Circle cx={17.5} cy={12} r={3.5} />
      <Path d="M6.5 15.5h11" />
    </>
  ),
  incoming: () => <Path d="M17 7L7 17M7 9v8h8" />,
  outgoing: () => <Path d="M7 17L17 7M9 7h8v8" />,
  missed: () => <Path d="M4 7l7 7 4-4 5 5M16 15h4v-4" />,
  sun: () => (
    <>
      <Circle cx={12} cy={12} r={4} />
      <Path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" />
    </>
  ),
  bell: () => <Path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4" />,
  phoneFill: f => (
    <Path
      fill={f}
      stroke="none"
      d="M19.23 15.26l-2.54-.29c-.61-.07-1.21.14-1.64.57l-1.84 1.84c-2.83-1.44-5.15-3.75-6.59-6.59l1.85-1.85c.43-.43.64-1.03.57-1.64l-.29-2.52c-.08-.7-.65-1.23-1.33-1.23H5.05c-.75 0-1.4.65-1.33 1.4.53 9.08 7.79 16.33 16.86 16.86.74.05 1.39-.6 1.39-1.35v-1.73c.01-.68-.52-1.25-1.22-1.32z"
    />
  ),
  endFill: f => (
    <Path
      fill={f}
      stroke="none"
      d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.96.96 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"
    />
  ),
  messageFill: f => <Path fill={f} stroke="none" d="M12 3C6.5 3 2 6.8 2 11.5c0 2.6 1.4 4.9 3.6 6.5-.2 1.3-.8 2.5-1.8 3.4 2-.1 3.7-.8 5-1.9 1 .3 2.1.5 3.2.5 5.5 0 10-3.8 10-8.5S17.5 3 12 3z" />,
  video: () => (
    <>
      <Rect x={2.5} y={6} width={13} height={12} rx={3} />
      <Path d="M15.5 10.5l5-3v9l-5-3z" />
    </>
  ),
  copy: () => (
    <>
      <Rect x={8} y={8} width={12} height={12} rx={2.5} />
      <Path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
    </>
  ),
  camera: () => (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
      <Circle cx={12} cy={13} r={3.5} />
    </>
  ),
  mail: () => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} />
      <Path d="M4 7l8 6 8-6" />
    </>
  ),
  pin: () => (
    <>
      <Path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z" />
      <Circle cx={12} cy={9.5} r={2.5} />
    </>
  ),
  globe: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
    </>
  ),
  calendar: () => (
    <>
      <Rect x={3.5} y={5} width={17} height={15} rx={2.5} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  heart: () => <Path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.5 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />,
  note: () => <Path d="M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5" />,
  building: () => <Path d="M4 21V5l8-2v18M12 8h8v13M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2M3 21h18" />,
  tag: () => <Path d="M3 12V4h8l10 10-8 8zM7.5 7.5h.01" />,
  play: f => <Path fill={f} d="M8 5v14l11-7z" />,
  minus: () => <Path d="M5 12h14" />,
  chevronDown: () => <Path d="M5 9l7 7 7-7" />,
  chevronUp: () => <Path d="M5 15l7-7 7 7" />,
  lock: () => (
    <>
      <Rect x={5} y={10.5} width={14} height={10} rx={2.5} />
      <Path d="M8 10.5V8a4 4 0 018 0v2.5" />
    </>
  ),
  moon: () => <Path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />,
  music: () => (
    <>
      <Path d="M9 18V5l11-2v13" />
      <Circle cx={6.5} cy={18} r={2.5} />
      <Circle cx={17.5} cy={16} r={2.5} />
    </>
  ),
  shield: () => <Path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" />,
  sparkle: () => <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
  person: f => (
    <>
      <Circle cx={12} cy={8.5} r={4.3} fill={f} stroke="none" />
      <Path fill={f} stroke="none" d="M3.6 21c1-4.5 4.6-6.8 8.4-6.8s7.4 2.3 8.4 6.8z" />
    </>
  ),
} satisfies Record<string, (fill: string) => React.ReactNode>;

export type IconName = keyof typeof P;
export const Icon = memo(function Icon({name, size = 24, color, strokeWidth = 2}: {name: IconName; size?: number; color: string; strokeWidth?: number}) {
  return (
    <Svg key={name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {(P[name] as (fill: string) => React.ReactNode)(color)}
    </Svg>
  );
});
