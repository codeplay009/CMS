import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { apiRequest } from '../../services/api/client';
import { ArchiveMetadata } from '../../shared/types';

export const ArchivesScreen: React.FC = () => {
  const [archives, setArchives] = useState<ArchiveMetadata[]>([]);
  const [monthToArchive, setMonthToArchive] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadArchives();
  }, []);

  async function loadArchives() {
    setLoading(true);
    const res = await apiRequest<ArchiveMetadata[]>('/api/archives');
    if (res.success && res.data) {
      setArchives(res.data);
    }
    setLoading(false);
  }

  const handleCreateArchive = async () => {
    if (!monthToArchive.trim() || !/^\d{4}-\d{2}$/.test(monthToArchive.trim())) {
      Alert.alert('Validation Error', 'Please enter a valid month in YYYY-MM format.');
      return;
    }

    setSubmitting(true);
    const res = await apiRequest('/api/archives', {
      method: 'POST',
      body: JSON.stringify({ month: monthToArchive.trim() }),
    });
    setSubmitting(false);

    if (res.success && res.data) {
      Alert.alert(
        'Archive Batch Created',
        `Batch created for ${monthToArchive.trim()}.\nRecords: ${res.data.recordCount}\nStatus: Pending Admin Approval`
      );
      setMonthToArchive('');
      loadArchives();
    } else {
      Alert.alert('Archive Error', res.message || 'Could not create archive batch.');
    }
  };

  const handleApproveArchive = async (archive: ArchiveMetadata) => {
    Alert.alert(
      'Approve Long-Term Archival',
      `Are you sure you want to approve archival for ${archive.period}?\n\nThis will safely move ${archive.recordCount} records to long-term storage and clear them from active records.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve & Remove',
          onPress: async () => {
            const res = await apiRequest(`/api/archives/${archive.id}/approve`, {
              method: 'POST',
            });
            if (res.success) {
              Alert.alert('Archived', res.message || 'Archive completed.');
              loadArchives();
            } else {
              Alert.alert('Approval Failed', res.message || 'Error approving archive.');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar title="Long-Term Archives" />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Retention Policy Box */}
        <View style={styles.policyCard}>
          <Text style={styles.policyTitle}>📁 12-Month Storage Policy</Text>
          <Text style={styles.policyText}>
            The system keeps the latest 12 months of active records. Older records can be safely moved to secure long-term cloud storage to keep the app fast.
          </Text>
        </View>

        {/* Create Batch Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Archive Eligible Month</Text>
          <Text style={styles.label}>Month to Archive (YYYY-MM) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2025-01"
            value={monthToArchive}
            onChangeText={setMonthToArchive}
          />

          <TouchableOpacity
            style={styles.createBtn}
            onPress={handleCreateArchive}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.createBtnText}>Generate Archive Batch</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Existing Archives List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Archival Batches</Text>

          {loading ? (
            <ActivityIndicator size="small" color="#1E3A8A" style={{ marginVertical: 20 }} />
          ) : archives.length === 0 ? (
            <Text style={styles.emptyText}>No archival batches generated yet</Text>
          ) : (
            archives.map((a) => (
              <View key={a.id} style={styles.archiveRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.periodText}>{a.period}</Text>
                  <Text style={styles.metaText}>
                    {a.recordCount} records archived
                  </Text>
                  <View
                    style={[
                      styles.statusPill,
                      a.status === 'archived' ? styles.statusArchived : styles.statusPending,
                    ]}
                  >
                    <Text style={styles.statusPillText}>{a.status.toUpperCase()}</Text>
                  </View>
                </View>

                {a.status === 'pending_approval' && (
                  <TouchableOpacity
                    style={styles.approveBtn}
                    onPress={() => handleApproveArchive(a)}
                  >
                    <Text style={styles.approveBtnText}>Approve</Text>
                  </TouchableOpacity>
                )}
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
  policyCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    padding: 14,
  },
  policyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 4,
  },
  policyText: {
    fontSize: 12,
    color: '#15803D',
    lineHeight: 18,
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
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
  },
  createBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  archiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  periodText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  statusArchived: {
    backgroundColor: '#DCFCE7',
  },
  statusPending: {
    backgroundColor: '#FEF3C7',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  approveBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  approveBtnText: {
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
