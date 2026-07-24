import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useBudgetStore } from '../store/budgetStore';
import { isValidExpenseAmount } from '../domain/validators';
import { useMidnightRefresh } from '../store/useMidnightRefresh';
import { TransactionList } from './TransactionList';

/**
 * Navigation param list for the app's stack navigator.
 */
export type RootStackParamList = {
  Home: undefined;
  Settings: undefined;
  PendingTransactions: undefined;
};

type HomeScreenProps = NativeStackScreenProps<RootStackParamList, 'Home'>;

/**
 * Formats a number as Indian Rupee currency with comma separators.
 * Manual implementation that doesn't rely on Intl/toLocaleString (unreliable on Hermes).
 * e.g. 10000 → "₹10,000", 1234567 → "₹12,34,567"
 */
function formatCurrency(value: number): string {
  const isNegative = value < 0;
  const absValue = Math.abs(value);

  // No decimals — round to integer for display
  let intPart = Math.round(absValue).toString();

  // Indian grouping: last 3 digits, then groups of 2
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const remaining = intPart.slice(0, -3);
    const grouped = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    intPart = `${grouped},${lastThree}`;
  }

  return `${isNegative ? '-' : ''}₹${intPart}`;
}

/**
 * HomeScreen - Main app screen showing budget summary, expense input, and transaction list.
 *
 * Requirements: 2.4, 2.5, 3.1, 3.2, 4.1, 4.2, 4.3, 4.4, 4.5
 */
export function HomeScreen({ navigation }: HomeScreenProps): React.JSX.Element {
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');

  // Connect to Zustand store for reactive updates
  const dailyBudget = useBudgetStore((state) => state.dailyBudget);
  const dailyBalance = useBudgetStore((state) => state.dailyBalance);
  const netSpends = useBudgetStore((state) => state.netSpends);
  const addTransaction = useBudgetStore((state) => state.addTransaction);

  // Activate midnight detection for daily budget refresh
  useMidnightRefresh();

  const handleAddExpense = async () => {
    // Clear any previous error
    setValidationError('');

    // Validate input using domain validator
    if (!isValidExpenseAmount(inputValue)) {
      setValidationError('Please enter a valid positive amount');
      return;
    }

    const amount = Number(inputValue.trim());

    try {
      // Add transaction via store
      await addTransaction(amount);
      // Clear input on success (Req 4.4)
      setInputValue('');
    } catch (_error) {
      setValidationError('Failed to save. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Rokda</Text>
      </View>

      {/* Summary Section */}
      <View style={styles.summarySection}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Daily Budget</Text>
          <Text style={styles.summaryValue}>{formatCurrency(dailyBudget)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Daily Balance</Text>
          <Text style={styles.summaryValue}>{formatCurrency(dailyBalance)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Net Spends (month)</Text>
          <Text style={styles.summaryValue}>{formatCurrency(netSpends)}</Text>
        </View>
      </View>

      {/* Expense Input Section */}
      <View style={styles.inputSection}>
        <TextInput
          style={styles.input}
          placeholder="Enter amount"
          placeholderTextColor="#999"
          keyboardType="numeric"
          value={inputValue}
          onChangeText={(text) => {
            setInputValue(text);
            // Clear validation error when user starts typing
            if (validationError) {
              setValidationError('');
            }
          }}
          accessibilityLabel="Expense amount input"
          accessibilityHint="Enter a positive numeric expense amount"
        />
        <TouchableOpacity
          style={styles.addButton}
          onPress={handleAddExpense}
          accessibilityLabel="Add expense"
          accessibilityRole="button"
        >
          <Text style={styles.addButtonText}>↑</Text>
        </TouchableOpacity>
      </View>

      {/* Validation Error */}
      {validationError !== '' && (
        <Text style={styles.errorText}>{validationError}</Text>
      )}

      {/* Transaction List */}
      <View style={styles.transactionSection}>
        <Text style={styles.transactionHeader}>Today's Transactions</Text>
        <TransactionList />
      </View>

      {/* Settings Navigation */}
      <TouchableOpacity
        style={styles.settingsButton}
        onPress={() => navigation.navigate('Settings')}
        accessibilityLabel="Open settings"
        accessibilityRole="button"
      >
        <Text style={styles.settingsButtonText}>⚙️ Settings</Text>
      </TouchableOpacity>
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
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3A',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#F0F0F0',
  },
  summarySection: {
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3A',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 16,
    color: '#B0B0B0',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#F0F0F0',
  },
  inputSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3A',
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
  addButton: {
    height: 48,
    width: 48,
    backgroundColor: '#890CBD',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  errorText: {
    color: '#FF5252',
    fontSize: 14,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  transactionSection: {
    flex: 1,
    paddingVertical: 16,
  },
  transactionHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: '#B0B0B0',
    marginBottom: 12,
  },
  settingsButton: {
    paddingVertical: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#3A3A3A',
  },
  settingsButtonText: {
    fontSize: 16,
    color: '#890CBD',
  },
});

export default HomeScreen;
