import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useBudgetStore } from '../store/budgetStore';
import { isValidBudgetAmount } from '../domain/validators';
import { useSmsSettingsStore } from '../sms/SmsSettingsStore';
import type { RootStackParamList } from './HomeScreen';

type SettingsScreenProps = NativeStackScreenProps<RootStackParamList, 'Settings'>;

/**
 * Formats a number with Indian comma separators and ₹ prefix.
 * Manual implementation that doesn't rely on Intl/toLocaleString.
 * e.g. 30000 → "₹30,000"
 */
function formatIndianCurrency(value: number): string {
  let intPart = Math.round(value).toString();

  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const remaining = intPart.slice(0, -3);
    const grouped = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    intPart = `${grouped},${lastThree}`;
  }

  return `₹${intPart}`;
}

/**
 * SettingsScreen - Allows the user to set/update the monthly budget.
 *
 * Requirements: 1.1, 1.2, 1.3
 */
export function SettingsScreen({ navigation }: SettingsScreenProps): React.JSX.Element {
  const monthlyBudget = useBudgetStore((state) => state.monthlyBudget);
  const setMonthlyBudget = useBudgetStore((state) => state.setMonthlyBudget);

  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Pre-fill input with current budget value if one exists
  useEffect(() => {
    if (monthlyBudget > 0) {
      setInputValue(String(monthlyBudget));
    }
  }, []);

  const handleSave = async () => {
    // Clear previous messages
    setValidationError('');
    setSuccessMessage('');

    // Validate using domain validator
    if (!isValidBudgetAmount(inputValue)) {
      setValidationError('Please enter a valid positive budget amount');
      return;
    }

    const amount = Number(inputValue.trim());

    try {
      // Persist via store (triggers daily budget recalculation internally)
      await setMonthlyBudget(amount);

      // Show brief success feedback
      setSuccessMessage('Budget saved successfully');
      setTimeout(() => {
        setSuccessMessage('');
      }, 2000);
    } catch (_error) {
      setValidationError('Failed to save. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.navigate('Home')}
          accessibilityLabel="Go back"
          accessibilityRole="button"
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Monthly Budget Section */}
      <View style={styles.content}>
        <Text style={styles.sectionLabel}>Monthly Budget</Text>

        <View style={styles.inputSection}>
          <TextInput
            style={styles.input}
            placeholder="Enter monthly budget"
            placeholderTextColor="#999"
            keyboardType="numeric"
            value={inputValue}
            onChangeText={(text) => {
              setInputValue(text);
              if (validationError) {
                setValidationError('');
              }
              if (successMessage) {
                setSuccessMessage('');
              }
            }}
            accessibilityLabel="Monthly budget amount input"
            accessibilityHint="Enter a positive numeric budget amount"
          />
          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSave}
            accessibilityLabel="Save monthly budget"
            accessibilityRole="button"
          >
            <Text style={styles.saveButtonText}>Save</Text>
          </TouchableOpacity>
        </View>

        {/* Validation Error */}
        {validationError !== '' && (
          <Text style={styles.errorText}>{validationError}</Text>
        )}

        {/* Success Message */}
        {successMessage !== '' && (
          <Text style={styles.successText}>{successMessage}</Text>
        )}

        {/* Current Budget Display */}
        {monthlyBudget > 0 && (
          <Text style={styles.currentBudget}>
            Current: {formatIndianCurrency(monthlyBudget)}
          </Text>
        )}

        {/* SMS Tracking Section */}
        <SmsSettingsSection navigation={navigation} />
      </View>
    </View>
  );
}

/**
 * SMS Settings Section — Toggle tracking, select mode, check permissions.
 */
