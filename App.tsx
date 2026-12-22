import React, { useState, useEffect, useRef } from 'react';
import { View, ActivityIndicator, AppState, Image, StyleSheet, Text, Alert } from 'react-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { getToken, clearToken, allergensApi, historyApi, authApi, ApiError, cancelRequests } from './src/services/api';
import { dedupe, mergeLists, nameKey, sameList } from './src/services/lists';
import { Icon, IconName } from './src/components/Icons';
import { Button, LinkButton } from './src/components/ui';
import { COLORS, FONT, TONES, TYPE } from './src/theme';

// hasOnboarded is missing for people who signed in before it was stored; they are past setup.
interface AuthUser { name: string; email: string; hasOnboarded?: boolean; }

const USER_KEY = 'as_user';
const GUEST_KEY = 'as_guest_allergens';
// Changes not yet on the server, with the list they were made from.
interface Pending { base: Allergen[]; list: Allergen[] }
const pendingKey = (email: string) => `as_pending_allergens:${email}`;
const offerKey = (email: string) => `as_guest_offer:${email}`; // a guest's list, waiting for a yes or no
const setupKey = (email: string) => `as_setup_allergens:${email}`; // a guest's list, waiting to start a new account

async function readJson<T>(key: string): Promise<T | null> {
  try { return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null'); } catch { return null; }
}

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, IconName> = { Home: 'home', Scan: 'scan', 'Find Food': 'food', History: 'history', Settings: 'list' };

export default function App() {
  const [fontsReady, fontError] = useFonts({
    [FONT.bold]: require('./assets/fonts/Fredoka_600SemiBold.ttf'),
    [FONT.medium]: require('./assets/fonts/Fredoka_500Medium.ttf'),
  });
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" />
      <Main fontsReady={fontsReady || !!fontError} />
    </SafeAreaProvider>
  );
}

