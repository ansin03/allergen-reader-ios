import React, { useEffect } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ScanResult, Allergen, DetectedAllergen, NutritionalInfo } from '../types';
import { getVerdict, highestSeverity } from '../services/verdict';
import { advice, headline, orList } from '../services/summary';
import { StatusIcon } from '../components/Icons';
import { Button, SeverityTag } from '../components/ui';
import { COLORS, OUTLINE, TONES, TYPE } from '../theme';

function highlightIngredients(ingredients: string[], detected: DetectedAllergen[]) {
  const matched = detected.map(d => d.ingredient.toLowerCase().trim()).filter(Boolean);
  return ingredients.map((ingredient, i) => {
    const ing = ingredient.toLowerCase().trim();
    const hit = ing !== '' && matched.some(m => ing === m || ing.includes(m) || m.includes(ing));
    return <Text key={i}>{hit ? <Text style={styles.highlight}>{ingredient}</Text> : ingredient}{i < ingredients.length - 1 ? ', ' : ''}</Text>;
  });
}

const NUTRITION: [keyof NutritionalInfo, string][] = [['calories', 'Calories'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['sugar', 'Sugar'], ['fat', 'Fat'], ['fiber', 'Fiber']];

interface Props {
  result: ScanResult;
  allergens: Allergen[];
  imageUri?: string;
  onScanAgain: () => void;
}

export default function ResultScreen({ result, allergens, imageUri, onScanAgain }: Props) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const verdict = getVerdict(result, allergens);
  const { rating, reason, notChecked, detected, traces } = verdict;
  const tone = TONES[rating];
  const onHeader = { color: tone.on };

  // Let the verdict land physically, before the user has read a word of it.
  useEffect(() => {
    if (rating === 'unknown') return; // ScanScreen already signalled this case
    Haptics.notificationAsync(
      rating === 'danger'  ? Haptics.NotificationFeedbackType.Error
      : rating === 'warning' ? Haptics.NotificationFeedbackType.Warning
      : Haptics.NotificationFeedbackType.Success,
    );
  }, [rating]);

  const unknown = {
    blurry:      ['This photo is too blurry', 'The ingredient list isn\'t clear enough to read safely. Hold steady, get closer and try again.'],
    incomplete:  ['Part of the list is cut off', 'Take another photo that shows the whole ingredient list, from the first word to the last.'],
    unverified:  ['Couldn\'t confirm this is safe', 'Something on this label was flagged, but we couldn\'t match it to your list. Don\'t treat this product as safe. Read the label yourself, or try another photo.'],
    noAllergens: ['Nothing to check for', 'No allergens are switched on, so this label was not compared with anything. Turn on what you avoid in Settings, then scan again.'],
    notChecked:  ['Scan this one again', result.checkedAllergens ? `This scan didn't check for ${orList(notChecked)}. Your list has changed since then.` : 'This is an older scan, and we can\'t tell which allergens it checked for.'],
    not_found:   ['No ingredient list found', 'Look for the list on the back or side of the package, then take a photo of it.'],
  } as const;
  const issue = reason && reason !== 'unreadable' ? reason : result.imageIssue ?? 'not_found';
  const [unknownTitle, unknownText] = unknown[issue] ?? unknown.not_found;

  const checked = allergens.filter(a => a.enabled && !notChecked.includes(a.name)).map(a => a.name);
  const title = rating === 'unknown' ? unknownTitle : headline(verdict, allergens);
  const caption =
    rating === 'unknown' ? unknownText
    : rating === 'safe' ? `We didn't find ${orList(checked)} in the text we could read. Check the label yourself before you eat.`
    : advice(verdict, allergens);

  // Skip values the AI returned as empty or not available.
  const nutrition = NUTRITION.map(([key, label]) => [label, result.nutritionalInfo?.[key]] as const).filter(([, v]) => typeof v === 'string' && /\d/.test(v));
  const foreign = !!result.originalLanguage && !/^english$/i.test(result.originalLanguage.trim());

  return (
    <View style={styles.container}>
      {focused && <StatusBar style={rating === 'danger' ? 'light' : 'dark'} />}
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={[styles.header, { backgroundColor: tone.bg, paddingTop: insets.top + 22 }]} accessibilityLiveRegion="polite">
          <View style={[styles.overscroll, { backgroundColor: tone.bg }]} />
          <View style={styles.headerTop}>
            <StatusIcon tone={rating} size={68} />
            {imageUri && <Image source={{ uri: imageUri }} style={styles.photo} accessibilityLabel="Your photo of the label" />}
          </View>
          {!!result.productName && <Text style={[styles.product, onHeader]} numberOfLines={2}>{result.productName}</Text>}
          <Text style={[TYPE.display, onHeader]} accessibilityRole="header">{title}</Text>
          <Text style={[styles.caption, onHeader]}>{caption}</Text>
          {rating !== 'unknown' && result.hasUnmatchedFlags && (
            <Text style={[styles.caption, onHeader]}>Something else on this label was flagged that we couldn't identify. Read the label yourself.</Text>
          )}
          {(rating === 'warning' || rating === 'danger') && notChecked.length > 0 && (
            <Text style={[styles.caption, onHeader]}>This scan didn't check for {orList(notChecked)}. Scan the label again.</Text>
          )}
        </View>

        {rating !== 'unknown' && (
          <View style={styles.body}>
            {detected.length > 0 && (
              <View>
                <Text style={TYPE.heading}>In the ingredients</Text>
                {detected.map((d, i) => (
                  <View key={i} style={[styles.finding, i > 0 && styles.divided]}>
                    <View style={styles.findingTop}>
                      <Text style={[TYPE.item, { flex: 1 }]}>{d.ingredient || d.matchedAllergens.join(', ')}</Text>
                      <SeverityTag severity={highestSeverity(d.matchedAllergens, allergens)} />
                    </View>
                    <Text style={[styles.match, { color: TONES.danger.deep }]}>{d.matchedAllergens.join(', ')}</Text>
                    {!!d.explanation && <Text style={TYPE.body}>{d.explanation}</Text>}
                  </View>
                ))}
              </View>
            )}

            {traces.length > 0 && (
              <View>
                <Text style={TYPE.heading}>Possible traces</Text>
                {traces.map((t, i) => (
                  <View key={i} style={[styles.finding, i > 0 && styles.divided]}>
                    <View style={styles.findingTop}>
                      <Text style={[TYPE.item, { flex: 1 }]}>{t.allergens.join(', ')}</Text>
                      <SeverityTag severity={highestSeverity(t.allergens, allergens)} />
                    </View>
                    <Text style={TYPE.body}>{t.warning}</Text>
                  </View>
                ))}
              </View>
            )}

            {result.ingredients.length > 0 && (
              <View>
                <Text style={TYPE.heading}>All ingredients</Text>
                <Text style={styles.ingredients}>{highlightIngredients(result.ingredients, detected)}</Text>
              </View>
            )}

            {foreign && !!result.translation && (
              <View>
                <Text style={TYPE.heading}>In English</Text>
                <Text style={styles.ingredients}>{result.translation}</Text>
                <Text style={TYPE.small}>Translated from {result.originalLanguage} by AI, so it may have mistakes.</Text>
              </View>
            )}

            {nutrition.length > 0 && (
              <View>
                <Text style={TYPE.heading}>Nutrition</Text>
                <View style={styles.nutrition}>
                  {nutrition.map(([label, value]) => (
                    <View key={label} style={styles.nutrient}>
                      <Text style={TYPE.small}>{label}</Text>
                      <Text style={TYPE.item}>{value}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {rating !== 'safe' && <Text style={TYPE.small}>EatSurely can miss things. Always read the label yourself before you eat.</Text>}
          </View>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button label={rating === 'unknown' ? 'Try again' : 'Scan another'} icon="camera" onPress={onScanAgain} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.white },
  overscroll:  { position: 'absolute', top: -600, left: 0, right: 0, height: 600 },
  header:      { paddingHorizontal: 24, paddingBottom: 24, borderBottomWidth: 2.5, borderColor: COLORS.ink },
  headerTop:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  photo:       { ...OUTLINE, width: 68, height: 68, borderRadius: 14, backgroundColor: COLORS.mist },
  product:     { fontSize: 17, lineHeight: 22, fontWeight: '600', marginBottom: 2 },
  caption:     { fontSize: 17, lineHeight: 24, marginTop: 8 },
  body:        { paddingHorizontal: 24, paddingTop: 24, gap: 28 },
  finding:     { paddingVertical: 12, gap: 2 },
  findingTop:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  divided:     { borderTopWidth: 1, borderColor: COLORS.line },
  match:       { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  ingredients: { fontSize: 17, lineHeight: 27, color: COLORS.ink, marginVertical: 6 },
  highlight:   { backgroundColor: COLORS.lens, fontWeight: '700' },
  nutrition:   { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, rowGap: 14 },
  nutrient:    { width: '33.3%' },
  footer:      { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12, borderTopWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.white },
});
