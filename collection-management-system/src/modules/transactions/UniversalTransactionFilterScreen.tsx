import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { Transaction, Member } from '../../shared/types';
import { getAllLocalMembers } from '../../database/repositories/memberRepo';
import { getTransactionsWithFilter } from '../../database/repositories/transactionRepo';
import { apiRequest } from '../../services/api/client';
import { getDatabase } from '../../database/sqlite';
import {
  exportTransactionsToCSV,
  exportTransactionsToExcel,
  exportTransactionsToPDF,
} from '../../services/exports/exportService';
import { formatCurrency, getBusinessDate, formatDateIndian } from '../../shared/utils';
import { useTransactionRefresh } from '../../hooks/useTransactionRefresh';

export const UniversalTransactionFilterScreen: React.FC = () => {
  const { user, isOfflineMode } = useAuth();
  const { refreshToken, notifyTransactionChanged } = useTransactionRefresh();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const currentMonth = getBusinessDate().substring(0, 7);
  const [startMonth, setStartMonth] = useState(currentMonth);
  const [endMonth, setEndMonth] = useState(currentMonth);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedType, setSelectedType] = useState('');

  // Edit Deposit Modal
  // - Agent: today's deposits only (no reason required)
  // - Admin: any deposit date (reason required for past deposits)
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [editAmountRupees, setEditAmountRupees] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editIsPast, setEditIsPast] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    loadMembers();
    applyFilter();
  }, []);

  // Auto-reload if another screen (e.g. DepositScreen) made a mutation
  useEffect(() => {
    if (refreshToken > 0) applyFilter();
  }, [refreshToken]);

  async function loadMembers() {
    const list = await getAllLocalMembers();
    setMembers(list);
  }

  async function applyFilter() {
    setLoading(true);

    const startDate = `${startMonth}-01`;
    // compute last day of end month
    const [y, m] = endMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const endDate = `${endMonth}-${String(lastDay).padStart(2, '0')}`;

    if (!isOfflineMode) {
      const queryParams = new URLSearchParams({
        startDate,
        endDate,
        ...(selectedMemberId ? { memberId: selectedMemberId } : {}),
        ...(selectedType ? { type: selectedType } : {}),
      });

      const res = await apiRequest<Transaction[]>(`/api/transactions?${queryParams.toString()}`);
      if (res.success && res.data) {
        setTransactions(res.data);
        setLoading(false);
        return;
      }
    }

    // Local SQLite fallback
    const local = await getTransactionsWithFilter({
      startDate,
      endDate,
      memberId: selectedMemberId || undefined,
      type: selectedType || undefined,
    });
    setTransactions(local);
    setLoading(false);
  }

  const handleExportCSV = async () => {
    if (transactions.length === 0) {
      Alert.alert('No Data', 'No transactions found for the selected filter.');
      return;
    }
    setExporting(true);
    try {
      await exportTransactionsToCSV(
        transactions,
        `cms_transactions_${startMonth}_to_${endMonth}.csv`
      );
    } catch (e: any) {
      Alert.alert('Export Error', e?.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = async () => {
    if (transactions.length === 0) {
      Alert.alert('No Data', 'No transactions found for the selected filter.');
      return;
    }
    setExporting(true);
    try {
      await exportTransactionsToExcel(
        transactions,
        `cms_transactions_${startMonth}_to_${endMonth}.xlsx`
      );
    } catch (e: any) {
      Alert.alert('Export Error', e?.message || 'Failed to export Excel.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = async () => {
    if (transactions.length === 0) {
      Alert.alert('No Data', 'No transactions found for the selected filter.');
      return;
    }
    setExporting(true);
    try {
      await exportTransactionsToPDF(
        transactions,
        `${startMonth} to ${endMonth}`,
        `cms_transactions_${startMonth}_to_${endMonth}.pdf`
      );
    } catch (e: any) {
      Alert.alert('Export Error', e?.message || 'Failed to generate PDF.');
    } finally {
      setExporting(false);
    }
  };

  const openEditModal = (tx: Transaction, isPast: boolean = false) => {
    setEditTx(tx);
    setEditAmountRupees((tx.amountPaise / 100).toString());
    setEditDescription(tx.description || '');
    setEditIsPast(isPast);
    setEditReason(tx.editReason || '');
    setEditModalVisible(true);
  };

  const handleSaveEditDeposit = async () => {
    if (!editTx) return;
    const amountVal = parseFloat(editAmountRupees.trim());
    if (isNaN(amountVal) || amountVal <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive amount.');
      return;
    }

    if (editIsPast && (!editReason.trim() || editReason.trim().length < 3)) {
      Alert.alert('Reason Required', 'Please enter a reason for correcting this past deposit (minimum 3 characters).');
      return;
    }

    setSavingEdit(true);
    const amountPaise = Math.round(amountVal * 100);

    if (!isOfflineMode) {
      const res = await apiRequest(`/api/transactions/deposit/${editTx.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          amountPaise,
          description: editDescription.trim(),
          editReason: editReason.trim() || undefined,
        }),
      });

      if (!res.success) {
        setSavingEdit(false);
        Alert.alert('Update Failed', res.message || 'Could not update deposit on server.');
        return;
      }
    }

    try {
      const db = await getDatabase();
      const oldPaise = editTx.amountPaise;
      const diffPaise = amountPaise - oldPaise;
      const now = new Date().toISOString();

      await db.runAsync(
        'UPDATE transactions SET amount_paise = ?, description = ?, updated_at = ?, edit_reason = ? WHERE id = ?',
        [amountPaise, editDescription.trim(), now, editReason.trim() || null, editTx.id]
      );
      if (diffPaise !== 0) {
        await db.runAsync(
          'UPDATE members SET current_balance_paise = current_balance_paise + ?, total_deposits_paise = total_deposits_paise + ?, updated_at = ? WHERE id = ?',
          [diffPaise, diffPaise, now, editTx.memberId]
        );
      }
    } catch (e) {
      console.error('Local SQLite update error', e);
    }

    setSavingEdit(false);
    Alert.alert('Updated', 'Deposit amount updated successfully and balance adjusted.');
    setEditModalVisible(false);
    setEditTx(null);
    notifyTransactionChanged();
    applyFilter();
  };

  const totalPaise = transactions.reduce((sum, t) => sum + t.amountPaise, 0);

  const renderItem = ({ item }: { item: Transaction }) => {
    const member = members.find((m) => m.id === item.memberId);
    const todayDate = getBusinessDate();
    const txDate = item.businessDate || item.transactionDate?.substring(0, 10);
    const isToday = txDate === todayDate;
    const isPast = !isToday;
    const canEditDeposit =
      item.type === 'deposit' &&
      item.status === 'posted' &&
      (user?.role === 'admin' || isToday);

    return (
      <View style={styles.txCard}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.txMemberName}>
              {member ? `${member.memberCode} - ${member.fullName}` : item.memberId}
            </Text>
            <Text style={styles.txDate}>{formatDateIndian(item.businessDate || item.transactionDate)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text
              style={[
                styles.txAmount,
                item.type === 'deposit' || item.type === 'interest'
                  ? styles.creditAmount
                  : styles.debitAmount,
              ]}
            >
              {item.type === 'deposit' || item.type === 'interest' ? '+' : '-'}
              {formatCurrency(item.amountPaise)}
            </Text>
            <View style={[styles.statusBadge, item.status === 'reversed' && styles.reversedBadge]}>
              <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
            </View>
          </View>
        </View>

        <View style={styles.cardBottom}>
          <Text style={styles.txTypeTag}>{item.type.toUpperCase()}</Text>
          {item.description ? <Text style={styles.txDesc}>{item.description}</Text> : null}
          {item.editReason ? (
            <View style={styles.editReasonBadge}>
              <Text style={styles.editReasonText}>✏️ Corrected: {item.editReason}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actionRow}>
          {canEditDeposit && (
            <TouchableOpacity
              style={styles.editDepositBtn}
              onPress={() => openEditModal(item, isPast)}
            >
              <Text style={styles.editDepositBtnText}>
                ✏️ Edit {user?.role === 'admin' && isPast ? 'Past' : "Today's"} Deposit
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar title="Universal Transaction History" />

      {/* Filter Header Box */}
      <View style={styles.filterCard}>
        <Text style={styles.filterTitle}>Date-Range & Criteria Filters</Text>

        <View style={styles.filterRow}>
          <View style={styles.filterCol}>
            <Text style={styles.filterLabel}>Start Month</Text>
            <TextInput
              style={styles.filterInput}
              value={startMonth}
              onChangeText={setStartMonth}
              placeholder="YYYY-MM"
            />
          </View>

          <View style={styles.filterCol}>
            <Text style={styles.filterLabel}>End Month</Text>
            <TextInput
              style={styles.filterInput}
              value={endMonth}
              onChangeText={setEndMonth}
              placeholder="YYYY-MM"
            />
          </View>
        </View>

        {/* Type Filter Buttons */}
        <View style={styles.typeSelector}>
          {['', 'deposit', 'withdrawal', 'interest', 'reversal'].map((typeKey) => (
            <TouchableOpacity
              key={typeKey}
              style={[
                styles.typePill,
                selectedType === typeKey && styles.typePillSelected,
              ]}
              onPress={() => setSelectedType(typeKey)}
            >
              <Text
                style={[
                  styles.typePillText,
                  selectedType === typeKey && styles.typePillTextSelected,
                ]}
              >
                {typeKey ? typeKey.toUpperCase() : 'ALL'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.applyBtn} onPress={applyFilter}>
          <Text style={styles.applyBtnText}>Apply Filter</Text>
        </TouchableOpacity>
      </View>

      {/* Admin Exports Bar */}
      {user?.role === 'admin' && (
        <View style={styles.exportBar}>
          <TouchableOpacity style={styles.exportPill} onPress={handleExportCSV} disabled={exporting}>
            <Text style={styles.exportPillText}>📄 CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.exportPill} onPress={handleExportExcel} disabled={exporting}>
            <Text style={styles.exportPillText}>📊 Excel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.exportPill} onPress={handleExportPDF} disabled={exporting}>
            {exporting ? (
              <ActivityIndicator size="small" color="#1E3A8A" />
            ) : (
              <Text style={styles.exportPillText}>📑 PDF</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Summary Header */}
      <View style={styles.summaryBar}>
        <Text style={styles.summaryCount}>{transactions.length} Transactions</Text>
        <Text style={styles.summaryTotal}>Total: {formatCurrency(totalPaise)}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No transactions found for selected filters</Text>
            </View>
          }
        />
      )}

      {/* Edit Deposit Modal (Today for Agents, Past & Today for Admin) */}
      <Modal visible={editModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editIsPast ? '✏️ Correct Past Deposit (Admin)' : "✏️ Edit Today's Deposit"}
            </Text>
            <Text style={styles.editSubtitle}>
              {editIsPast
                ? 'Update deposit amount and record a reason for administrative correction. Balance will adjust automatically.'
                : "On-the-spot correction for today's entry. Balance will adjust automatically."}
            </Text>

            <Text style={styles.modalLabel}>Deposit Amount (₹) *</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              placeholder="e.g. 500"
              value={editAmountRupees}
              onChangeText={setEditAmountRupees}
            />

            <Text style={styles.modalLabel}>Notes / Description</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Optional description"
              value={editDescription}
              onChangeText={setEditDescription}
            />

            <Text style={styles.modalLabel}>
              Reason for Correction {editIsPast ? '*' : '(Optional)'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder={editIsPast ? 'e.g. Corrected entry typo by Admin' : 'e.g. Typo in amount'}
              value={editReason}
              onChangeText={setEditReason}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditModalVisible(false)}
                disabled={savingEdit}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalConfirmBtn, styles.saveEditBtn]}
                onPress={handleSaveEditDeposit}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalConfirmText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterCol: {
    flex: 1,
  },
  filterLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 4,
  },
  filterInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: '#F8FAFC',
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  typePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  typePillSelected: {
    backgroundColor: '#1E3A8A',
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  typePillTextSelected: {
    color: '#FFFFFF',
  },
  applyBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  exportBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#EEF2FF',
    borderBottomWidth: 1,
    borderBottomColor: '#C7D2FE',
  },
  exportPill: {
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
  },
  exportPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F1F5F9',
  },
  summaryCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  summaryTotal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  listContent: {
    padding: 12,
    gap: 10,
  },
  txCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  txMemberName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  txDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  creditAmount: {
    color: '#16A34A',
  },
  debitAmount: {
    color: '#DC2626',
  },
  statusBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  reversedBadge: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#475569',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  txTypeTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  txDesc: {
    fontSize: 12,
    color: '#64748B',
    flex: 1,
  },
  emptyContainer: {
    marginTop: 60,
    alignItems: 'center',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalWarning: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
    lineHeight: 16,
  },
  targetTxDetails: {
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 6,
    marginVertical: 12,
  },
  targetTxText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 18,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    color: '#64748B',
    fontWeight: '600',
  },
  modalConfirmBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  editDepositBtn: {
    backgroundColor: '#0284C7',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  editDepositBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  saveEditBtn: {
    backgroundColor: '#16A34A',
  },
  editSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
  },
  editReasonBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  editReasonText: {
    color: '#92400E',
    fontSize: 11,
    fontWeight: '600',
  },
});
