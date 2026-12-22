import React, { useState, useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet, Text, Alert, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

const navigationRef = createNavigationContainerRef<any>();

function navigate(name: string) {
  if (navigationRef.isReady()) navigationRef.navigate(name);
}

import LoginScreen from './src/screens/LoginScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import HomeScreen from './src/screens/HomeScreen';
import ScanScreen from './src/screens/ScanScreen';
import ResultScreen from './src/screens/ResultScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import FindFoodScreen from './src/screens/FindFoodScreen';

import { Allergen, AllergenSeverity, HistoryItem, ScanResult, Profile } from './src/types';
import { DEFAULT_ALLERGENS } from './src/constants';
import { getToken, clearToken, allergensApi, historyApi, authApi, ApiError } from './src/services/api';

// hasOnboarded is missing for people who signed in before it was stored; they are past setup.
interface AuthUser { name: string; email: string; hasOnboarded?: boolean; }

const USER_KEY = 'as_user';
const GUEST_KEY = 'as_guest_allergens';
const pendingKey = (email: string) => `as_pending_allergens:${email}`; // a list not yet on the server

async function readJson<T>(key: string): Promise<T | null> {
  try { return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null'); } catch { return null; }
}

const Tab = createBottomTabNavigator();

export default function App() {
  const [user,            setUser]           = useState<AuthUser | null>(null);
  const [isGuest,         setIsGuest]        = useState(false);
  const [appReady,        setAppReady]       = useState(false);
  const [showOnboarding,  setShowOnboarding] = useState(false);
  const [allergens,       setAllergens]      = useState<Allergen[]>(DEFAULT_ALLERGENS);
  const [history,         setHistory]        = useState<HistoryItem[]>([]);
  const [currentResult,   setCurrentResult]  = useState<ScanResult | null>(null);
  const [currentImageUri, setCurrentImageUri]= useState<string | undefined>(undefined);
  const [scanTab,         setScanTab]        = useState<'scan' | 'result'>('scan');
  const [isOnline,        setIsOnline]       = useState(true);
  const [syncError,       setSyncError]      = useState(false);
  const [setupAllergens,  setSetupAllergens] = useState<Allergen[] | undefined>(undefined);
  // True when the user's saved allergens could not be loaded. The app is blocked
  // while this is set: scanning against the defaults could miss their allergens.
  const [loadFailed,      setLoadFailed]     = useState(false);

  // Pending allergen sync retry ref
  const pendingAllergenSync = useRef<Allergen[] | null>(null);

  const syncing = useRef(false);
  // Goes up at every sign-out, so work started by one user can't land on the next.
  const session = useRef(0);
  const userRef = useRef<AuthUser | null>(null);
  userRef.current = user;

  // Unsaved changes are kept on the phone too, so closing the app can't lose them.
  // Writes are queued to keep them in order.
  const storage = useRef<Promise<unknown>>(Promise.resolve());
  const storePending = (list: Allergen[] | null, email = userRef.current?.email) => {
    storage.current = storage.current
      .then(() => { if (email) return list ? AsyncStorage.setItem(pendingKey(email), JSON.stringify(list)) : AsyncStorage.removeItem(pendingKey(email)); })
      .catch(() => {});
    return storage.current;
  };

  // Saves one list at a time and always finishes with the newest, so quick
  // changes can't reach the server out of order. Resolves to false on failure.
  const syncAllergens = async (list: Allergen[]): Promise<boolean> => {
    pendingAllergenSync.current = list;
    storePending(list);
    if (syncing.current) return true;
    syncing.current = true;
    const mine = session.current;
    try {
      while (pendingAllergenSync.current) {
        const next: Allergen[] = pendingAllergenSync.current;
        await allergensApi.update(next);
        if (session.current !== mine) return false;
        if (pendingAllergenSync.current === next) pendingAllergenSync.current = null;
      }
      storePending(null);
      setSyncError(false);
      return true;
    } catch {
      if (session.current === mine) setSyncError(true);
      return false;
    } finally {
      if (session.current === mine) syncing.current = false;
    }
  };

  // ── Offline detection ────────────────────────────────────────────────────────
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      // isInternetReachable is null until the first check finishes: that is "unknown", not "offline".
      const online = !!state.isConnected && state.isInternetReachable !== false;
      setIsOnline(online);
      if (online && pendingAllergenSync.current) syncAllergens(pendingAllergenSync.current);
    });
    return unsubscribe;
  }, []);

  // ── Load saved allergens and history ─────────────────────────────────────────
  const loadUserData = async (account: AuthUser) => {
    const mine = session.current;
    setAppReady(false);
    try {
      const [saved, pending] = await Promise.all([
        allergensApi.get(),
        readJson<Allergen[]>(pendingKey(account.email)),
      ]);
      if (session.current !== mine) return;
      const unsaved = Array.isArray(pending) ? pending : null;
      const list = unsaved ?? saved;
      setLoadFailed(false);
      if (account.hasOnboarded === false && list.length === 0) {
        setSetupAllergens((await readJson<Allergen[]>(GUEST_KEY)) ?? undefined);
        setShowOnboarding(true);
        return;
      }
      setAllergens(list); // may be empty: never fall back to the defaults
      if (account.hasOnboarded === false) finishOnboarding(account); // has a list, so setup was done
      if (unsaved) syncAllergens(unsaved);
      const savedHistory = await historyApi.get().catch(() => []);
      if (session.current === mine) setHistory(savedHistory);
    } catch (err) {
      if (session.current !== mine) return;
      if (err instanceof ApiError && err.status === 401) await signOut(true); // session expired
      else setLoadFailed(true);
    } finally {
      if (session.current === mine || !userRef.current) setAppReady(true);
    }
  };

  const finishOnboarding = (account: AuthUser) => {
    const done = { ...account, hasOnboarded: true };
    setUser(done);
    AsyncStorage.setItem(USER_KEY, JSON.stringify(done)).catch(() => {});
    // If this fails, a saved list still tells the next sign-in that setup is done.
    authApi.onboard().catch(() => {});
  };

  // ── Restore session on launch ────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const token = await getToken();
      const stored = await readJson<AuthUser>(USER_KEY);
      if (!token || !stored?.email) { setAppReady(true); return; }
      setUser(stored);
      await loadUserData(stored);
    })();
  }, []);

  // ── Sync allergens to server on change ──────────────────────────────────────
  useEffect(() => {
    if (showOnboarding || loadFailed || !appReady) return;
    if (isGuest) { AsyncStorage.setItem(GUEST_KEY, JSON.stringify(allergens)).catch(() => {}); return; }
    if (!user) return;
    syncAllergens(allergens);
  }, [allergens]);

  const handleAuth = async (name: string, email: string, hasOnboarded: boolean) => {
    const u = { name, email, hasOnboarded };
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
    await loadUserData(u);
  };

  const handleOnboardingComplete = async (profile: Profile) => {
    setAllergens(profile.allergens);
    setShowOnboarding(false);
    if (isGuest || !user) {
      AsyncStorage.setItem(GUEST_KEY, JSON.stringify(profile.allergens)).catch(() => {});
      return;
    }
    // Setup counts as done only once the list is on the phone or the server.
    const saving = syncAllergens(profile.allergens);
    await storage.current;
    finishOnboarding(user);
    if (await saving) AsyncStorage.removeItem(GUEST_KEY).catch(() => {});
  };

  const handleGuest = async () => {
    setSetupAllergens((await readJson<Allergen[]>(GUEST_KEY)) ?? undefined);
    setIsGuest(true);
    setShowOnboarding(true);
    setAppReady(true);
  };

  const signOut = async (keepUnsaved: boolean) => {
    session.current++;
    syncing.current = false;
    pendingAllergenSync.current = null;
    if (!keepUnsaved) storePending(null);
    await clearToken();
    await AsyncStorage.removeItem(USER_KEY);
    setUser(null);
    setIsGuest(false);
    setShowOnboarding(false);
    setAllergens(DEFAULT_ALLERGENS);
    setHistory([]);
    setCurrentResult(null);
    setCurrentImageUri(undefined);
    setScanTab('scan');
    setSyncError(false);
    setLoadFailed(false);
    setAppReady(true);
  };

  const handleLogout = () => {
    if (!pendingAllergenSync.current) { signOut(false); return; }
    Alert.alert('Changes not saved', 'Your latest allergen changes have not reached your account yet. If you sign out now, they will be lost.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out anyway', style: 'destructive', onPress: () => { signOut(false); } },
    ]);
  };

  const handleDeleteAccount = async () => {
    await authApi.deleteAccount();
    await signOut(false);
  };

  const handleToggle = (id: string) =>
    setAllergens(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));

  const handleAdd = (name: string, severity: AllergenSeverity) => {
    if (allergens.some(a => a.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Already exists', `"${name}" is already in your allergen list.`);
      return;
    }
    setAllergens(prev => [...prev, { id: Date.now().toString(), name, enabled: true, severity, emoji: '⚠️' }]);
  };

  const handleRemove = (id: string) => setAllergens(prev => prev.filter(a => a.id !== id));

  const thisSession = session.current;
  const handleResult = (result: ScanResult, imageUri?: string) => {
    if (session.current !== thisSession) return; // signed out while the scan was running
    const item: HistoryItem = { ...result, id: Date.now().toString(), profileId: 'default', imageUrl: imageUri };
    setHistory(prev => [item, ...prev].slice(0, 50));
    if (!isGuest) historyApi.add(item).catch(() => {
      // History item saved locally; server sync failed silently — not critical
      console.warn('[EatSurely] Failed to sync history item to server');
    });
    setCurrentResult(result);
    setCurrentImageUri(imageUri);
    setScanTab('result');
    navigate('Scan');
  };

  const handleViewHistoryItem = (item: HistoryItem) => {
    setCurrentResult(item);
    setCurrentImageUri(item.imageUrl);
    setScanTab('result');
    navigate('Scan');
  };

  const handleClearHistory = () => {
    setHistory([]);
    if (!isGuest) historyApi.clear().catch(() => {});
  };

  if (!appReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#6D28D9" />
      </View>
    );
  }

  if (!user && !isGuest) return <LoginScreen onAuth={handleAuth} onGuest={handleGuest} />;
  if (loadFailed) {
    return (
      <View style={[styles.loading, { padding: 32 }]}>
        <Text style={styles.blockedTitle}>Couldn't load your allergens</Text>
        <Text style={styles.blockedText}>
          Scanning is off until your saved list loads, so nothing gets missed. Check your connection and try again.
        </Text>
        <TouchableOpacity style={styles.blockedBtn} onPress={() => user && loadUserData(user)}>
          <Text style={styles.syncRetryText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.blockedText}>Log out</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (showOnboarding) return <OnboardingScreen initialAllergens={setupAllergens} onComplete={handleOnboardingComplete} />;

  return (
    <ErrorBoundary>
    <NavigationContainer ref={navigationRef}>
      {/* ── Offline banner ── */}
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText}>No internet connection — scanning unavailable</Text>
        </View>
      )}

      {/* ── Sync error banner ── */}
      {syncError && (
        <View style={styles.syncErrorBanner}>
          <Text style={styles.syncErrorText}>Allergen changes not saved to server</Text>
          <TouchableOpacity onPress={async () => {
            if (pendingAllergenSync.current && !await syncAllergens(pendingAllergenSync.current)) {
              Alert.alert('Sync Failed', 'Could not save allergen changes. Check your connection and try again.');
            }
          }}>
            <Text style={styles.syncRetryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#6D28D9',
          tabBarInactiveTintColor: '#9CA3AF',
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
          tabBarStyle: {
            paddingBottom: 4,
            height: 88,
            borderTopWidth: 0,
            backgroundColor: '#fff',
            shadowColor: '#4C1D95',
            shadowOpacity: 0.12,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: -4 },
            elevation: 16,
          },
        }}
      >

        <Tab.Screen name="Home" options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>🏠</Text> }}>
          {() => (
            <HomeScreen
              history={history}
              allergens={allergens}
              userName={user?.name}
              onStartScan={() => { setScanTab('scan'); }}
              onViewResult={handleViewHistoryItem}
              onGoToSettings={() => {}}
            />
          )}
        </Tab.Screen>

        <Tab.Screen name="Scan" options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>📷</Text> }}>
          {() =>
            scanTab === 'result' && currentResult
              ? <ResultScreen result={currentResult} allergens={allergens} imageUri={currentImageUri} onScanAgain={() => { setCurrentResult(null); setCurrentImageUri(undefined); setScanTab('scan'); }} />
              : <ScanScreen allergens={allergens} onResult={handleResult} isOnline={isOnline} />
          }
        </Tab.Screen>

        {/* Prototype: shown in development only, so unchecked data can't reach the App Store. */}
        {__DEV__ && (
          <Tab.Screen name="Find Food" options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>🍔</Text> }}>
            {() => <FindFoodScreen allergens={allergens} />}
          </Tab.Screen>
        )}

        <Tab.Screen name="History" options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>🕐</Text> }}>
          {() => (
            <HistoryScreen
              history={history}
              allergens={allergens}
              onViewItem={handleViewHistoryItem}
              onClearHistory={handleClearHistory}
              onStartScan={() => { setScanTab('scan'); }}
            />
          )}
        </Tab.Screen>

        <Tab.Screen name="Settings" options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>⚙️</Text> }}>
          {() => (
            <SettingsScreen allergens={allergens} onToggle={handleToggle}
              onAdd={handleAdd} onRemove={handleRemove} onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
              isGuest={isGuest}
              onSignIn={handleLogout} />
          )}
        </Tab.Screen>

      </Tab.Navigator>
    </NavigationContainer>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  loading:          { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  blockedTitle:     { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 8, textAlign: 'center' },
  blockedText:      { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 20 },
  blockedBtn:       { backgroundColor: '#6D28D9', borderRadius: 14, paddingVertical: 14, paddingRight: 36, paddingLeft: 24, marginVertical: 20 },
  offlineBanner:    { backgroundColor: '#1e293b', paddingVertical: 8, paddingHorizontal: 16, alignItems: 'center' },
  offlineText:      { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  syncErrorBanner:  { backgroundColor: '#7c2d12', paddingVertical: 8, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  syncErrorText:    { color: '#fed7aa', fontSize: 12, fontWeight: '600', flex: 1 },
  syncRetryText:    { color: '#fff', fontSize: 12, fontWeight: '800', paddingLeft: 12 },
});

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#F9FAFB' }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 8 }}>Something went wrong</Text>
          <Text style={{ fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 20 }}>
            Please close and reopen the app. If the issue persists, contact support.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
