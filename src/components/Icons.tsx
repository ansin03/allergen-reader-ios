import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS, TONES, Tone } from '../theme';

const LINES = {
  home:    'M4 11.5 12 4.5l8 7M6.5 10v9h11v-9M10 19v-5h4v5',
  scan:    'M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M8 10h8M8 14h5',
  food:    'M7 4v5a2.5 2.5 0 0 0 5 0V4M9.5 4v16M17.5 20v-7M17.5 13c-2-.5-2.5-3-2.5-5s1-4 2.5-4z',
  history: 'M12 7.5V12l3 2M4.5 12a7.5 7.5 0 1 0 2.3-5.4L4.5 8.8M4.5 4.8v4h4',
  list:    'M10 7h10M10 12h10M10 17h10M4 7l1.2 1.2L7.5 6M4 12l1.2 1.2 2.3-2.2M4 17l1.2 1.2 2.3-2.2',
  camera:  'M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2L9 5h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8',
  photo:   'M5.5 4.5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM5 16.5l4-4 3 3 3-3.500 4 4M9 9.200v.01',
  right:   'M9.500 6l6 6-6 6',
  down:    'M6 9.500l6 6 6-6',
  up:      'M6 14.500l6-6 6 6',
  back:    'M14.500 6l-6 6 6 6',
  check:   'M5 12.500l4.500 4.500L19 7.500',
  info:    'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 11.500V16M12 8.200v.01',
} as const;
export type IconName = keyof typeof LINES;

export function Icon({ name, size = 24, color = COLORS.ink, width = 2.2 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={LINES[name]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Octagon, triangle, circle or square: a different shape per result, for anyone who can't tell the colours apart. */
export function StatusIcon({ tone, size = 40 }: { tone: Tone; size?: number }) {
  const line = { stroke: COLORS.ink, strokeWidth: 2.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const mark = { ...line, stroke: tone === 'danger' ? '#fff' : COLORS.ink, strokeWidth: 3.6, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      {tone === 'danger' && <><Path d="M13.500 3h13L37 13.500v13L26.500 37h-13L3 26.500v-13z" fill={TONES.danger.bg} {...line} /><Path d="M14 14l12 12M26 14 14 26" {...mark} /></>}
      {tone === 'warning' && <><Path d="M20 4.500 37 34.500H3z" fill={TONES.warning.bg} {...line} /><Path d="M20 15v9M20 29.500v.01" {...mark} /></>}
      {tone === 'safe' && <><Circle cx="20" cy="20" r="17" fill={TONES.safe.bg} {...line} /><Path d="M12.500 20.500l5.500 5.500 10-11" {...mark} /></>}
      {tone === 'unknown' && <><Rect x="3.500" y="3.500" width="33" height="33" rx="9" fill={TONES.unknown.bg} {...line} /><Path d="M15.500 15.500a4.500 4.500 0 1 1 6.500 4c-1.500.8-2 1.500-2 3.200M20 28.500v.01" {...mark} strokeWidth={3.2} /></>}
    </Svg>
  );
}
