import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Allergen, AllergenSeverity, Profile } from '../types';
import { DEFAULT_ALLERGENS } from '../constants';
import { nameKey } from '../services/lists';
import { Icon } from '../components/Icons';
import { Button, Field, LinkButton, SeverityPicker } from '../components/ui';
import { COLORS, OUTLINE, TONES, TYPE } from '../theme';

interface Props {
  initialAllergens?: Allergen[];
  onComplete: (profile: Profile) => void;
}

const STEPS = 3;

export default function OnboardingScreen({ initialAllergens, onComplete }: Props) {
  const insets = useSafeAreaInsets();
  const [step,      setStep]      = useState(0);
  const [allergens, setAllergens] = useState<Allergen[]>(initialAllergens?.length ? initialAllergens : DEFAULT_ALLERGENS);
  const [other,     setOther]     = useState('');
  const [accepted,  setAccepted]  = useState(false);
  const active = allergens.filter(a => a.enabled);

  const toggle = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setAllergens(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));
  };
  const setSeverity = (id: string, severity: AllergenSeverity) =>
    setAllergens(prev => prev.map(a => a.id === id ? { ...a, severity } : a));

  /** Returns false if there is something typed that can't be added. */
  const addOther = (): boolean => {
    const name = other.trim().replace(/\s+/g, ' ');
    if (!name) { setOther(''); return true; }
    const known = allergens.find(a => nameKey(a.name) === nameKey(name));
    if (!known && allergens.length >= 100) { Alert.alert('List is full', 'You can have up to 100 allergens.'); return false; }
    setAllergens(prev => known
      ? prev.map(a => a.id === known.id ? { ...a, enabled: true } : a)
      : [...prev, { id: Date.now().toString(), name, enabled: true, severity: 'mild', emoji: '⚠️' }]);
    setOther('');
    return true;
  };

  // Typed but not added yet still counts, so it can't be lost by tapping Next.
  const next = () => { if (step !== 0 || addOther()) setStep(s => s + 1); };

  const complete = () => onComplete({ id: Date.now().toString(), name: 'My Profile', emoji: '👤', allergens, createdAt: Date.now() });

  return (
    <KeyboardAvoidingView style={[styles.container, { paddingTop: insets.top + 12 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.top}>
        <View style={styles.progress} accessible accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => <View key={i} style={[styles.bar, i <= step && { backgroundColor: COLORS.blue }]} />)}
        </View>
        <Text style={TYPE.small}>Step {step + 1} of {STEPS}</Text>
      </View>

      <ScrollView key={step} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <>
            <Text style={TYPE.display}>What do you avoid?</Text>
            <Text style={TYPE.body}>Tap everything that applies. You can change this any time.</Text>
            <View style={styles.grid}>
              {allergens.map(a => (
                <Pressable key={a.id} onPress={() => toggle(a.id)} accessibilityRole="checkbox" accessibilityState={{ checked: a.enabled }} accessibilityLabel={a.name}
                  style={[styles.tile, a.enabled && styles.tileOn]}>
                  <Text style={styles.tileEmoji} allowFontScaling={false}>{a.emoji === '⚠️' ? '🍽️' : a.emoji}</Text>
                  <Text style={styles.tileText} numberOfLines={2}>{a.name}</Text>
                  {a.enabled && <View style={styles.tick}><Icon name="check" size={16} color={COLORS.white} width={4} /></View>}
                </Pressable>
              ))}
            </View>
            <Text style={[TYPE.heading, { marginTop: 24, marginBottom: 8 }]}>Something else?</Text>
            <View style={styles.addRow}>
              <Field style={{ flex: 1 }} placeholder="Such as kiwi or MSG" value={other} onChangeText={setOther} maxLength={100} onSubmitEditing={addOther} returnKeyType="done" />
              {!!other.trim() && <LinkButton label="Add" onPress={addOther} />}
            </View>
          </>
        )}

        {step === 1 && (
          <>
            <Text style={TYPE.display}>How serious is each one?</Text>
            <Text style={TYPE.body}>This sets how strongly we warn you. Not sure? Pick the more serious one.</Text>
            {active.length === 0 && <Text style={[styles.itemName, { marginTop: 24 }]}>You haven't picked anything. Go back to choose, or add things later in Settings.</Text>}
            {active.map(a => (
              <View key={a.id} style={styles.level}>
                <Text style={styles.itemName}>{a.emoji === '⚠️' ? '' : `${a.emoji}  `}{a.name}</Text>
                <SeverityPicker value={a.severity} onChange={s => setSeverity(a.id, s)} />
              </View>
            ))}
          </>
        )}

        {step === 2 && (
          <>
            <Text style={TYPE.display}>Before you start</Text>
            <Text style={TYPE.body}>EatSurely is a second pair of eyes. It doesn't replace yours.</Text>
            <View style={styles.limits}>
              {[
                ['It can be wrong.', 'A blurry photo, an unusual word or missing information can hide an ingredient. Results are for information only.'],
                ['Always read the package yourself', 'and check the ingredients before you eat.'],
                ['If your allergy is severe or life-threatening,', 'don\'t rely only on this app.'],
                ['It isn\'t medical advice.', 'Talk to a doctor or allergist about your allergies.'],
              ].map(([strong, rest]) => (
                <Text key={strong} style={styles.limit}><Text style={{ fontWeight: '700' }}>{strong}</Text> {rest}</Text>
              ))}
            </View>
            <Pressable onPress={() => setAccepted(v => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} style={styles.accept}>
              <View style={[styles.box, accepted && { backgroundColor: COLORS.blue }]}>{accepted && <Icon name="check" size={20} color={COLORS.white} width={4} />}</View>
              <Text style={styles.acceptText}>I understand and accept these limitations</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <View style={[styles.nav, { paddingBottom: insets.bottom + 14 }]}>
        {step > 0 && <Button label="Back" kind="secondary" onPress={() => setStep(s => s - 1)} />}
        <Button style={{ flex: 1 }} label={step < STEPS - 1 ? 'Next' : 'Start scanning'} disabled={step === STEPS - 1 && !accepted}
          onPress={() => (step < STEPS - 1 ? next() : complete())} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: COLORS.white },
  top:        { paddingHorizontal: 24, gap: 6 },
  progress:   { flexDirection: 'row', gap: 6 },
  bar:        { flex: 1, height: 8, borderRadius: 4, backgroundColor: COLORS.line },
  content:    { padding: 24, paddingTop: 16 },
  grid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  tile:       { flexBasis: '30%', flexGrow: 1, maxWidth: '32%', minHeight: 98, borderRadius: 16, borderWidth: 2.5, borderColor: 'transparent', backgroundColor: COLORS.mist, alignItems: 'center', justifyContent: 'center', padding: 6 },
  tileOn:     { ...OUTLINE, backgroundColor: COLORS.sky },
  tileEmoji:  { fontSize: 34, lineHeight: 44 },
  tileText:   { fontSize: 15, fontWeight: '600', color: COLORS.ink, textAlign: 'center' },
  tick:       { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  addRow:     { flexDirection: 'row', alignItems: 'center', gap: 16 },
  level:      { marginTop: 22, gap: 8 },
  itemName:   { ...TYPE.item, fontSize: 18 },
  limits:     { backgroundColor: TONES.warning.soft, borderRadius: 18, padding: 18, gap: 14, marginTop: 20 },
  limit:      { fontSize: 16, lineHeight: 23, color: COLORS.ink },
  accept:     { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, marginTop: 14 },
  box:        { ...OUTLINE, width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  acceptText: { ...TYPE.item, flex: 1 },
  nav:        { flexDirection: 'row', gap: 12, paddingHorizontal: 24, paddingTop: 8 },
});
