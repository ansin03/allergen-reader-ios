import React, { useState } from 'react';
import { Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Allergen, HistoryItem } from '../types';
import { getVerdictCached } from '../services/verdict';
import { STATUS_LABEL } from '../services/summary';
import { Button, LinkButton } from '../components/ui';
import ScanRow from '../components/ScanRow';
import { COLORS, TYPE } from '../theme';

interface Props {
  history: HistoryItem[];
  allergens: Allergen[];
  loadFailed?: boolean;
  onViewItem: (item: HistoryItem) => void;
  onClearHistory: () => void;
  onStartScan: () => void;
}

const FILTERS = ['all', 'danger', 'warning', 'safe', 'unknown'] as const;
type Filter = typeof FILTERS[number];
const FILTER_LABEL: Record<Filter, string> = { ...STATUS_LABEL, all: 'All', unknown: 'No answer' };

export default function HistoryScreen({ history, allergens, loadFailed, onViewItem, onClearHistory, onStartScan }: Props) {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('all');
  const rated = history.map(item => ({ item, verdict: getVerdictCached(item, allergens) }));
  const count = (f: Filter) => (f === 'all' ? rated.length : rated.filter(r => r.verdict.rating === f).length);
  // A filter that has become empty would hide everything else, so fall back to showing all.
  const active = count(filter) > 0 ? filter : 'all';

  const confirmClear = () => {
    Alert.alert('Clear History', 'This will delete all scan history. Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear All', style: 'destructive', onPress: onClearHistory },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 10 }]}>
      <View style={styles.header}>
        <Text style={TYPE.display}>Past scans</Text>
        {history.length > 0 && <LinkButton label="Clear all" color={COLORS.gray} onPress={confirmClear} />}
      </View>

      {history.length === 0 ? (
        <View style={styles.empty}>
          <Image source={require('../../assets/mascot.png')} style={styles.emptyImage} accessibilityIgnoresInvertColors />
          <Text style={[TYPE.title, styles.center]}>{loadFailed ? "Couldn't load your history" : 'No scans yet'}</Text>
          <Text style={[TYPE.body, styles.center]}>{loadFailed ? 'Your past scans are not lost. Reopen the app to try again.' : 'Scan a label and it will be saved here, so you can look it up later.'}</Text>
          <Button label="Scan a label" icon="camera" onPress={onStartScan} style={styles.emptyBtn} />
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filtersContent}>
            {FILTERS.filter(f => count(f) > 0).map(f => (
              <Pressable key={f} onPress={() => setFilter(f)} accessibilityRole="button" accessibilityState={{ selected: active === f }}
                style={[styles.filter, active === f && styles.filterOn]}>
                <Text style={[styles.filterText, active === f && { color: COLORS.white }]}>{FILTER_LABEL[f]} {count(f)}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <FlatList
            data={active === 'all' ? rated : rated.filter(r => r.verdict.rating === active)}
            keyExtractor={r => r.item.id}
            renderItem={({ item: r }) => <ScanRow item={r.item} verdict={r.verdict} allergens={allergens} onPress={() => onViewItem(r.item)} />}
            ItemSeparatorComponent={Separator}
            contentContainerStyle={styles.list}
          />
        </>
      )}
    </View>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.white },
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  filters:        { flexGrow: 0 },
  filtersContent: { paddingHorizontal: 24, paddingVertical: 10, gap: 8 },
  filter:         { minHeight: 44, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 14, backgroundColor: COLORS.mist },
  filterOn:       { backgroundColor: COLORS.ink },
  filterText:     { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  list:           { paddingHorizontal: 24, paddingBottom: 24 },
  separator:      { height: 1, backgroundColor: COLORS.line, marginLeft: 68 },
  empty:          { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  emptyImage:     { width: 142, height: 160, resizeMode: 'contain', marginBottom: 12 },
  center:         { textAlign: 'center' },
  emptyBtn:       { alignSelf: 'stretch', marginTop: 20 },
});
