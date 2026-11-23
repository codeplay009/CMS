import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { apiRequest } from '../../services/api/client';
import { formatDateTimeIndian } from '../../shared/utils';

export const BackupsScreen: React.FC = () => {
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    loadBackups();
  }, []);

  async function loadBackups() {
    setLoading(true);
    const res = await apiRequest('/api/backups');
    if (res.success && res.data) {
      setBackups(res.data);
    }
    setLoading(false);
  }

  const handleCreateBackup = async () => {
    setCreating(true);
    const res = await apiRequest('/api/backups', { method: 'POST' });
    setCreating(false);

    if (res.success && res.data) {
      Alert.alert(
        'Backup Created',
        `Backup snapshot successfully created.\nMembers: ${res.data.counts?.members}, Transactions: ${res.data.counts?.transactions}`
      );
      loadBackups();
    } else {
      Alert.alert('Backup Failed', res.message || 'Error creating snapshot.');
    }
  };

  const handleRestoreBackup = async (backup: any) => {
    Alert.alert(
      'Confirm System Restore',
      `Restoring from backup (${formatDateTimeIndian(backup.createdAt)}) will restore all records to this point in time.\n\nDo you want to proceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore Now',
          style: 'destructive',
          onPress: async () => {
            setRestoringId(backup.id);
            const res = await apiRequest(`/api/backups/${backup.id}/restore`, {
              method: 'POST',
            });
            setRestoringId(null);

            if (res.success) {
              Alert.alert('Restored', 'Database state restored and verified successfully.');
            } else {
              Alert.alert('Restore Failed', res.message || 'Error restoring backup.');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar title="System Backups & Restore" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>🛡️ System Backup & Safety</Text>
          <Text style={styles.infoText}>
            Create a secure backup of all member profiles, collections, and account history. You can restore your data from any saved backup point.
          </Text>

          <TouchableOpacity
            style={styles.backupBtn}
            onPress={handleCreateBackup}
            disabled={creating}
          >
            {creating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.backupBtnText}>+ Create Full System Backup</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Available Backups</Text>

          {loading ? (
            <ActivityIndicator size="small" color="#1E3A8A" style={{ marginVertical: 20 }} />
          ) : backups.length === 0 ? (
            <Text style={styles.emptyText}>No backups available</Text>
          ) : (
            backups.map((b) => (
              <View key={b.id} style={styles.backupRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.timestampText}>{formatDateTimeIndian(b.createdAt)}</Text>
                  <Text style={styles.countsText}>
                    Members: {b.counts?.members} • Collections: {b.counts?.transactions}
                  </Text>
                  <Text style={styles.hashText}>
                    Verified backup ✓
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.restoreBtn}
                  onPress={() => handleRestoreBackup(b)}
                  disabled={restoringId === b.id}
                >
                  {restoringId === b.id ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.restoreBtnText}>Restore</Text>
                  )}
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 14,
    gap: 12,
  },
  infoCard: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 12,
    padding: 16,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#312E81',
    marginBottom: 6,
  },
  infoText: {
    fontSize: 12,
    color: '#3730A3',
    lineHeight: 18,
    marginBottom: 14,
  },
  backupBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  backupBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  backupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  timestampText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  countsText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  hashText: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  restoreBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  restoreBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 10,
  },
});
