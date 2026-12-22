import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { AllergenSeverity } from '../types';
import { SEVERITY_CONFIG } from '../constants';
import { COLORS, FONT, OUTLINE, Tone, TONES, TYPE } from '../theme';
import { Icon, IconName, StatusIcon } from './Icons';

const DEPTH = 4;

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A chunky button that physically presses down. */
export function Button({ label, onPress, kind = 'primary', icon, disabled, busy, style }: ButtonProps) {
  const color = kind === 'primary' ? COLORS.white : COLORS.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }} style={[styles.buttonWell, disabled && { opacity: 0.4 }, style]}>
      {({ pressed }) => (
        <View style={[styles.button, { backgroundColor: kind === 'primary' ? COLORS.blue : COLORS.white, transform: [{ translateY: pressed ? 0 : -DEPTH }] }]}>
          {busy ? <ActivityIndicator color={color} /> : (
            <>
              {icon && <Icon name={icon} color={color} width={2.4} />}
              <Text style={[styles.buttonText, { color }]}>{label}</Text>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}

export function LinkButton({ label, onPress, color = COLORS.blue, disabled, style }: { label: string; onPress: () => void; color?: string; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" hitSlop={6}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.5 }, style]}>
      <Text style={[styles.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput placeholderTextColor="#667A6E" accessibilityLabel={props.placeholder} {...props}
      onFocus={e => { setFocused(true); props.onFocus?.(e); }} onBlur={e => { setFocused(false); props.onBlur?.(e); }}
      style={[styles.field, focused && { borderColor: COLORS.blue }, props.style]} />
  );
}

/** Pick one of a few options. */
export function Segments<T extends string>({ options, value, onChange, colors }: {
  options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; colors?: (id: T) => { bg: string; text: string };
}) {
  return (
    <View style={styles.segments}>
      {options.map(o => {
        const on = o.id === value, c = colors?.(o.id) ?? { bg: COLORS.white, text: COLORS.ink };
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: c.bg, borderColor: COLORS.ink }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.segmentText, on && { color: c.text, fontWeight: '700' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const LEVELS: AllergenSeverity[] = ['fatal', 'intolerance', 'mild'];
export function SeverityPicker({ value, onChange }: { value: AllergenSeverity; onChange: (s: AllergenSeverity) => void }) {
  return (
    <Segments options={LEVELS.map(id => ({ id, label: SEVERITY_CONFIG[id].label }))} value={value} onChange={onChange}
      colors={id => ({ bg: SEVERITY_CONFIG[id].color, text: SEVERITY_CONFIG[id].textColor })} />
  );
}

export function SeverityTag({ severity }: { severity: AllergenSeverity }) {
  const c = SEVERITY_CONFIG[severity];
  return <Text style={[styles.tag, { backgroundColor: c.color, color: c.textColor }]}>{c.label}</Text>;
}

export function Notice({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <View style={[styles.notice, { backgroundColor: TONES[tone].soft }]}>
      <StatusIcon tone={tone} size={26} />
      <View style={{ flex: 1, gap: 8 }}>{children}</View>
    </View>
  );
}

/** A photo of the label. Photos stay on the phone that took them, so show the result shape when there isn't one here. */
export function Thumb({ uri, tone }: { uri?: string; tone: Tone }) {
  const [failed, setFailed] = useState<string>();
  if (!uri || failed === uri) return <View style={styles.thumbIcon}><StatusIcon tone={tone} size={40} /></View>;
  return (
    <View>
      <Image source={{ uri }} style={styles.thumb} onError={() => setFailed(uri)} />
      <View style={styles.thumbBadge}><StatusIcon tone={tone} size={24} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  buttonWell:  { backgroundColor: COLORS.ink, borderRadius: 18, marginTop: DEPTH },
  button:      { ...OUTLINE, minHeight: 58, borderRadius: 18, paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText:  { fontFamily: FONT.bold, fontSize: 19, flexShrink: 1, textAlign: 'center' },
  link:        { minHeight: 44, justifyContent: 'center' },
  linkText:    { fontSize: 16, fontWeight: '600' },
  field:       { borderWidth: 2, borderColor: '#8FA096', borderRadius: 14, minHeight: 52, paddingHorizontal: 14, fontSize: 17, color: COLORS.ink, backgroundColor: COLORS.white },
  segments:    { flexDirection: 'row', backgroundColor: COLORS.mist, borderRadius: 14, padding: 3 },
  segment:     { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderWidth: 2, borderColor: 'transparent' },
  segmentText: { fontSize: 15, fontWeight: '500', color: COLORS.gray },
  tag:         { ...TYPE.small, fontWeight: '600', borderRadius: 7, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 1, alignSelf: 'flex-start' },
  notice:      { flexDirection: 'row', gap: 12, borderRadius: 14, padding: 14 },
  thumb:       { width: 52, height: 52, borderRadius: 12, backgroundColor: COLORS.mist },
  thumbIcon:   { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  thumbBadge:  { position: 'absolute', right: -7, bottom: -7 },
});
