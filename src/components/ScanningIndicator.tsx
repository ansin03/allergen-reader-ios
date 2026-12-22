import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { COLORS, OUTLINE, TYPE } from '../theme';
import { orList } from '../services/summary';

const LINES = ['86%', '94%', '72%', '90%', '64%', '88%', '52%'] as const;

/** The magnifying glass reading down a label, line by line. */
export default function ScanningIndicator({ names }: { names: string[] }) {
  const move = useRef(new Animated.Value(0)).current;
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 9000);
    const step = (toValue: number) => Animated.timing(move, { toValue, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([1, 2, 3, 4, 5, 0].map(step)));
    AccessibilityInfo.isReduceMotionEnabled().then(still => { if (!still) loop.start(); }, () => loop.start());
    return () => { clearTimeout(id); loop.stop(); };
  }, [move]);

  const track = [0, 1, 2, 3, 4, 5];
  const translateX = move.interpolate({ inputRange: track, outputRange: [-52, 52, -52, 52, -52, 52] });
  const translateY = move.interpolate({ inputRange: track, outputRange: [-78, -78, 0, 0, 72, 72] });
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.label}>
        {LINES.map((width, i) => <View key={i} style={[styles.line, { width }]} />)}
        <Animated.View style={[styles.lens, { transform: [{ translateX }, { translateY }] }]}>
          <View style={styles.handle} />
          <View style={styles.ring}><View style={styles.glass} /></View>
        </Animated.View>
      </View>
      <Text style={styles.title}>Reading the label</Text>
      <Text style={styles.text}>
        {slow ? 'Still working. Small print can take longer.' : names.length > 0 && names.length <= 4 ? `Looking for ${orList(names)}` : names.length > 0 ? `Looking for ${names.length} things you avoid` : 'This usually takes a few seconds'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:   { alignItems: 'center', padding: 24 },
  label:  { ...OUTLINE, width: 210, height: 250, borderRadius: 18, backgroundColor: COLORS.white, padding: 24, gap: 18, justifyContent: 'center' },
  line:   { height: 9, borderRadius: 5, backgroundColor: COLORS.line },
  lens:   { position: 'absolute', left: 61, top: 81, width: 84, height: 84 },
  ring:   { ...OUTLINE, width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.lens, alignItems: 'center', justifyContent: 'center' },
  glass:  { ...OUTLINE, width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(230,240,252,0.9)' },
  handle: { ...OUTLINE, position: 'absolute', left: -22, top: 78, width: 48, height: 20, borderRadius: 9, backgroundColor: COLORS.blue, transform: [{ rotate: '-45deg' }] },
  title:  { ...TYPE.title, marginTop: 36, textAlign: 'center' },
  text:   { ...TYPE.body, marginTop: 6, textAlign: 'center' },
});
