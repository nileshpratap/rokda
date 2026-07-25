import React, { useEffect, useState } from 'react';
import { StatusBar, ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { PendingTransactionsScreen } from './src/screens/PendingTransactionsScreen';
import { initializeDatabase } from './src/database/schema';
import { useBudgetStore } from './src/store/budgetStore';
import { purgeOlderThan } from './src/sms/SmsLogRepo';
import * as SmsListener from './src/sms/SmsListener';
import * as SmsLogRepo from './src/sms/SmsLogRepo';
import { useSmsSettingsStore } from './src/sms/SmsSettingsStore';
import type { RootStackParamList } from './src/screens/HomeScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

function App(): React.JSX.Element {
  const [isReady, setIsReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList>('Home');
  const refresh = useBudgetStore((state) => state.refresh);

  useEffect(() => {
    async function bootstrap() {
      await initializeDatabase();
      await refresh();
      // Purge old SMS logs (30-day retention)
      try { await purgeOlderThan(30); } catch (_) {}
      // Load SMS settings and start listener if enabled
      try {
        const smsSettings = useSmsSettingsStore.getState();
        await smsSettings.loadSettings();
        await smsSettings.refreshPermissionStatus();
        const { trackingEnabled, permissionStatus } = useSmsSettingsStore.getState();
        console.log('[App] SMS tracking:', trackingEnabled, 'permission:', permissionStatus);
        if (trackingEnabled && permissionStatus === 'granted') {
          console.log('[App] Starting SmsListener');
          SmsListener.start({
            findByHash: async (hash) => (await SmsLogRepo.findByHash(hash)) !== null,
            insertLog: SmsLogRepo.insertLog,
            addTransaction: useBudgetStore.getState().addTransaction,
            getSettings: () => useSmsSettingsStore.getState(),
            queueForConfirmation: () => {}, // Handled via pending screen polling
          });
        } else {
          console.log('[App] SmsListener NOT started — tracking:', trackingEnabled, 'perm:', permissionStatus);
        }
      } catch (e) { console.warn('[App] SMS init error:', e); }
      // Check budget after hydration to determine initial screen
      const budget = useBudgetStore.getState().monthlyBudget;
      if (budget === 0) {
        setInitialRoute('Settings');
      }
      setIsReady(true);
    }
    bootstrap();
  }, [refresh]);

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#2196F3" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar barStyle="light-content" backgroundColor="#1A1A1A" />
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="PendingTransactions" component={PendingTransactionsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
  },
});

export default App;