function SmsSettingsSection({ navigation }: { navigation: any }) {
  const {
    trackingEnabled,
    processingMode,
    permissionStatus,
    setTrackingEnabled,
    setProcessingMode,
    refreshPermissionStatus,
    loadSettings,
  } = useSmsSettingsStore();

  useEffect(() => {
    loadSettings();
    refreshPermissionStatus();
  }, []);

  // Re-check permissions when app comes back to foreground (after user grants in settings)
  useEffect(() => {
    const { AppState } = require('react-native');
    const subscription = AppState.addEventListener('change', (nextState: string) => {
      if (nextState === 'active') {
        refreshPermissionStatus();
      }
    });
    return () => subscription.remove();
  }, []);

  const handleRequestPermissions = async () => {
    const { hasSmsPermission, requestSmsPermission } = require('../services/PermissionService');

    const alreadyGranted = await hasSmsPermission();

    if (alreadyGranted) {
      console.log('[Permission] Already granted, refreshing status');
      await refreshPermissionStatus();
      return;
    }

    const granted = await requestSmsPermission();
    console.log('[Permission] Final status:', granted ? 'GRANTED' : 'DENIED');
    await refreshPermissionStatus();
  };

  return (
    <View style={styles.smsSection}>
      <Text style={styles.sectionLabel}>SMS Tracking</Text>

      {/* Permission status */}
      <View style={styles.settingRow}>
        <Text style={styles.settingLabel}>Permission</Text>
        <Text style={[
          styles.statusBadge,
          permissionStatus === 'granted' ? styles.statusGranted : styles.statusDenied,
        ]}>
          {permissionStatus}
        </Text>
      </View>

      {permissionStatus !== 'granted' && (
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={handleRequestPermissions}
          accessibilityLabel="Request SMS permissions"
          accessibilityRole="button">
          <Text style={styles.permissionButtonText}>Grant SMS Permission</Text>
        </TouchableOpacity>
      )}

      {/* Tracking toggle */}
      <View style={styles.settingRow}>
        <Text style={styles.settingLabel}>SMS Auto-Tracking</Text>
        <Switch
          value={trackingEnabled}
          onValueChange={setTrackingEnabled}
          trackColor={{ false: '#3A3A3A', true: '#890CBD' }}
          thumbColor={trackingEnabled ? '#fff' : '#888'}
          accessibilityLabel="Toggle SMS tracking"
        />
      </View>

      {/* Processing mode */}
      <View style={styles.settingRow}>
        <Text style={styles.settingLabel}>Mode</Text>
        <View style={styles.modeToggle}>
          <TouchableOpacity
            style={[styles.modeButton, processingMode === 'auto' && styles.modeActive]}
            onPress={() => setProcessingMode('auto')}
            accessibilityLabel="Set auto mode"
            accessibilityRole="button">
            <Text style={styles.modeText}>Auto</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeButton, processingMode === 'confirm' && styles.modeActive]}
            onPress={() => setProcessingMode('confirm')}
            accessibilityLabel="Set confirm mode"
            accessibilityRole="button">
            <Text style={styles.modeText}>Confirm</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pending transactions link */}
      <TouchableOpacity
        style={styles.pendingLink}
        onPress={() => navigation.navigate('PendingTransactions')}
        accessibilityLabel="View pending SMS transactions"
        accessibilityRole="button">
        <Text style={styles.pendingLinkText}>View Pending Transactions →</Text>
      </TouchableOpacity>

      {/* Debug: Simulate SMS */}
      {__DEV__ && (
        <TouchableOpacity
          style={[styles.permissionButton, { backgroundColor: '#333', marginTop: 12 }]}
          onPress={async () => {
            const { DeviceEventEmitter } = require('react-native');
            const amount = (Math.floor(Math.random() * 9900) + 100).toFixed(2);
            const testSms = {
              body: `Your a/c XXXX1234 has been debited by Rs.${amount} on 25-Jul-25 for UPI txn to Swiggy. Avl Bal: Rs.12,345.67 -ICICIT`,
              sender: 'ICICIT',
              timestamp: Date.now(),
            };
            console.log('[Debug] Simulating SMS:', testSms.body);
            DeviceEventEmitter.emit('onSmsReceived', testSms);
          }}
          accessibilityLabel="Simulate test SMS"
          accessibilityRole="button">
          <Text style={styles.permissionButtonText}>🧪 Simulate Bank SMS</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1A1A',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3A',
  },
  backButton: {
    paddingRight: 12,
  },
  backButtonText: {
    fontSize: 24,
    color: '#890CBD',
  },
  headerTitle: {
    flex: 1,
    fontSize: 24,
    fontWeight: '700',
    color: '#F0F0F0',
  },
  headerSpacer: {
    width: 36,
  },
  content: {
    paddingVertical: 24,
  },
  sectionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#B0B0B0',
    marginBottom: 12,
  },
  inputSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: '#3A3A3A',
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#F0F0F0',
    backgroundColor: '#2A2A2A',
    marginRight: 12,
  },
  saveButton: {
    height: 48,
    paddingHorizontal: 24,
    backgroundColor: '#890CBD',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  errorText: {
    color: '#FF5252',
    fontSize: 14,
    marginTop: 8,
  },
  successText: {
    color: '#4CAF50',
    fontSize: 14,
    marginTop: 8,
  },
  currentBudget: {
    fontSize: 16,
    color: '#B0B0B0',
    marginTop: 20,
  },
  smsSection: {
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#3A3A3A',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  settingLabel: {
    fontSize: 15,
    color: '#D0D0D0',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: 'hidden',
  },
  statusGranted: {
    backgroundColor: '#1b5e20',
    color: '#a5d6a7',
  },
  statusDenied: {
    backgroundColor: '#4a1010',
    color: '#ef9a9a',
  },
  permissionButton: {
    backgroundColor: '#890CBD',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  permissionButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    overflow: 'hidden',
  },
  modeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  modeActive: {
    backgroundColor: '#890CBD',
  },
  modeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
  pendingLink: {
    marginTop: 16,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3A3A3A',
    borderRadius: 8,
  },
  pendingLinkText: {
    color: '#890CBD',
    fontSize: 14,
    fontWeight: '500',
  },
});

export default SettingsScreen;
