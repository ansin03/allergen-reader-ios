import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, TouchableOpacity, Linking } from 'react-native';
import { Allergen } from '../types';
import { RESTAURANTS } from '../data/restaurants';
import { STANDARD, avoidFromProfile, findItems, FoundItem } from '../services/finder';
import { COLORS } from '../theme';

const orList = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`);

export default function FindFoodScreen({ allergens }: { allergens: Allergen[] }) {
  // Starts from the saved list. Changing it here does not change the saved list.
  const saved = avoidFromProfile(allergens);
  const savedKey = JSON.stringify(saved);
  const options = [...new Set([...STANDARD, ...saved])];
  const [avoid, setAvoid] = useState(saved);
  // This tab stays open in the background, so pick up changes made in Settings.
  useEffect(() => setAvoid(saved), [savedKey]);
  const [query, setQuery] = useState('');
  const [showLeftOut, setShowLeftOut] = useState(false);

  const toggle = (a: string) => setAvoid(prev => (prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a]));
  const row = (i: FoundItem, detail: string, bad = false) => (
    <View key={`${i.section}-${i.name}`} style={styles.item}>
      <Text style={styles.itemName}>{i.name}</Text>
      <Text style={[styles.itemDetail, bad && styles.bad]}>{detail}</Text>
    </View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>What can I eat here?</Text>
      <Text style={styles.body}>Tap what you avoid. You'll see items where the restaurant lists none of it.</Text>
      <View style={styles.chips}>
        {options.map(a => {
          const on = avoid.includes(a);
          return (
            <TouchableOpacity key={a} onPress={() => toggle(a)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{on ? `No ${a}` : a}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TextInput style={styles.search} value={query} onChangeText={setQuery} placeholder="Search the menu" placeholderTextColor={COLORS.gray} />

      {RESTAURANTS.map(r => {
        const { uncovered, fits, leftOut } = findItems(r, avoid, query);
        const sections = [...new Set(fits.map(i => i.section))];
        return (
          <View key={r.name}>
            <Text style={styles.heading}>{r.name}</Text>
            <Text style={styles.body}>
              {uncovered.length > 0
                ? `Can't answer this one. ${r.name}'s table doesn't report ${orList(uncovered).toLowerCase()}. Ask the restaurant.`
                : fits.length + leftOut.length === 0
                ? 'Nothing on this menu matches your search.'
                : avoid.length === 0
                ? 'Showing everything. Tap what you avoid to narrow it down.'
                : `${fits.length} of ${fits.length + leftOut.length} items have no ${orList(avoid).toLowerCase()} listed.`}
            </Text>
            <View style={styles.warning}>
              {!r.verified && <Text style={styles.warningText}>Test data. No one has double-checked it, so don't use it to decide what to eat.</Text>}
              <Text style={styles.warningText}>Kitchens share equipment. Tell the staff about your allergy before you order.</Text>
              {r.peanutOil && (avoid.includes('Peanut') || avoid.includes('Tree nuts')) && (
                <Text style={styles.warningText}>{r.name} cooks in refined peanut oil and doesn't count it as a peanut allergen. Ask your doctor if it's OK for you.</Text>
              )}
            </View>
            {sections.map(s => (
              <View key={s}>
                <Text style={styles.section}>{s}</Text>
                {fits.filter(i => i.section === s).map(i =>
                  row(i, i.contains.length ? `Lists ${i.contains.join(', ').toLowerCase()}` : 'No allergens marked in the table'))}
              </View>
            ))}
            {leftOut.length > 0 && (
              <TouchableOpacity onPress={() => setShowLeftOut(v => !v)} style={styles.link}>
                <Text style={styles.linkText}>{showLeftOut ? 'Hide' : 'Show'} the {leftOut.length} items left out</Text>
              </TouchableOpacity>
            )}
            {showLeftOut && leftOut.map(i => row(i, `Has ${i.conflicts.join(', ').toLowerCase()}`, true))}
            <Text style={styles.small}>{r.note} Copied {r.copiedOn}.</Text>
            <TouchableOpacity onPress={() => Linking.openURL(r.source)} style={styles.link}>
              <Text style={styles.linkText}>Open the official table</Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#fff' },
  content:     { padding: 20, paddingTop: 24, paddingBottom: 48 },
  title:       { fontSize: 28, fontWeight: '800', color: COLORS.black, marginBottom: 6 },
  heading:     { fontSize: 22, fontWeight: '800', color: COLORS.black, marginTop: 24, marginBottom: 4 },
  body:        { fontSize: 15, lineHeight: 21, color: COLORS.gray },
  chips:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 16 },
  chip:        { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border },
  chipOn:      { backgroundColor: COLORS.purple, borderColor: COLORS.purple },
  chipText:    { fontSize: 15, fontWeight: '600', color: COLORS.black },
  chipTextOn:  { color: '#fff' },
  search:      { minHeight: 46, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: COLORS.black },
  warning:     { backgroundColor: '#fef3c7', borderRadius: 12, padding: 14, gap: 8, marginTop: 12 },
  warningText: { fontSize: 14, lineHeight: 20, color: '#78350f' },
  section:     { fontSize: 16, fontWeight: '800', color: COLORS.black, marginTop: 20 },
  item:        { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  itemName:    { fontSize: 16, fontWeight: '600', color: COLORS.black },
  itemDetail:  { fontSize: 14, color: COLORS.gray, marginTop: 2 },
  bad:         { color: '#b91c1c' },
  link:        { minHeight: 44, justifyContent: 'center' },
  linkText:    { fontSize: 15, fontWeight: '700', color: COLORS.purple },
  small:       { fontSize: 13, lineHeight: 18, color: COLORS.gray, marginTop: 8 },
});
