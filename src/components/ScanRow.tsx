import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Allergen, HistoryItem } from '../types';
import { Verdict } from '../services/verdict';
import { foundNames, headline, STATUS_LABEL, statusOf } from '../services/summary';
import { COLORS, TONES, TYPE } from '../theme';
import { Icon } from './Icons';
import { Thumb } from './ui';

function formatDate(ts: number) {
  const d = new Date(ts);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** One past scan. Used by Home and History so they always say the same thing. */
export default function ScanRow({ item, verdict, allergens, onPress }: { item: HistoryItem; verdict: Verdict; allergens: Allergen[]; onPress: () => void }) {
  const found = foundNames(verdict, allergens);
  const label = STATUS_LABEL[statusOf(verdict)];
  const detail = (verdict.rating === 'danger' || verdict.rating === 'warning') && found.contains.length + found.traces.length > 0 ? headline(verdict, allergens) : null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <Thumb uri={item.imageUrl} tone={verdict.rating} />
      <View style={styles.info}>
        <Text style={TYPE.item} numberOfLines={1}>{item.productName || 'Unnamed product'}</Text>
        <Text style={[styles.status, { color: TONES[verdict.rating].deep }]} numberOfLines={2}>{detail ? `${label}: ${detail}` : label}</Text>
        <Text style={TYPE.small}>{formatDate(item.timestamp ?? Date.now())}</Text>
      </View>
      <Icon name="right" size={20} color={COLORS.gray} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row:    { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 },
  info:   { flex: 1 },
  status: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
});
