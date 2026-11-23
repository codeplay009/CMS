import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { useTransactionRefresh } from '../../hooks/useTransactionRefresh';
import { apiRequest } from '../../services/api/client';
import { runFullSync } from '../../services/sync/syncEngine';
import { getPendingCount, getTransactionsWithFilter } from '../../database/repositories/transactionRepo';
import { formatCurrency, getBusinessDate, formatDateIndian } from '../../shared/utils';

export const DashboardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, isOfflineMode } = useAuth();
  const { refreshToken } = useTransactionRefresh();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const [dashboardData, setDashboardData] = useState<{
    totalCollectionPaise: number;
    depositCount: number;
    totalWithdrawalsPaise?: number;
    withdrawalCount?: number;
    netCashPaise?: number;
    agentCollections: any[];
    memberCollections: any[];
  }>({
    totalCollectionPaise: 0,
    depositCount: 0,
    totalWithdrawalsPaise: 0,
    withdrawalCount: 0,
    netCashPaise: 0,
    agentCollections: [],
    memberCollections: [],
  });

  const today = getBusinessDate();

  useEffect(() => {
    loadDashboard();
  }, []);

  // Auto-reload when any screen mutates a transaction
  useEffect(() => {
    if (refreshToken > 0) loadDashboard();
  }, [refreshToken]);

  async function loadDashboard() {
    setLoading(true);
    await updatePendingCount();

    if (!isOfflineMode) {
      const res = await apiRequest(`/api/collections/daily?date=${today}`);
      if (res.success && res.data) {
        setDashboardData(res.data);
        setLoading(false);
        return;
      }
    }

    // Fallback to local SQLite transactions if offline or failed
    try {
      const localTxs = await getTransactionsWithFilter({ startDate: today });
      let deposits = 0;
      let depCount = 0;
      let withdrawals = 0;
      let withCount = 0;

      for (const t of localTxs) {
        if (t.type === 'deposit') {
          deposits += t.amountPaise;
          depCount++;
        } else if (t.type === 'withdrawal') {
          withdrawals += t.amountPaise;
          withCount++;
        }
      }

      setDashboardData({
        totalCollectionPaise: deposits,
        depositCount: depCount,
        totalWithdrawalsPaise: user?.role === 'admin' ? withdrawals : undefined,
        withdrawalCount: user?.role === 'admin' ? withCount : undefined,
        netCashPaise: user?.role === 'admin' ? deposits - withdrawals : undefined,
        agentCollections: [],
        memberCollections: [],
      });
    } catch (e) {
      console.error('Local dashboard calc error', e);
    } finally {
      setLoading(false);
    }
  }

  async function updatePendingCount() {
    const count = await getPendingCount();
    setPendingCount(count);
  }

  async function handleSync() {
    setIsSyncing(true);
    await runFullSync();
    await updatePendingCount();
    await loadDashboard();
    setIsSyncing(false);
  }

  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Daily Collection Dashboard"
        onSyncPress={handleSync}
        isSyncing={isSyncing}
        pendingCount={pendingCount}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.dateBanner}>
          <Text style={styles.dateBannerText}>Date: {formatDateIndian(today)}</Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Primary Metrics Grid */}
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, styles.depositCard]}>
                <Text style={styles.metricLabel}>Total Collection (Deposits)</Text>
                <Text style={styles.metricValue}>
                  {formatCurrency(dashboardData.totalCollectionPaise)}
                </Text>
                <Text style={styles.metricSub}>
                  {dashboardData.depositCount} collections today
                </Text>
              </View>

              {user?.role === 'admin' && (
                <>
                  <View style={[styles.metricCard, styles.withdrawalCard]}>
                    <Text style={styles.metricLabel}>Total Withdrawals</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(dashboardData.totalWithdrawalsPaise || 0)}
                    </Text>
                    <Text style={styles.metricSub}>
                      {dashboardData.withdrawalCount || 0} payout requests
                    </Text>
                  </View>

                  <View style={[styles.metricCard, styles.netCard]}>
                    <Text style={styles.metricLabel}>Net Cash Position</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(dashboardData.netCashPaise || 0)}
                    </Text>
                    <Text style={styles.metricSub}>Deposits - Withdrawals</Text>
                  </View>
                </>
              )}
            </View>

            {/* Quick Actions */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Quick Actions</Text>
            </View>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => navigation.navigate('Deposits')}
              >
                <Text style={styles.actionButtonText}>+ Record Deposit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.secondaryAction]}
                onPress={() => navigation.navigate('Members')}
              >
                <Text style={styles.secondaryActionText}>Member Directory</Text>
              </TouchableOpacity>
            </View>

            {/* Admin Agent Breakdown */}
            {user?.role === 'admin' && dashboardData.agentCollections?.length > 0 && (
              <View style={styles.breakdownSection}>
                <Text style={styles.sectionTitle}>Agent Performance</Text>
                {dashboardData.agentCollections.map((a, i) => (
                  <View key={i} style={styles.breakdownRow}>
                    <Text style={styles.breakdownName}>{a.agentName}</Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.breakdownAmount}>{formatCurrency(a.totalPaise)}</Text>
                      <Text style={styles.breakdownCount}>{a.count} entries</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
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
    padding: 16,
    paddingBottom: 40,
  },
  dateBanner: {
    backgroundColor: '#EEF2FF',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  dateBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3730A3',
  },
  metricsGrid: {
    gap: 12,
  },
  metricCard: {
    borderRadius: 12,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  depositCard: {
    backgroundColor: '#ECFDF5',
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  withdrawalCard: {
    backgroundColor: '#FEF2F2',
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
  },
  netCard: {
    backgroundColor: '#EFF6FF',
    borderLeftWidth: 4,
    borderLeftColor: '#2563EB',
  },
  metricLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  sectionHeader: {
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryAction: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  secondaryActionText: {
    color: '#1E293B',
    fontWeight: '700',
    fontSize: 14,
  },
  breakdownSection: {
    marginTop: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  breakdownName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  breakdownAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  breakdownCount: {
    fontSize: 11,
    color: '#64748B',
  },
});
