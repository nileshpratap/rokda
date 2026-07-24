/**
 * Pending Transactions Screen — Shows SMS-extracted transactions awaiting user confirmation.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
} from 'react-native';
import { useBudgetStore } from '../store/budgetStore';
import * as SmsLogRepo from '../sms/SmsLogRepo';
import { SmsLogEntry } from '../sms/types';
import { theme } from '../theme';

interface PendingItem extends SmsLogEntry {
  isEditing: boolean;
  editAmount: string;
  editDescription: string;
}

export function PendingTransactionsScreen() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const addTransaction = useBudgetStore(s => s.addTransaction);

  const loadPending = useCallback(async () => {
    try {
      const pending = await SmsLogRepo.getPending();
      setItems(
        pending.map(entry => ({
          ...entry,
          isEditing: false,
          editAmount: entry.extractedAmount?.toString() || '',
          editDescription: '',
        })),
      );
    } catch (err) {
      console.warn('Failed to load pending transactions:', err);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleConfirm = async (item: PendingItem) => {
    if (!item.extractedAmount) return;

    try {
      const description = item.processingComment?.replace(/^.*?:\s*/, '') || 'SMS Transaction';
      await addTransaction(item.extractedAmount, description);
      await SmsLogRepo.updateStatus(item.id, 'parsed', {
        processingComment: 'User confirmed',
      });
      setItems(prev => prev.filter(i => i.id !== item.id));
    } catch (err) {
      Alert.alert('Error', 'Failed to create transaction');
    }
  };

  const handleEdit = (item: PendingItem) => {
    setItems(prev =>
      prev.map(i =>
        i.id === item.id
          ? { ...i, isEditing: true, editAmount: i.extractedAmount?.toString() || '' }
          : i,
      ),
    );
  };

  const handleSaveEdit = async (item: PendingItem) => {
    const amount = parseFloat(item.editAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Please enter a valid amount');
      return;
    }

    try {
      const description = item.editDescription || 'SMS Transaction (edited)';
      await addTransaction(amount, description);
      await SmsLogRepo.updateStatus(item.id, 'parsed', {
        extractedAmount: amount,
        processingComment: `User edited: ${amount}`,
      });
      setItems(prev => prev.filter(i => i.id !== item.id));
    } catch (err) {
      Alert.alert('Error', 'Failed to create transaction');
    }
  };

  const handleDismiss = async (item: PendingItem) => {
    try {
      await SmsLogRepo.updateStatus(item.id, 'ignored', {
        processingComment: 'User dismissed',
      });
      setItems(prev => prev.filter(i => i.id !== item.id));
    } catch (err) {
      Alert.alert('Error', 'Failed to dismiss');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadPending();
    setRefreshing(false);
  };

  const renderItem = ({ item }: { item: PendingItem }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.amount}>₹{item.extractedAmount?.toFixed(2) || '?'}</Text>
        <Text style={styles.confidence}>
          {((item.confidence || 0) * 100).toFixed(0)}% conf
        </Text>
      </View>

      <Text style={styles.sender}>{item.sender}</Text>
      <Text style={styles.body} numberOfLines={2}>{item.messageBody}</Text>

      {item.isEditing ? (
        <View style={styles.editSection}>
          <TextInput
            style={styles.input}
            value={item.editAmount}
            onChangeText={text =>
              setItems(prev =>
                prev.map(i => (i.id === item.id ? { ...i, editAmount: text } : i)),
              )
            }
            keyboardType="numeric"
            placeholder="Amount"
          />
          <TextInput
            style={styles.input}
            value={item.editDescription}
            onChangeText={text =>
              setItems(prev =>
                prev.map(i => (i.id === item.id ? { ...i, editDescription: text } : i)),
              )
            }
            placeholder="Description (optional)"
          />
          <TouchableOpacity
            style={[styles.button, styles.confirmButton]}
            onPress={() => handleSaveEdit(item)}>
            <Text style={styles.buttonText}>Save</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.button, styles.confirmButton]}
            onPress={() => handleConfirm(item)}
            accessibilityLabel="Confirm transaction"
            accessibilityRole="button">
            <Text style={styles.buttonText}>✓ Confirm</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={() => handleEdit(item)}
            accessibilityLabel="Edit transaction"
            accessibilityRole="button">
            <Text style={styles.buttonText}>✎ Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.dismissButton]}
            onPress={() => handleDismiss(item)}
            accessibilityLabel="Dismiss transaction"
            accessibilityRole="button">
            <Text style={styles.buttonText}>✕ Skip</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Pending SMS Transactions</Text>
      {items.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No pending transactions</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={item => item.id}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 16 },
  title: { fontSize: 20, fontWeight: '600', color: '#fff', marginBottom: 16 },
  list: { paddingBottom: 20 },
  card: {
    backgroundColor: '#1e1e1e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  amount: { fontSize: 24, fontWeight: '700', color: '#4caf50' },
  confidence: { fontSize: 12, color: '#888' },
  sender: { fontSize: 12, color: '#aaa', marginBottom: 4 },
  body: { fontSize: 13, color: '#ccc', marginBottom: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  button: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  confirmButton: { backgroundColor: '#2e7d32' },
  editButton: { backgroundColor: '#455a64' },
  dismissButton: { backgroundColor: '#b71c1c' },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  editSection: { gap: 8 },
  input: {
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    padding: 10,
    color: '#fff',
    fontSize: 14,
  },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#666', fontSize: 16 },
});
