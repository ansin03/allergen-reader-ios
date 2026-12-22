import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet,
  Alert, ScrollView, Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import { Allergen, ScanResult } from '../types';
import { analyzeApi } from '../services/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { Button } from '../components/ui';
import { Icon } from '../components/Icons';
import ScanningIndicator from '../components/ScanningIndicator';
import { COLORS, TYPE } from '../theme';

interface Props {
  allergens: Allergen[];
  onResult: (result: ScanResult, imageUri: string, isCurrent: () => boolean) => void;
  isOnline?: boolean;
  /** Called when a scan starts. The function it returns says whether that scan is still the one on screen. */
  onScanStart: () => () => boolean;
  /** Set when another screen asked for a scan, so the camera or library opens without a second tap. */
  request: 'camera' | 'library' | null;
  onRequestHandled: () => void;
}

export default function ScanScreen({ allergens, onResult, onScanStart, request, onRequestHandled, isOnline = true }: Props) {
  const [loading,    setLoading]    = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();

  const activeNames = allergens.filter(a => a.enabled).map(a => a.name);

  const compressImage = async (uri: string): Promise<string> => {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1500 } }],
      { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  };

  const analyzeImage = async (uri: string) => {
    setPreviewUri(null);
    setLoading(true);
    const isCurrent = onScanStart();
    try {
      const extension = uri.split('?')[0].split('.').pop()?.toLowerCase();
      if (!extension || !['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp'].includes(extension)) {
        Alert.alert('Unsupported File', 'Please use a JPG, PNG, or HEIC image.');
        return;
      }
      const fileInfo = await FileSystem.getInfoAsync(uri);
      const MAX_BYTES = 15 * 1024 * 1024;
      if (fileInfo.exists && (fileInfo as any).size > MAX_BYTES) {
        Alert.alert('Image Too Large', 'The image is over 15MB. Please take a new photo at normal camera settings.');
        return;
      }
      const compressedUri = await compressImage(uri);
      const base64 = await FileSystem.readAsStringAsync(compressedUri, { encoding: 'base64' as any });
      const result = await analyzeApi.analyze(base64, activeNames);
      if (result.ingredientsVisible === false) {
        if (!isCurrent()) return;
        const messages: Record<string, string> = {
          blurry:     'The image is too blurry to read safely. Please retake a clearer, in-focus photo of the ingredient list.',
          incomplete: 'The ingredient list appears cut off. Please retake to capture the full list.',
          not_found:  'No ingredient list found. Please photograph the back or side of the packaging where ingredients are listed.',
        };
        const msg = result.unverified
          ? 'Something on this label was flagged, but we could not match it to your allergens. Do not treat this product as safe. Read the label yourself, or try another photo.'
          : messages[result.imageIssue ?? 'not_found'] ?? messages['not_found'];
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        Alert.alert(result.unverified ? 'Could Not Confirm This Is Safe' : 'Cannot Read Label', msg, [{ text: 'Retake', onPress: () => {} }]);
        return;
      }
      onResult({ ...result, checkedAllergens: activeNames }, uri, isCurrent);
    } catch (err) {
      if (!isCurrent()) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Analysis Error', `${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const warnIfNoAllergens = () =>
    activeNames.length === 0
      ? new Promise<boolean>(resolve =>
          Alert.alert(
            'No allergens enabled',
            'You have no allergens turned on. Results may not flag anything. Continue anyway?',
            [{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
             { text: 'Continue', onPress: () => resolve(true) }],
          ))
      : Promise.resolve(true);

  const MIN_DIMENSION = 640;

  const takePhoto = async () => {
    if (!isOnline) { Alert.alert('No Connection', 'An internet connection is required to analyse labels.'); return; }
    if (!await warnIfNoAllergens()) return;
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) { Alert.alert('Camera permission required'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.6, allowsEditing: false });
    if (!result.canceled && result.assets[0]?.uri) {
      const { width, height } = result.assets[0];
      if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
        Alert.alert('Image Too Small', `The image is ${width}×${height}px. Please move closer to the label and retake.`);
        return;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setPreviewUri(result.assets[0].uri);
    }
  };

  const pickImage = async () => {
    if (!isOnline) { Alert.alert('No Connection', 'An internet connection is required to analyse labels.'); return; }
    if (!await warnIfNoAllergens()) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled && result.assets[0]?.uri) {
      const { width, height } = result.assets[0];
      if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
        const proceed = await new Promise<boolean>(resolve =>
          Alert.alert(
            'Low Resolution Image',
            `This image is ${width}×${height}px which may be too small to read accurately. Results might be incomplete.`,
            [{ text: 'Choose Different', style: 'cancel', onPress: () => resolve(false) },
             { text: 'Use Anyway', onPress: () => resolve(true) }],
          )
        );
        if (!proceed) return;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setPreviewUri(result.assets[0].uri);
    }
  };

  useEffect(() => {
    if (!request) return;
    onRequestHandled();
    if (loading) return; // a scan is already running, so show that one
    setPreviewUri(null);
    if (request === 'camera') takePhoto(); else pickImage();
  }, [request]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ScanningIndicator names={activeNames} />
      </View>
    );
  }

  if (previewUri) {
    return (
      <View style={[styles.preview, { paddingTop: insets.top + 16 }]}>
        {focused && <StatusBar style="light" />}
        <Text style={[TYPE.title, { color: COLORS.white }]}>Can you read every word?</Text>
        <Text style={[TYPE.body, { color: '#D5E0D9' }]}>If you can't, the app probably can't either.</Text>
        <Image source={{ uri: previewUri }} style={styles.previewImage} resizeMode="contain" accessibilityLabel="Your photo of the label" />
        <Button label="Looks good, check it" onPress={() => analyzeImage(previewUri)} />
        <Button label="Use a different photo" kind="secondary" onPress={() => setPreviewUri(null)} style={{ marginTop: 14 }} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 10 }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={TYPE.display}>Scan a label</Text>
        <Text style={TYPE.body}>Find the ingredient list. It's usually on the back or side.</Text>

        {/* What a good photo looks like */}
        <View style={styles.frame} accessible accessibilityLabel="Example of a good photo: the whole ingredient list, straight and in focus">
          <View style={[styles.corner, styles.tl]} /><View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} /><View style={[styles.corner, styles.br]} />
          <Text style={styles.sample}><Text style={{ fontWeight: '800' }}>Ingredients:</Text> oats, honey, almonds, sunflower oil, salt.{'\n'}<Text style={{ fontWeight: '800' }}>Contains:</Text> tree nuts. May contain milk.</Text>
        </View>

        {['Get the whole list, including "may contain"', 'Fill the frame and hold steady', 'Use good light, with no glare'].map(tip => (
          <View key={tip} style={styles.tip}>
            <Icon name="check" size={22} color={COLORS.blue} width={3} />
            <Text style={styles.tipText}>{tip}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Button label="Take photo" icon="camera" onPress={takePhoto} disabled={loading} />
        <Button label="Choose from library" icon="photo" kind="secondary" onPress={pickImage} disabled={loading} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.white },
  content:      { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 16 },
  center:       { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.sky },
  frame:        { backgroundColor: COLORS.sky, borderRadius: 20, paddingVertical: 34, paddingHorizontal: 28, marginTop: 20, marginBottom: 18 },
  sample:       { fontSize: 16, lineHeight: 23, color: COLORS.ink, backgroundColor: COLORS.white, padding: 14 },
  corner:       { position: 'absolute', width: 26, height: 26, borderColor: COLORS.ink },
  tl:           { top: 14, left: 12, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  tr:           { top: 14, right: 12, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bl:           { bottom: 14, left: 12, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  br:           { bottom: 14, right: 12, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  tip:          { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  tipText:      { ...TYPE.body, color: COLORS.ink, flex: 1 },
  actions:      { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 14, gap: 12 },
  preview:      { flex: 1, backgroundColor: COLORS.ink, paddingHorizontal: 24, paddingBottom: 14 },
  previewImage: { width: '100%', flex: 1, borderRadius: 16, marginVertical: 16 },
});
