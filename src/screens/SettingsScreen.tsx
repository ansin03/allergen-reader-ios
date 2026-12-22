import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Allergen, AllergenSeverity } from '../types';
import { Icon } from '../components/Icons';
import { Button, Field, LinkButton, SeverityPicker, SeverityTag } from '../components/ui';
import { COLORS, TONES, TYPE } from '../theme';

interface Props {
  allergens: Allergen[];
  onToggle: (id: string) => void;
  onSetSeverity: (id: string, severity: AllergenSeverity) => void;
  onAdd: (name: string, severity: AllergenSeverity) => void;
  onRemove: (id: string) => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void>;
  isGuest: boolean;
  onSignIn: () => void;
}

export default function SettingsScreen({ allergens, onToggle, onSetSeverity, onAdd, onRemove, onLogout, onDeleteAccount, isGuest, onSignIn }: Props) {
  const insets = useSafeAreaInsets();
  const [newName,     setNewName]     = useState('');
  const [newSeverity, setNewSeverity] = useState<AllergenSeverity>('mild');
  const [open,        setOpen]        = useState<string | null>(null);
  const [deleting,    setDeleting]    = useState(false);
  const on = allergens.filter(a => a.enabled).length;

  const handleAdd = () => {
    if (!newName.trim()) return;
    onAdd(newName.trim(), newSeverity);
    setNewName('');
    setNewSeverity('mild');
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all your data. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await onDeleteAccount();
            } catch {
              setDeleting(false);
              Alert.alert('Error', 'Failed to delete account. Please try again.');
            }
          },
        },
      ],
    );
  };

  const confirmRemove = (a: Allergen) => {
    Alert.alert('Remove Allergen', `Remove ${a.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => onRemove(a.id) },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={TYPE.display}>Your list</Text>
      <Text style={TYPE.body}>{on === 0 ? 'Nothing is switched on, so scans have nothing to look for.' : `Every scan checks for the ${on} switched on. Tap a name to change how serious it is.`}</Text>

      {isGuest && (
        <Pressable onPress={onSignIn} accessibilityRole="button" style={styles.guest}>
          <View style={{ flex: 1 }}>
            <Text style={TYPE.item}>You're using EatSurely as a guest</Text>
            <Text style={[TYPE.small, { color: COLORS.ink }]}>Sign in to keep your list if you change phones.</Text>
          </View>
          <Icon name="right" size={20} />
        </Pressable>
      )}

      <View style={styles.add}>
        <Field placeholder="Add something else" value={newName} onChangeText={setNewName} maxLength={100} onSubmitEditing={handleAdd} returnKeyType="done" />
        {!!newName.trim() && (
          <>
            <SeverityPicker value={newSeverity} onChange={setNewSeverity} />
            <Button label="Add to list" onPress={handleAdd} />
          </>
        )}
      </View>

      {allergens.map(a => {
        const isOpen = open === a.id;
        return (
          <View key={a.id} style={styles.item}>
            <View style={styles.row}>
              <Pressable onPress={() => setOpen(isOpen ? null : a.id)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${a.name}, ${a.severity}. Change or remove`} style={styles.name}>
                <Text style={[styles.emoji, !a.enabled && { opacity: 0.45 }]} allowFontScaling={false}>{a.emoji === '⚠️' ? '🍽️' : a.emoji}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.item, !a.enabled && { color: COLORS.gray }]}>{a.name}</Text>
                  {a.enabled ? <SeverityTag severity={a.severity} /> : <Text style={TYPE.small}>Off</Text>}
                </View>
                <Icon name={isOpen ? 'up' : 'down'} size={18} color={COLORS.gray} />
              </Pressable>
              <Switch value={a.enabled} accessibilityLabel={a.name} onValueChange={() => { Haptics.selectionAsync().catch(() => {}); onToggle(a.id); }}
                trackColor={{ true: COLORS.blue, false: '#C5D0C9' }} thumbColor="#fff" />
            </View>
            {isOpen && (
              <View style={styles.open}>
                <SeverityPicker value={a.severity} onChange={s => onSetSeverity(a.id, s)} />
                <LinkButton label="Remove from list" color={TONES.danger.deep} onPress={() => confirmRemove(a)} />
              </View>
            )}
          </View>
        );
      })}

      <Text style={[TYPE.heading, { marginTop: 32 }]}>Account</Text>
      <LinkButton label={isGuest ? 'Sign in or create an account' : 'Sign out'} onPress={onLogout} />
      {!isGuest && <LinkButton label={deleting ? 'Deleting account…' : 'Delete account'} color={TONES.danger.deep} disabled={deleting} onPress={confirmDeleteAccount} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.white },
  guest:     { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.sky, borderRadius: 16, padding: 16, marginTop: 16 },
  add:       { marginTop: 16, marginBottom: 8, gap: 12 },
  item:      { borderBottomWidth: 1, borderColor: COLORS.line },
  row:       { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name:      { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 68 },
  emoji:     { fontSize: 30, width: 40, textAlign: 'center' },
  open:      { paddingBottom: 8, gap: 4 },
});
