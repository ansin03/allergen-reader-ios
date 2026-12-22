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

interface AuthUser { name: string; email: string; }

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
  const [viewingHistory,  setViewingHistory] = useState(false);
  // True when the user's saved allergens could not be loaded. The app is blocked
  // while this is set: scanning against the defaults could miss their allergens.
  const [loadFailed,      setLoadFailed]     = useState(false);

  // Pending allergen sync retry ref
  const pendingAllergenSync = useRef<Allergen[] | null>(null);

  const syncing = useRef(false);

  // Saves one list at a time and always finishes with the newest, so quick
  // changes can't reach the server out of order. Resolves to false on failure.
  const syncAllergens = async (list: Allergen[]): Promise<boolean> => {
    pendingAllergenSync.current = list;
    if (syncing.current) return true;
    syncing.current = true;
    try {
      while (pendingAllergenSync.current) {
        const next: Allergen[] = pendingAllergenSync.current;
        await allergensApi.update(next);
        if (pendingAllergenSync.current === next) pendingAllergenSync.current = null;
      }
      setSyncError(false);
      return true;
    } catch {
      if (pendingAllergenSync.current) setSyncError(true); // null means the user logged out meanwhile
      return false;
    } finally {
      syncing.current = false;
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
  const loadUserData = async () => {
    setAppReady(false);
    try {
      const savedAllergens = await allergensApi.get();
      setAllergens(savedAllergens); // may be empty: never fall back to the defaults
      setLoadFailed(false);
      setHistory(await historyApi.get().catch(() => []));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await handleLogout(); // session expired
      } else {
        setLoadFailed(true);
      }
    } finally {
      setAppReady(true);
    }
  };

  // ── Restore session on launch ────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) { setAppReady(true); return; }
      const stored = await AsyncStorage.getItem('as_user');
      if (stored) { try { setUser(JSON.parse(stored)); } catch {} }
      await loadUserData();
    })();
  }, []);

  // ── Sync allergens to server on change ──────────────────────────────────────
  useEffect(() => {
    if (!user || isGuest || showOnboarding || loadFailed || !appReady) return;
    syncAllergens(allergens);
  }, [allergens]);

  const handleAuth = async (name: string, email: string, hasOnboarded: boolean) => {
    const u = { name, email };
    await AsyncStorage.setItem('as_user', JSON.stringify(u));
    setUser(u);
    if (!hasOnboarded) { setShowOnboarding(true); setAppReady(true); return; }
    await loadUserData();
  };

  const handleOnboardingComplete = async (profile: Profile) => {
    setAllergens(profile.allergens);
    if (!isGuest) {
      try {
        await allergensApi.update(profile.allergens);
        await authApi.onboard();
      } catch {
        // Keep the list and show the "not saved" banner so it can be retried.
        pendingAllergenSync.current = profile.allergens;
        setSyncError(true);
      }
    }
    setShowOnboarding(false);
  };

  const handleGuest = () => {
    setIsGuest(true);
    setShowOnboarding(true);
    setAppReady(true);
  };

  const handleLogout = async () => {
    await clearToken();
    await AsyncStorage.removeItem('as_user');
    setUser(null);
    setIsGuest(false);
    setShowOnboarding(false);
    setAllergens(DEFAULT_ALLERGENS);
    setHistory([]);
    setCurrentResult(null);
    setSyncError(false);
    setLoadFailed(false);
    pendingAllergenSync.current = null;
  };

  const handleDeleteAccount = async () => {
    await authApi.deleteAccount();
    await handleLogout();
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

  const handleResult = (result: ScanResult, imageUri?: string) => {
    const item: HistoryItem = { ...result, id: Date.now().toString(), profileId: 'default', imageUrl: imageUri };
    setHistory(prev => [item, ...prev].slice(0, 50));
    if (!isGuest) historyApi.add(item).catch(() => {
      // History item saved locally; server sync failed silently — not critical
      console.warn('[EatSurely] Failed to sync history item to server');
    });
    setCurrentResult(result);
    setViewingHistory(false);
    setCurrentImageUri(imageUri);
    setScanTab('result');
    navigate('Scan');
  };

  const handleViewHistoryItem = (item: HistoryItem) => {
    setCurrentResult(item);
    setViewingHistory(true);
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
        <TouchableOpacity style={styles.blockedBtn} onPress={loadUserData}>
          <Text style={styles.syncRetryText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.blockedText}>Log out</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (showOnboarding) return <OnboardingScreen onComplete={handleOnboardingComplete} />;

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
      {isOnline && syncError && (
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
              ? <ResultScreen result={currentResult} allergens={allergens} imageUri={currentImageUri} fromHistory={viewingHistory} onScanAgain={() => { setCurrentResult(null); setCurrentImageUri(undefined); setScanTab('scan'); }} />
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
