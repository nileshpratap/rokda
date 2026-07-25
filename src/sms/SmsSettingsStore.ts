/**
 * SMS Settings Store — Zustand store for SMS tracking preferences.
 * Persists to the sms_settings SQLite table.
 */

import { create } from 'zustand';
import { NativeModules } from 'react-native';
import { getDatabase } from '../database/schema';
import { SmsSettings } from './types';

const { SmsModule } = NativeModules;

export interface SmsSettingsState extends SmsSettings {
  setTrackingEnabled: (enabled: boolean) => Promise<void>;
  setProcessingMode: (mode: 'auto' | 'confirm') => Promise<void>;
  refreshPermissionStatus: () => Promise<void>;
  loadSettings: () => Promise<void>;
}

export const useSmsSettingsStore = create<SmsSettingsState>((set) => ({
  trackingEnabled: true,
  processingMode: 'auto',
  permissionStatus: 'not_requested',

  setTrackingEnabled: async (enabled: boolean) => {
    const db = await getDatabase();

    await db.executeSql(
      `INSERT OR REPLACE INTO sms_settings (id, tracking_enabled, processing_mode, updated_at)
       VALUES (1, ?, (SELECT processing_mode FROM sms_settings WHERE id = 1), datetime('now'))`,
      [enabled ? 1 : 0],
    );

    // Notify native layer
    try {
      await SmsModule.setTrackingEnabled(enabled);
    } catch (_) {
      // Native module may not be available in tests
    }

    set({ trackingEnabled: enabled });
  },

  setProcessingMode: async (mode: 'auto' | 'confirm') => {
    const db = await getDatabase();

    await db.executeSql(
      `INSERT OR REPLACE INTO sms_settings (id, tracking_enabled, processing_mode, updated_at)
       VALUES (1, (SELECT tracking_enabled FROM sms_settings WHERE id = 1), ?, datetime('now'))`,
      [mode],
    );

    set({ processingMode: mode });
  },

  refreshPermissionStatus: async () => {
    try {
      const { hasSmsPermission } = require('../services/PermissionService');
      const granted = await hasSmsPermission();
      set({ permissionStatus: granted ? 'granted' : 'denied' });
    } catch (_) {
      set({ permissionStatus: 'not_requested' });
    }
  },

  loadSettings: async () => {
    const db = await getDatabase();

    const [results] = await db.executeSql(
      `SELECT tracking_enabled, processing_mode FROM sms_settings WHERE id = 1`,
    );

    if (results.rows.length > 0) {
      const row = results.rows.item(0);
      set({
        trackingEnabled: row.tracking_enabled === 1,
        processingMode: row.processing_mode || 'confirm',
      });
    }

    // Also check permission status
    try {
      const { hasSmsPermission } = require('../services/PermissionService');
      const granted = await hasSmsPermission();
      set({ permissionStatus: granted ? 'granted' : 'denied' });
    } catch (_) {
      // Permission check unavailable
    }
  },
}));
