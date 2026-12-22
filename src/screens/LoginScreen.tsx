import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, setToken } from '../services/api';
import { Button, Field, LinkButton, Notice, Segments } from '../components/ui';
import { COLORS, TYPE } from '../theme';

interface Props {
  onAuth: (name: string, email: string, hasOnboarded: boolean) => void;
  onGuest: () => void;
}

type Screen = 'auth' | 'forgot' | 'reset';

/** Sky and mascot on top, form underneath. */
function Page({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <View style={[styles.hero, { paddingTop: insets.top + 24 }]}>
          <Image source={require('../../assets/mascot.png')} style={styles.mascot} accessibilityIgnoresInvertColors />
          <Text style={[TYPE.display, styles.center]} accessibilityRole="header">{title}</Text>
          <Text style={[TYPE.body, styles.center, { color: COLORS.ink }]}>{subtitle}</Text>
        </View>
        <View style={[styles.form, { paddingBottom: insets.bottom + 20 }]}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function LoginScreen({ onAuth, onGuest }: Props) {
  const [mode,           setMode]           = useState<'login' | 'signup'>('login');
  const [screen,         setScreen]         = useState<Screen>('auth');
  const [name,           setName]           = useState('');
  const [email,          setEmail]          = useState('');
  const [password,       setPassword]       = useState('');
  const [retypePassword, setRetypePassword] = useState('');
  const [otp,            setOtp]            = useState('');
  const [newPassword,    setNewPassword]    = useState('');
  const [error,          setError]          = useState('');
  const [info,           setInfo]           = useState('');
  const [loading,        setLoading]        = useState(false);

  const handleSubmit = async () => {
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.'); return;
    }
    if (mode === 'signup' && password !== retypePassword) {
      setError('Passwords do not match.'); return;
    }
    setError(''); setLoading(true);
    try {
      const res = mode === 'signup'
        ? await authApi.signup(name.trim(), email.trim(), password)
        : await authApi.login(email.trim(), password);
      await setToken(res.token);
      onAuth(res.user.name, res.user.email, res.user.hasOnboarded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) { setError('Enter your email address first.'); return; }
    setError(''); setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setInfo(`A 6-digit code was sent to ${email.trim()}`);
      setScreen('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setError(''); setLoading(true);
    try {
      await authApi.resetPassword(email.trim(), otp.trim(), newPassword);
      setInfo('');
      setOtp(''); setNewPassword('');
      setScreen('auth');
      setError('');
      setInfo('Password updated! Please sign in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const go = (to: Screen) => { setScreen(to); setError(''); setInfo(''); };
  const messages = (
    <>
      {!!info && <Notice tone="safe"><Text style={styles.message}>{info}</Text></Notice>}
      {!!error && <Notice tone="danger"><Text style={styles.message} accessibilityLiveRegion="polite">{error}</Text></Notice>}
    </>
  );

  if (screen === 'reset') {
    return (
      <Page title="Set a new password" subtitle="Enter the code we sent to your email.">
        <Field placeholder="6-digit code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} textContentType="oneTimeCode" />
        <Field placeholder="New password (min 6 chars)" value={newPassword} onChangeText={setNewPassword} secureTextEntry textContentType="newPassword" />
        {messages}
        <Button label="Set new password" onPress={handleReset} busy={loading} />
        <View style={styles.links}>
          <LinkButton label="Resend code" onPress={() => go('forgot')} />
          <LinkButton label="Back to sign in" onPress={() => go('auth')} />
        </View>
      </Page>
    );
  }

  if (screen === 'forgot') {
    return (
      <Page title="Forgot your password?" subtitle="We'll email you a code to set a new one.">
        <Field placeholder="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoFocus textContentType="emailAddress" />
        {messages}
        <Button label="Send code" onPress={handleForgot} busy={loading} />
        <View style={styles.links}><LinkButton label="Back to sign in" onPress={() => go('auth')} /></View>
      </Page>
    );
  }

  const signup = mode === 'signup';
  return (
    <Page title="EatSurely" subtitle="Check food labels for the things you avoid.">
      <Segments options={[{ id: 'login', label: 'Sign in' }, { id: 'signup', label: 'Create account' }]} value={mode}
        onChange={m => { setMode(m); setError(''); setInfo(''); setRetypePassword(''); }} />
      {signup && <Field placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />}
      <Field placeholder="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" />
      <Field placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType={signup ? 'newPassword' : 'password'} />
      {signup && <Field placeholder="Retype password" value={retypePassword} onChangeText={setRetypePassword} secureTextEntry textContentType="newPassword" />}
      {messages}
      <Button label={signup ? 'Create account' : 'Sign in'} onPress={handleSubmit} busy={loading} />
      <View style={styles.links}>
        <LinkButton label="Continue without an account" color={COLORS.ink} disabled={loading} onPress={onGuest} />
        {!signup && <LinkButton label="Forgot password?" onPress={() => go('forgot')} />}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.white },
  hero:      { backgroundColor: COLORS.sky, alignItems: 'center', justifyContent: 'flex-end', flexGrow: 1, paddingHorizontal: 24, paddingBottom: 22, borderBottomWidth: 2.5, borderColor: COLORS.ink },
  mascot:    { width: 168, height: 190, resizeMode: 'contain', marginBottom: 14 },
  center:    { textAlign: 'center' },
  form:      { padding: 24, gap: 12 },
  message:   { fontSize: 15, lineHeight: 21, color: COLORS.ink, paddingTop: 2 },
  links:     { alignItems: 'center' },
});
