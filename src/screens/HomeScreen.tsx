import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Allergen, HistoryItem } from '../types';
import { getVerdictCached } from '../services/verdict';
import { SEVERITY_CONFIG } from '../constants';
import { Icon } from '../components/Icons';
import { Button, LinkButton } from '../components/ui';
import Lens from '../components/Lens';
import ScanRow from '../components/ScanRow';
import { COLORS, OUTLINE, TYPE } from '../theme';

const { version } = require('../../app.json').expo;

interface Props {
  history: HistoryItem[];
  allergens: Allergen[];
  userName?: string;
  /** Goes to the Scan tab with the camera, or the photo library, already opening. */
  onStartScan: (source: 'camera' | 'library') => void;
  onViewResult: (item: HistoryItem) => void;
}

const ABOUT = [
  ['How it works', 'EatSurely uses AI to read the label in your photo, then compares it with the list of things you avoid. It also looks for other names, such as casein and whey for dairy.'],
  ['It can be wrong', 'It can misread or miss an ingredient. Always read the package yourself before eating. If you have severe or life-threatening allergies, do not rely only on this app.'],
  ['What it can\'t see', '"May contain" warnings come from what is printed on the label. Recipes and factories change, and not every cross-contamination risk is printed.'],
  ['Not medical advice', 'This app does not give medical or dietary advice. Talk to a doctor or allergist about your allergies.'],
];

export default function HomeScreen({ history, allergens, userName, onStartScan, onViewResult }: Props) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const active = allergens.filter(a => a.enabled);
  const recent = history[0];
  const [showAbout, setShowAbout] = useState(false);
  const editList = () => navigation.navigate('Settings');

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
      <Modal visible={showAbout} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAbout(false)}>
        <ScrollView style={styles.about} contentContainerStyle={{ padding: 24, paddingBottom: 48 }}>
          <LinkButton label="Done" onPress={() => setShowAbout(false)} style={{ alignSelf: 'flex-end' }} />
          <Image source={require('../../assets/mascot.png')} style={styles.aboutImage} accessibilityIgnoresInvertColors />
          <Text style={TYPE.title}>About EatSurely</Text>
          {ABOUT.map(([title, text]) => (
            <View key={title} style={{ marginTop: 22 }}>
              <Text style={TYPE.heading}>{title}</Text>
              <Text style={TYPE.body}>{text}</Text>
            </View>
          ))}
          <Text style={[TYPE.small, { marginTop: 28 }]}>Version {version}</Text>
        </ScrollView>
      </Modal>

      <View style={[styles.hero, { paddingTop: insets.top + 10 }]}>
        {/* Keeps the sky colour when the page is pulled down. */}
        <View style={styles.overscroll} />
        <View style={styles.header}>
          <Text style={styles.greeting}>{userName ? `Hi ${userName.split(' ')[0]}` : 'Hi there'}</Text>
          <Pressable onPress={() => setShowAbout(true)} accessibilityRole="button" accessibilityLabel="About EatSurely" style={styles.iconBtn}>
            <Icon name="info" size={28} />
          </Pressable>
        </View>
        <Text style={styles.question}>What are you about to eat?</Text>

        <Pressable onPress={editList} accessibilityRole="button" accessibilityLabel={`${active.length} things on your list. Edit list`} style={styles.lens}>
          <Lens allergens={active} />
        </Pressable>
        <View style={styles.neck} />
        <Button label="Scan a label" icon="camera" onPress={() => onStartScan('camera')} style={styles.scanBtn} />
        <LinkButton label="Choose a photo instead" color={COLORS.ink} onPress={() => onStartScan('library')} />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={TYPE.heading}>{active.length > 0 ? 'Looking out for' : 'Your list is empty'}</Text>
          <LinkButton label={active.length > 0 ? 'Edit' : 'Add'} onPress={editList} />
        </View>
        {active.length === 0
          ? <Text style={TYPE.body}>Turn on what you avoid, so scans have something to look for.</Text>
          : (
            <View style={styles.chips}>
              {active.map(a => (
                <View key={a.id} style={[styles.chip, { backgroundColor: SEVERITY_CONFIG[a.severity].color }]}>
                  <Text style={[styles.chipText, { color: SEVERITY_CONFIG[a.severity].textColor }]}>{a.name}</Text>
                </View>
              ))}
            </View>
          )}
      </View>

      {recent && (
        <View style={[styles.section, { paddingBottom: 0 }]}>
          <Text style={TYPE.heading}>Last scan</Text>
          <ScanRow item={recent} verdict={getVerdictCached(recent, allergens)} allergens={allergens} onPress={() => onViewResult(recent)} />
        </View>
      )}

      <Text style={styles.reminder}>EatSurely can miss things. Always read the label yourself before you eat.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.white },
  hero:        { backgroundColor: COLORS.sky, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 14, borderBottomWidth: 2.5, borderColor: COLORS.ink },
  overscroll:  { position: 'absolute', top: -600, left: 0, right: 0, height: 600, backgroundColor: COLORS.sky },
  header:      { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greeting:    { ...TYPE.item, fontSize: 18 },
  iconBtn:     { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  question:    { ...TYPE.display, alignSelf: 'stretch', marginBottom: 20 },
  lens:        { borderRadius: 118 },
  neck:        { ...OUTLINE, borderWidth: 3.5, width: 34, height: 24, marginTop: -5, marginBottom: -6, backgroundColor: COLORS.lens, zIndex: -1 },
  scanBtn:     { alignSelf: 'stretch', marginBottom: 4 },

  section:     { paddingHorizontal: 24, paddingTop: 18 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  chip:        { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  chipText:    { fontSize: 16, fontWeight: '600' },
  about:       { flex: 1, backgroundColor: COLORS.white },
  aboutImage:  { width: 106, height: 120, resizeMode: 'contain', marginBottom: 12 },
  reminder:    { ...TYPE.small, paddingHorizontal: 24, marginTop: 18 },
});
