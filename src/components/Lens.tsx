import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Allergen } from '../types';
import { COLORS, FONT, OUTLINE } from '../theme';

// [x, y] from the centre as a share of the glass, for each number of things in it.
const SPOTS: [number, number][][] = [
  [], [[0, 0]], [[-0.26, 0], [0.26, 0]], [[0, -0.25], [-0.26, 0.2], [0.26, 0.2]],
  [[-0.24, -0.23], [0.24, -0.23], [-0.24, 0.23], [0.24, 0.23]],
  [[0, 0], [-0.23, -0.22], [0.23, -0.22], [-0.23, 0.22], [0.23, 0.22]],
  [[0, -0.31], [-0.28, -0.14], [0.28, -0.14], [-0.28, 0.17], [0.28, 0.17], [0, 0.31]],
  [[0, 0], [0, -0.32], [-0.29, -0.16], [0.29, -0.16], [-0.29, 0.16], [0.29, 0.16], [0, 0.32]],
];

/** The magnifying glass from the logo, holding what this person is looking out for. */
export default function Lens({ allergens, size = 236 }: { allergens: Allergen[]; size?: number }) {
  const extra = allergens.length > 7 ? allergens.length - 6 : 0;
  const shown = extra ? allergens.slice(0, 6) : allergens;
  const spots = SPOTS[shown.length + (extra ? 1 : 0)];
  const glass = size - 36;
  const item = glass * (spots.length <= 1 ? 0.5 : spots.length <= 3 ? 0.36 : spots.length <= 5 ? 0.27 : 0.25);
  const at = ([x, y]: [number, number]) => ({ left: glass / 2 + x * glass - item / 2 - 2.5, top: glass / 2 + y * glass - item / 2 - 2.5, width: item, height: item });
  return (
    <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}>
      <View style={[styles.glass, { width: glass, height: glass, borderRadius: glass / 2 }]}>
        <View style={[styles.shine, { width: glass * 0.86, height: glass * 0.86, borderRadius: glass }]} />
        {shown.map((a, i) => (
          <View key={a.id} style={[styles.item, at(spots[i])]}>
            {a.emoji === '⚠️' // added by hand, so there is no picture for it
              ? <View style={[styles.letter, { width: item * 0.86, height: item * 0.86 }]}><Text allowFontScaling={false} style={{ fontFamily: FONT.bold, fontSize: item * 0.44, color: COLORS.ink }}>{a.name.slice(0, 1).toUpperCase()}</Text></View>
              : <Text allowFontScaling={false} style={{ fontSize: item * 0.74, lineHeight: item }}>{a.emoji}</Text>}
          </View>
        ))}
        {extra > 0 && <View style={[styles.item, at(spots[6])]}><Text allowFontScaling={false} style={{ fontFamily: FONT.bold, fontSize: item * 0.5, color: COLORS.ink }}>+{extra}</Text></View>}
        {allergens.length === 0 && <Text style={styles.empty}>Add what{'\n'}you avoid</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring:   { ...OUTLINE, borderWidth: 3.5, backgroundColor: COLORS.lens, alignItems: 'center', justifyContent: 'center' },
  glass:  { ...OUTLINE, borderWidth: 3.5, backgroundColor: COLORS.white, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shine:  { position: 'absolute', borderWidth: 5, borderColor: 'transparent', borderTopColor: '#DCECFB', transform: [{ rotate: '-45deg' }] },
  item:   { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  letter: { borderRadius: 999, borderWidth: 2, borderColor: COLORS.ink, backgroundColor: COLORS.blueSoft, alignItems: 'center', justifyContent: 'center' },
  empty:  { fontFamily: FONT.bold, fontSize: 21, lineHeight: 27, textAlign: 'center', color: COLORS.blue },
});
