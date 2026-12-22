import { StyleSheet } from 'react-native';

/** Oiled iron and rubber floor: warm darks, chalk text. Colour beyond the neutrals means a person, nothing else. */
export const color = {
  ground: '#1B1815',
  raised: '#262119',
  line: '#3B342C',
  chalk: '#F3EEE7',
  muted: '#B9AFA2',
  faint: '#978C80',
  /** Exercise drawings have a white background: they sit on a deliberate sheet of paper. */
  paper: '#FFFFFF',
  przemek: '#FF8A2A',
  bartek: '#4EA8FF',
} as const;

export function personColor(slug: string): string {
  return slug === 'przemek' ? color.przemek : slug === 'bartek' ? color.bartek : color.chalk;
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const font = {
  display: 'BarlowCondensed_700Bold',
  displaySemi: 'BarlowCondensed_600SemiBold',
  text: 'Barlow_400Regular',
  textMedium: 'Barlow_500Medium',
  textSemi: 'Barlow_600SemiBold',
} as const;

/** Hierarchy by scale and space. Numbers and headings condensed, reading text in Barlow. */
export const type = StyleSheet.create({
  hero: { fontFamily: font.display, fontSize: 56, lineHeight: 56, letterSpacing: 0.5, textTransform: 'uppercase' },
  display: { fontFamily: font.display, fontSize: 40, lineHeight: 42 },
  title: { fontFamily: font.displaySemi, fontSize: 28, lineHeight: 32 },
  number: { fontFamily: font.display, fontSize: 64, lineHeight: 64 },
  body: { fontFamily: font.text, fontSize: 18, lineHeight: 25 },
  label: { fontFamily: font.textMedium, fontSize: 16, lineHeight: 21 },
  caption: { fontFamily: font.text, fontSize: 15, lineHeight: 20 },
  button: { fontFamily: font.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.5, textTransform: 'uppercase' },
  small: { fontFamily: font.displaySemi, fontSize: 20, lineHeight: 22, letterSpacing: 0.3, textTransform: 'uppercase' },
});

export const touch = { primary: 76, min: 52 } as const;
