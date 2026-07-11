import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useBudgetStore } from '../store/budgetStore';
import { Transaction } from '../types';

/**
 * Formats a number as Indian Rupee currency with comma separators.
 * Manual implementation that doesn't rely on Intl/toLocaleString.
 * e.g. 10000 → "₹10,000", 1234567 → "₹12,34,567"
 */
function formatCurrency(value: number): string {
  const absValue = Math.abs(value);
  let intPart = Math.round(absValue).toString();

  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const remaining = intPart.slice(0, -3);
    const grouped = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    intPart = `${grouped},${lastThree}`;
  }

  return `₹${intPart}`;
}

/**
 * Formats a Date as "h:mm AM/PM" time string.
 * e.g. 10:32 AM, 2:45 PM
 */
function formatTime(date: Date): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  const displayMinutes = minutes.toString().padStart(2, '0');
  return `${displayHours}:${displayMinutes} ${ampm}`;
}

interface TransactionRowProps {
  transaction: Transaction;
  onEdit: (id: string, newAmount: number) => void;
  onDelete: (id: string) => void;
}

/**
 * A single transaction row with display mode and inline edit mode.
 */
function TransactionRow({ transaction, onEdit, onDelete }: TransactionRowProps): React.JSX.Element {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(transaction.amount.toString());

  const handleEditPress = () => {
    setEditValue(transaction.amount.toString());
    setIsEditing(true);
  };

  const handleSave = () => {
    const parsed = Number(editValue.trim());
    if (!isNaN(parsed) && parsed > 0) {
      onEdit(transaction.id, parsed);
      setIsEditing(false);
    }
  };

  const handleCancel = () => {
    setEditValue(transaction.amount.toString());
    setIsEditing(false);
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Transaction',
      `Are you sure you want to delete this ₹${transaction.amount} transaction?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDelete(transaction.id),
        },
      ],
    );
  };

  const createdAt = transaction.createdAt instanceof Date
    ? transaction.createdAt
    : new Date(transaction.createdAt);

  if (isEditing) {
    return (
      <View style={styles.row}>
        <TextInput
          style={styles.editInput}
          value={editValue}
          onChangeText={setEditValue}
          keyboardType="numeric"
          autoFocus
          accessibilityLabel="Edit transaction amount"
        />
        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          accessibilityLabel="Save edit"
          accessibilityRole="button"
        >
          <Text style={styles.saveButtonText}>✓</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={handleCancel}
          accessibilityLabel="Cancel edit"
          accessibilityRole="button"
        >
          <Text style={styles.cancelButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Text style={styles.amount}>{formatCurrency(transaction.amount)}</Text>
      <Text style={styles.time}>{formatTime(createdAt)}</Text>
      <View style={styles.actions}>
        <TouchableOpacity
          onPress={handleEditPress}
          accessibilityLabel="Edit transaction"
          accessibilityRole="button"
          style={styles.iconButton}
        >
          <Text style={styles.icon}>✏️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleDelete}
          accessibilityLabel="Delete transaction"
          accessibilityRole="button"
          style={styles.iconButton}
        >
          <Text style={styles.icon}>🗑️</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * TransactionList - Displays today's transactions with edit and delete capabilities.
 *
 * Requirements: 5.1, 5.3, 5.4, 5.5
 */
export function TransactionList(): React.JSX.Element {
  const todayTransactions = useBudgetStore((state) => state.todayTransactions);
  const editTransaction = useBudgetStore((state) => state.editTransaction);
  const deleteTransaction = useBudgetStore((state) => state.deleteTransaction);

  const handleEdit = async (id: string, newAmount: number) => {
    try {
      await editTransaction(id, newAmount);
    } catch (_error) {
      Alert.alert('Error', 'Failed to update transaction. Please try again.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTransaction(id);
    } catch (_error) {
      Alert.alert('Error', 'Failed to delete transaction. Please try again.');
    }
  };

  if (todayTransactions.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No transactions today</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={todayTransactions}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <TransactionRow
          transaction={item}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      )}
      style={styles.list}
      accessibilityLabel="Today's transactions list"
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3A',
  },
  amount: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F0F0F0',
    minWidth: 80,
  },
  time: {
    fontSize: 14,
    color: '#B0B0B0',
    flex: 1,
    marginLeft: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    padding: 8,
  },
  icon: {
    fontSize: 18,
  },
  editInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#890CBD',
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#F0F0F0',
    backgroundColor: '#2A2A2A',
    marginRight: 8,
  },
  saveButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  saveButtonText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  cancelButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FF5252',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  emptyContainer: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#B0B0B0',
  },
});

export default TransactionList;
