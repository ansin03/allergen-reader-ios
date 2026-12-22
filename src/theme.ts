// The app's visual language, taken from the logo: chunky ink outlines, a yellow
// lens and a blue handle.
//
// Green means one thing only: nothing was flagged. Never use it for buttons or
// decoration, or it starts to look like an all-clear.

export const COLORS = {
  ink:      '#14301F', // outlines and text
  gray:     '#4C6155',
  line:     '#DCE4DF',
  white:    '#FFFFFF',
  mist:     '#F3F7F4',
  sky:      '#CFE6FB',
  blue:     '#1B62CC', // the one action colour
  blueSoft: '#E6F0FC',
  lens:     '#FFD42E',
} as const;

/** Each result has its own colour and, in StatusIcon, its own shape, so it never depends on colour alone. */
export const TONES = {
  danger:  { bg: '#CF2A20', on: '#FFFFFF', soft: '#FDE8E6', deep: '#9B1C14' },
  warning: { bg: '#FFB52E', on: COLORS.ink, soft: '#FFF1D4', deep: '#7A4700' },
  safe:    { bg: '#86CF57', on: COLORS.ink, soft: '#E7F6DB', deep: '#2C5E14' },
  unknown: { bg: '#D9E3EC', on: COLORS.ink, soft: '#EBF0F4', deep: '#3C4C5A' },
} as const;
export type Tone = keyof typeof TONES;

// One rounded face, matching the wordmark, for headings and buttons. Everything
// else uses the phone's own font, which reads best at small sizes.
export const FONT = { bold: 'Fredoka-SemiBold', medium: 'Fredoka-Medium' } as const;

export const TYPE = {
  display: { fontFamily: FONT.bold, fontSize: 34, lineHeight: 39, color: COLORS.ink, marginBottom: 4 },
  title:   { fontFamily: FONT.bold, fontSize: 28, lineHeight: 34, color: COLORS.ink },
  heading: { fontFamily: FONT.bold, fontSize: 20, lineHeight: 26, color: COLORS.ink },
  item:    { fontSize: 17, lineHeight: 22, fontWeight: '600', color: COLORS.ink },
  body:    { fontSize: 16, lineHeight: 23, color: COLORS.gray },
  small:   { fontSize: 14, lineHeight: 20, color: COLORS.gray },
} as const;

export const OUTLINE = { borderWidth: 2.5, borderColor: COLORS.ink } as const;