function Main({ fontsReady }: { fontsReady: boolean }) {
  const insets = useSafeAreaInsets();
  const [scanRequest,     setScanRequest]    = useState<'camera' | 'library' | null>(null);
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
  const [historyFailed,   setHistoryFailed]  = useState(false);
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

  // The last list this phone and the server agreed on.
  const agreed = useRef<Allergen[]>([]);
  // Setup is only reported as done once a list has reached the server.
  const owesOnboard = useRef(false);
  const scanNumber = useRef(0);
  const warnedFull = useRef(false);
  const allergensRef = useRef(allergens);
  allergensRef.current = allergens;

  // Unsaved changes are kept on the phone too, so closing the app can't lose them.
  // Writes are queued to keep them in order.
  const storage = useRef<Promise<unknown>>(Promise.resolve());
  const storePending = (pending: Pending | null, email = userRef.current?.email) => {
    storage.current = storage.current
      .then(() => { if (email) return pending ? AsyncStorage.setItem(pendingKey(email), JSON.stringify(pending)) : AsyncStorage.removeItem(pendingKey(email)); })
      .catch(() => {});
    return storage.current;
  };

  // Saves one change at a time. Each save first fetches the server's list and
  // merges into it, so changes made on another phone are kept. Resolves to false on failure.
  const syncAllergens = async (list: Allergen[]): Promise<boolean> => {
    pendingAllergenSync.current = list;
    storePending({ base: agreed.current, list });
    if (syncing.current) return true;
    syncing.current = true;
    const mine = session.current;
    let retries = 0;
    try {
      while (pendingAllergenSync.current) {
        const next: Allergen[] = pendingAllergenSync.current;
        const theirs = await allergensApi.get();
        const merged = mergeLists(agreed.current, next, theirs);
        if (session.current !== mine) return false;
        if (merged.length > 100) {
          // Only possible when two phones both added some. Show everything so the person can choose what to remove.
          agreed.current = theirs;
          const all = mergeLists(next, pendingAllergenSync.current ?? next, merged); // with anything changed while waiting
          pendingAllergenSync.current = all;
          storePending({ base: theirs, list: all });
          setSyncError(true);
          if (!warnedFull.current) Alert.alert('List is full', 'Together with changes from your other phone you have more than 100 allergens. Remove some in Settings to save.');
          warnedFull.current = true;
          if (!sameList(all, allergensRef.current)) setAllergens(all);
          return false;
        }
        try {
          await allergensApi.update(merged, theirs);
        } catch (err) {
          // Changed somewhere else in the last moment: fetch it and merge again.
          if (err instanceof ApiError && err.status === 409 && session.current === mine && ++retries <= 5) continue;
          throw err;
        }
        if (session.current !== mine) return false;
        agreed.current = merged;
        if (pendingAllergenSync.current === next) {
          pendingAllergenSync.current = null;
        } else {
          // Changed again while saving: carry the newer change over to the merged list.
          pendingAllergenSync.current = mergeLists(next, pendingAllergenSync.current, merged);
          storePending({ base: merged, list: pendingAllergenSync.current });
        }
        if (!sameList(merged, next)) setAllergens(shown => mergeLists(next, shown, merged));
      }
      storePending(null);
      setSyncError(false);
      warnedFull.current = false;
      if (owesOnboard.current) {
        owesOnboard.current = false;
        authApi.onboard().catch(() => {}); // if this fails, the saved list still shows setup is done
      }
      return true;
    } catch (err) {
      if (session.current !== mine) return false;
      if (err instanceof ApiError && err.status === 401) {
        await signOut();
        Alert.alert('Please sign in again', 'Your sign-in expired. Your latest allergen changes are kept on this phone and will save when you sign back in.');
      } else {
        setSyncError(true);
      }
      return false;
    } finally {
      if (session.current === mine) syncing.current = false;
    }
  };

  // Pick up changes made on another phone when the app comes back to the front.
  const refreshAllergens = useRef(async () => {});
  refreshAllergens.current = async () => {
    if (!user || isGuest || !appReady || loadFailed || showOnboarding || syncing.current || pendingAllergenSync.current) return;
    const mine = session.current;
    const theirs = await allergensApi.get().catch(() => null);
    if (!theirs || session.current !== mine || syncing.current || pendingAllergenSync.current) return;
    const base = agreed.current;
    if (sameList(base, theirs)) return;
    agreed.current = theirs;
    setAllergens(shown => mergeLists(base, shown, theirs));
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refreshAllergens.current(); });
    return () => sub.remove();
  }, []);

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
      const [theirs, stored, guest] = await Promise.all([
        allergensApi.get(),
        readJson<Pending>(pendingKey(account.email)),
        readJson<Allergen[]>(GUEST_KEY),
      ]);
      if (session.current !== mine) return;
      const pending = Array.isArray(stored?.list) && Array.isArray(stored?.base) ? stored : null;
      const list = pending ? mergeLists(pending.base, pending.list, theirs) : dedupe(theirs);
      agreed.current = theirs;
      setLoadFailed(false);

      // The flag is missing for anyone who last signed in with an older version.
      // With no list either, they may never have finished setup.
      if (account.hasOnboarded !== true && list.length === 0) {
        // Move a guest's list to this account so nobody else can be given it.
        if (guest) await AsyncStorage.setItem(setupKey(account.email), JSON.stringify(guest));
        await AsyncStorage.removeItem(GUEST_KEY);
        const start = await readJson<Allergen[]>(setupKey(account.email));
        if (session.current !== mine) return;
        setSetupAllergens(start ?? undefined);
        setShowOnboarding(true);
        return;
      }

      setAllergens(list); // may be empty: never fall back to the defaults
      if (account.hasOnboarded !== true) markOnboarded(account);
      owesOnboard.current = account.hasOnboarded === false;
      if (pending || owesOnboard.current) syncAllergens(list);
      // Move a guest's list to this account, and keep it until the question is answered.
      if (guest) await AsyncStorage.setItem(offerKey(account.email), JSON.stringify(guest));
      await AsyncStorage.removeItem(GUEST_KEY);
      const offer = await readJson<Allergen[]>(offerKey(account.email));
      if (session.current !== mine) return;
      if (offer) offerGuestList(offer, list, account.email);
      loadHistory(mine);
    } catch (err) {
      if (session.current !== mine) return;
      if (err instanceof ApiError && err.status === 401) await signOut();
      else setLoadFailed(true);
    } finally {
      if (session.current === mine || !userRef.current) setAppReady(true);
    }
  };

  const loadHistory = async (mine: number) => {
    const past = await historyApi.get().catch(() => null);
    if (session.current !== mine) return;
    setHistoryFailed(past === null);
    // A scan may have finished while this was loading.
    if (past) setHistory(now => [...now, ...past].slice(0, 50));
  };

  // Someone used the app as a guest and then signed in to an account that has its own list.
  const offerGuestList = (guest: Allergen[], account: Allergen[], email: string) => {
    const answered = () => { AsyncStorage.removeItem(offerKey(email)).catch(() => {}); };
    const missing = guest.filter(g => g.enabled && !account.some(a => a.enabled && nameKey(a.name) === nameKey(g.name)));
    if (missing.length === 0) { answered(); return; }
    Alert.alert('Add your guest allergens?', `You're now using this account's list. As a guest you also had: ${missing.map(m => m.name).join(', ')}.`, [
      { text: 'Keep account list', style: 'cancel', onPress: answered },
      { text: 'Add them', onPress: () => { answered(); setAllergens(now => mergeLists([], now, missing)); } },
    ]);
  };

  const markOnboarded = (account: AuthUser) => {
    const done = { ...account, hasOnboarded: true };
    setUser(done);
    AsyncStorage.setItem(USER_KEY, JSON.stringify(done)).catch(() => {});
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
    if (!pendingAllergenSync.current && !syncing.current && sameList(allergens, agreed.current)) return;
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
    owesOnboard.current = true;
    syncAllergens(profile.allergens);
    await storage.current; // on the phone now, so setup can't be asked for again
    markOnboarded(user);
    AsyncStorage.removeItem(setupKey(user.email)).catch(() => {});
  };

  const handleGuest = async () => {
    setSetupAllergens((await readJson<Allergen[]>(GUEST_KEY)) ?? undefined);
    setIsGuest(true);
    setShowOnboarding(true);
    setAppReady(true);
  };

  // Unsaved changes stay on the phone and are saved at the next sign-in to that account.
  const signOut = async () => {
    session.current++;
    cancelRequests();
    syncing.current = false;
    pendingAllergenSync.current = null;
    agreed.current = [];
    owesOnboard.current = false;
    await clearToken();
    await AsyncStorage.removeItem(USER_KEY);
    setUser(null);
    setIsGuest(false);
    setShowOnboarding(false);
    setAllergens(DEFAULT_ALLERGENS);
    setHistory([]);
    setHistoryFailed(false);
    setCurrentResult(null);
    setCurrentImageUri(undefined);
    setScanTab('scan');
    setScanRequest(null);
    setSyncError(false);
    setLoadFailed(false);
    setAppReady(true);
  };

  const handleLogout = async () => {
    const unsaved = pendingAllergenSync.current || (user && await readJson(pendingKey(user.email)));
    if (!unsaved) { signOut(); return; }
    Alert.alert('Changes not saved yet', 'Your latest allergen changes have not reached your account. They will stay on this phone and save the next time you sign in here.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', onPress: () => { signOut(); } },
    ]);
  };

  const handleDeleteAccount = async () => {
    const mine = session.current;
    const email = user?.email;
    await authApi.deleteAccount();
    if (email) await AsyncStorage.multiRemove([pendingKey(email), setupKey(email), offerKey(email)]);
    if (session.current !== mine) return; // someone else has signed in since
    await signOut();
    if (email) await storePending(null, email);
  };

  const handleToggle = (id: string) =>
    setAllergens(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));

  const handleSetSeverity = (id: string, severity: AllergenSeverity) =>
    setAllergens(prev => prev.map(a => a.id === id ? { ...a, severity } : a));

  const handleAdd = (typed: string, severity: AllergenSeverity) => {
    const name = typed.trim().replace(/\s+/g, ' ');
    if (allergens.length >= 100) {
      Alert.alert('List is full', 'You can have up to 100 allergens. Remove one to add another.');
      return;
    }
    if (allergens.some(a => nameKey(a.name) === nameKey(name))) {
      Alert.alert('Already exists', `"${name}" is already in your allergen list.`);
      return;
    }
    setAllergens(prev => [...prev, { id: Date.now().toString(), name, enabled: true, severity, emoji: '⚠️' }]);
  };

  const handleRemove = (id: string) => setAllergens(prev => prev.filter(a => a.id !== id));

  const handleScanStart = () => {
    const [mine, number] = [session.current, ++scanNumber.current];
    return () => session.current === mine && scanNumber.current === number;
  };

  const thisSession = session.current;
  const handleResult = (result: ScanResult, imageUri: string, isCurrent: () => boolean) => {
    if (session.current !== thisSession) return; // signed out while the scan was running
    const item: HistoryItem = { ...result, id: Date.now().toString(), profileId: 'default', imageUrl: imageUri };
    setHistory(prev => [item, ...prev].slice(0, 50));
    if (!isGuest) historyApi.add(item).catch(() => {
      // History item saved locally; server sync failed silently — not critical
      console.warn('[EatSurely] Failed to sync history item to server');
    });
    if (!isCurrent()) return; // kept in History, but something newer is on screen
    setCurrentResult(result);
    setCurrentImageUri(imageUri);
    setScanTab('result');
    navigate('Scan');
  };

  const handleViewHistoryItem = (item: HistoryItem) => {
    scanNumber.current++; // a scan still running must not replace what they opened
    setCurrentResult(item);
    setCurrentImageUri(item.imageUrl);
    setScanTab('result');
    navigate('Scan');
  };

  const handleClearHistory = () => {
    setHistory([]);
    setHistoryFailed(false);
    if (!isGuest) historyApi.clear().catch(() => {});
  };

  /** Open the scanner with the camera or library already coming up. */
  const startScan = (source: 'camera' | 'library') => {
    setCurrentResult(null);
    setCurrentImageUri(undefined);
    setScanTab('scan');
    setScanRequest(source);
    navigate('Scan');
  };

  if (!appReady || !fontsReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.blue} />
      </View>
    );
  }

  if (!user && !isGuest) return <LoginScreen onAuth={handleAuth} onGuest={handleGuest} />;
  if (loadFailed) {
    return (
      <View style={styles.loading}>
        <Image source={require('./assets/mascot.png')} style={styles.mascot} accessibilityIgnoresInvertColors />
        <Text style={[TYPE.title, styles.center]}>Couldn't load your allergens</Text>
        <Text style={[TYPE.body, styles.center]}>
          Scanning is off until your saved list loads, so nothing gets missed. Check your connection and try again.
        </Text>
        <Button label="Try again" onPress={() => { if (user) loadUserData(user); }} style={styles.blockedBtn} />
        <LinkButton label="Log out" onPress={handleLogout} />
      </View>
    );
  }
  if (showOnboarding) return <OnboardingScreen initialAllergens={setupAllergens} onComplete={handleOnboardingComplete} />;

  const banner = !isOnline || syncError;

  return (
    <ErrorBoundary>
    <NavigationContainer ref={navigationRef}>
      {banner && (
        <View style={{ paddingTop: insets.top, backgroundColor: isOnline ? TONES.warning.bg : TONES.unknown.bg }}>
          {!isOnline && <Text style={[styles.banner, styles.bannerText]}>No internet connection. You can't scan right now.</Text>}
          {syncError && (
            <View style={[styles.banner, styles.syncBanner]}>
              <Text style={[styles.bannerText, { flex: 1 }]}>Allergen changes not saved to your account</Text>
              <LinkButton label="Retry" color={COLORS.ink} onPress={async () => {
                if (pendingAllergenSync.current && !await syncAllergens(pendingAllergenSync.current)) {
                  Alert.alert('Sync Failed', 'Could not save allergen changes. Check your connection and try again.');
                }
              }} />
            </View>
          )}
        </View>
      )}

      {/* A banner already clears the notch, so the screens below it shouldn't leave room again. */}
      <SafeAreaInsetsContext.Provider value={banner ? { ...insets, top: 0 } : insets}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: COLORS.blue,
          tabBarInactiveTintColor: COLORS.gray,
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
          tabBarStyle: { height: 62 + insets.bottom, paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.line, backgroundColor: COLORS.white, elevation: 0 },
          tabBarIcon: ({ color, focused }) => <Icon name={TAB_ICONS[route.name]} color={color} size={26} width={focused ? 2.8 : 2.1} />,
        })}
      >

        <Tab.Screen name="Home">
          {() => <HomeScreen history={history} allergens={allergens} userName={user?.name} onStartScan={startScan} onViewResult={handleViewHistoryItem} />}
        </Tab.Screen>

        <Tab.Screen name="Scan">
          {() =>
            scanTab === 'result' && currentResult
              ? <ResultScreen result={currentResult} allergens={allergens} imageUri={currentImageUri} onScanAgain={() => startScan('camera')} />
              : <ScanScreen allergens={allergens} onResult={handleResult} onScanStart={handleScanStart} isOnline={isOnline}
                  request={scanRequest} onRequestHandled={() => setScanRequest(null)} />
          }
        </Tab.Screen>

        {/* Prototype: shown in development only, so unchecked data can't reach the App Store. */}
        {__DEV__ && (
          <Tab.Screen name="Find Food">
            {() => <FindFoodScreen allergens={allergens} />}
          </Tab.Screen>
        )}

        <Tab.Screen name="History">
          {() => (
            <HistoryScreen
              history={history}
              allergens={allergens}
              loadFailed={historyFailed}
              onViewItem={handleViewHistoryItem}
              onClearHistory={handleClearHistory}
              onStartScan={() => startScan('camera')}
            />
          )}
        </Tab.Screen>

        <Tab.Screen name="Settings">
          {() => (
            <SettingsScreen allergens={allergens} onToggle={handleToggle} onSetSeverity={handleSetSeverity}
              onAdd={handleAdd} onRemove={handleRemove} onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
              isGuest={isGuest}
              onSignIn={handleLogout} />
          )}
        </Tab.Screen>

      </Tab.Navigator>
      </SafeAreaInsetsContext.Provider>
    </NavigationContainer>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  loading:    { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, padding: 32, gap: 8 },
  mascot:     { width: 124, height: 140, resizeMode: 'contain', marginBottom: 12 },
  center:     { textAlign: 'center' },
  blockedBtn: { alignSelf: 'stretch', marginTop: 20 },
  banner:     { paddingHorizontal: 24, paddingVertical: 10 },
  bannerText: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: COLORS.ink },
  syncBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 0, backgroundColor: TONES.warning.bg },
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
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: COLORS.white }}>
          <Text style={[TYPE.title, { marginBottom: 8 }]}>Something went wrong</Text>
          <Text style={[TYPE.body, { textAlign: 'center' }]}>
            Please close and reopen the app. If the issue persists, contact support.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
