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
  FlatList,
  Modal,
  RefreshControl,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { useTransactionRefresh } from '../../hooks/useTransactionRefresh';
import { Member, Transaction } from '../../shared/types';
import { getAllLocalMembers, upsertMembers } from '../../database/repositories/memberRepo';
import {
  saveLocalTransaction,
  getTransactionsWithFilter,
  upsertTransactions,
} from '../../database/repositories/transactionRepo';
import { runFullSync } from '../../services/sync/syncEngine';
import { apiRequest } from '../../services/api/client';
import { getDatabase } from '../../database/sqlite';
import { formatCurrency, getBusinessDate, rupeesToPaise, formatDateIndian } from '../../shared/utils';
import { generateUUID } from '../../utils/uuid';

export const DepositScreen: React.FC = () => {
  const { user, isOfflineMode } = useAuth();
  const { refreshToken, notifyTransactionChanged } = useTransactionRefresh();
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [amountRupees, setAmountRupees] = useState('');
  const [notes, setNotes] = useState('');
  const [todayDeposits, setTodayDeposits] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  // Edit Today's Deposit State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [editAmountRupees, setEditAmountRupees] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const todayBusinessDate = getBusinessDate();

  // Reload whenever refreshToken bumps (another screen made a mutation)
  useEffect(() => {
    loadInitialData();
  }, [refreshToken]);

  async function loadInitialData() {
    try {
      const [membersRes, txsRes] = await Promise.all([
        apiRequest<Member[]>('/api/members'),
        apiRequest<Transaction[]>(
          `/api/transactions?businessDate=${todayBusinessDate}&startDate=${todayBusinessDate}&endDate=${todayBusinessDate}`
        ),
      ]);

      if (membersRes.success && membersRes.data) {
        setMembers(membersRes.data);
        upsertMembers(membersRes.data).catch(() => {});
      }

      if (txsRes.success && Array.isArray(txsRes.data)) {
        const depositsToday = txsRes.data.filter((t) => t.type === 'deposit');
        setTodayDeposits(depositsToday);
        // Sync to local SQLite in background without blocking or failing the state update
        upsertTransactions(txsRes.data).catch((err) =>
          console.warn('Background upsertTransactions error:', err)
        );
        return;
      }
    } catch (e) {
      // Server unreachable, fallback to SQLite
    }

    // Fallback to SQLite
    const localMembers = await getAllLocalMembers();
    setMembers(localMembers);

    const txs = await getTransactionsWithFilter({
      type: 'deposit',
      businessDate: todayBusinessDate,
    });
    setTodayDeposits(txs);
  }

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInitialData();
    setRefreshing(false);
  };

  const openEditModal = (tx: Transaction) => {
    setEditTx(tx);
    setEditAmountRupees((tx.amountPaise / 100).toString());
    setEditNotes(tx.description || '');
    setEditModalVisible(true);
  };

  const handleSaveEditDeposit = async () => {
    if (!editTx) return;
    const amountVal = parseFloat(editAmountRupees.trim());
    if (isNaN(amountVal) || amountVal <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive deposit amount.');
      return;
    }

    setSavingEdit(true);
    const newPaise = Math.round(amountVal * 100);

    if (!isOfflineMode) {
      const res = await apiRequest(`/api/transactions/deposit/${editTx.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          amountPaise: newPaise,
          description: editNotes.trim(),
        }),
      });

      if (!res.success) {
        setSavingEdit(false);
        Alert.alert('Update Failed', res.message || 'Could not update deposit on server.');
        return;
      }
    }

    // Also update local SQLite database
    const db = await getDatabase();
    const oldPaise = editTx.amountPaise;
    const diffPaise = newPaise - oldPaise;

    await db.runAsync(
      'UPDATE transactions SET amount_paise = ?, description = ?, updated_at = ? WHERE id = ?',
      [newPaise, editNotes.trim(), new Date().toISOString(), editTx.id]
    );

    if (diffPaise !== 0) {
      await db.runAsync(
        'UPDATE members SET current_balance_paise = current_balance_paise + ?, total_deposits_paise = total_deposits_paise + ?, updated_at = ? WHERE id = ?',
        [diffPaise, diffPaise, new Date().toISOString(), editTx.memberId]
      );
    }

    setSavingEdit(false);
    setEditModalVisible(false);
    setEditTx(null);
    Alert.alert('Success', 'Deposit updated successfully and balance adjusted.');
    notifyTransactionChanged(); // ← tells all screens to reload
    await loadInitialData();
  };

  const handleSaveDeposit = async () => {
    if (!selectedMember) {
      Alert.alert('Required', 'Please select a member.');
      return;
    }

    if (selectedMember.status !== 'active') {
      Alert.alert('Restricted', 'Cannot record deposit for an inactive member.');
      return;
    }

    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive deposit amount.');
      return;
    }

    setLoading(true);

    const txId = generateUUID();
    const now = new Date().toISOString();

    const newDeposit: Transaction = {
      id: txId,
      memberId: selectedMember.id,
      type: 'deposit',
      amountPaise: paise,
      transactionDate: now,
      businessDate: todayBusinessDate,
      status: 'posted',
      description: notes.trim() || 'Daily collection deposit',
      createdBy: user!.id,
      createdByName: user!.fullName,
      deviceId: 'mobile-app',
      idempotencyKey: txId,
      createdAt: now,
      updatedAt: now,
    };

    try {
      // 1. Save directly into local SQLite database (atomic transaction with sync queue)
      await saveLocalTransaction(newDeposit);

      // 2. Refresh local list
      const updated = await getTransactionsWithFilter({
        type: 'deposit',
        startDate: todayBusinessDate,
      });
      setTodayDeposits(updated);

      // Reset form
      setAmountRupees('');
      setNotes('');
      setSelectedMember(null);
      setMemberSearch('');

      Alert.alert('Saved', `Deposit of ${formatCurrency(paise)} recorded successfully.`);

      // 3. Trigger sync in background if online and notify all screens
      notifyTransactionChanged(); // ← tells History / other screens to reload
      if (!isOfflineMode) {
        runFullSync().catch(() => {});
      }
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Could not save deposit locally.');
    } finally {
      setLoading(false);
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      m.status === 'active' &&
      (m.memberCode.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.fullName.toLowerCase().includes(memberSearch.toLowerCase()))
  );

  const totalTodayPaise = todayDeposits
    .filter((d) => d.status === 'posted')
    .reduce((sum, d) => sum + d.amountPaise, 0);

  return (
    <View style={styles.container}>
      <HeaderBar title="Record Deposit" />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Date Policy Notice */}
        <View style={styles.policyNotice}>
          <Text style={styles.policyText}>
            📅 Date: <Text style={{ fontWeight: '700' }}>{formatDateIndian(todayBusinessDate)}</Text>
            {user?.role === 'agent' ? ' (Collection entry for today)' : ''}
          </Text>
        </View>

        {/* Deposit Entry Form */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New Collection Deposit</Text>

          {/* Member Selection */}
          <Text style={styles.label}>Select Member *</Text>
          {selectedMember ? (
            <View style={styles.selectedMemberBox}>
              <View>
                <Text style={styles.selectedCode}>{selectedMember.memberCode}</Text>
                <Text style={styles.selectedName}>{selectedMember.fullName}</Text>
                <Text style={styles.selectedBalance}>
                  Current Balance: {formatCurrency(selectedMember.currentBalancePaise)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.changeMemberBtn}
                onPress={() => setSelectedMember(null)}
              >
                <Text style={styles.changeMemberText}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <TextInput
                style={styles.input}
                placeholder="Type member code or name to filter..."
                value={memberSearch}
                onChangeText={setMemberSearch}
              />
              {memberSearch.trim().length > 0 && (
                <View style={styles.dropdown}>
                  {filteredMembers.slice(0, 5).map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setSelectedMember(m);
                        setMemberSearch('');
                      }}
                    >
                      <Text style={styles.dropdownCode}>{m.memberCode}</Text>
                      <Text style={styles.dropdownName}>{m.fullName}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Amount Input */}
          <Text style={styles.label}>Deposit Amount (₹) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 500 or 1250.50"
            value={amountRupees}
            onChangeText={setAmountRupees}
            keyboardType="decimal-pad"
          />

          {/* Notes */}
          <Text style={styles.label}>Description / Notes</Text>
          <TextInput
            style={styles.input}
            placeholder="Optional receipt notes..."
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSaveDeposit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>Confirm & Post Deposit</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Today's Deposits Register */}
        <View style={styles.card}>
          <View style={styles.summaryHeader}>
            <Text style={styles.cardTitle}>Today's Deposits</Text>
            <Text style={styles.todayTotalText}>{formatCurrency(totalTodayPaise)}</Text>
          </View>

          {todayDeposits.length === 0 ? (
            <Text style={styles.emptyText}>No deposits recorded today yet</Text>
          ) : (
            todayDeposits.map((tx) => {
              const isReversed = tx.status === 'reversed';
              return (
                <View
                  key={tx.id}
                  style={[styles.depositRow, isReversed && styles.depositRowReversed]}
                >
                  <View style={styles.depositInfoLeft}>
                    <Text style={[styles.depositMember, isReversed && styles.textReversed]}>
                      {members.find((m) => m.id === tx.memberId)?.fullName || tx.memberId}
                    </Text>
                    <Text style={styles.depositMeta}>
                      {formatDateIndian(tx.businessDate)} • By: {tx.createdByName || 'You'}
                    </Text>
                    {tx.description ? (
                      <Text style={styles.depositDesc}>{tx.description}</Text>
                    ) : null}
                  </View>
                  <View style={styles.depositInfoRight}>
                    <Text
                      style={[
                        styles.depositAmount,
                        isReversed && styles.depositAmountReversed,
                      ]}
                    >
                      {formatCurrency(tx.amountPaise)}
                    </Text>
                    {isReversed ? (
                      <View style={styles.reversedBadge}>
                        <Text style={styles.reversedBadgeText}>REVERSED</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.inlineEditBtn}
                        onPress={() => openEditModal(tx)}
                      >
                        <Text style={styles.inlineEditBtnText}>✏️ Edit</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Edit Deposit Modal */}
      <Modal visible={editModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>✏️ Edit Today's Deposit</Text>
            <Text style={styles.modalSubtitle}>
              Correct the collection amount or notes. Member balance will adjust automatically.
            </Text>

            <Text style={styles.modalLabel}>Deposit Amount (₹) *</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              placeholder="e.g. 500"
              value={editAmountRupees}
              onChangeText={setEditAmountRupees}
            />

            <Text style={styles.modalLabel}>Description / Notes</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Optional notes"
              value={editNotes}
              onChangeText={setEditNotes}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditModalVisible(false)}
                disabled={savingEdit}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveEditDeposit}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Update Deposit</Text>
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
  content: {
    padding: 14,
    gap: 12,
  },
  policyNotice: {
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  policyText: {
    fontSize: 12,
    color: '#1E40AF',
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
    marginTop: 10,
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
  selectedMemberBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    padding: 12,
  },
  selectedCode: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16A34A',
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#14532D',
  },
  selectedBalance: {
    fontSize: 12,
    color: '#15803D',
    marginTop: 2,
  },
  changeMemberBtn: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  changeMemberText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '700',
  },
  dropdown: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    marginTop: 4,
  },
  dropdownItem: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownCode: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  dropdownName: {
    fontSize: 14,
    color: '#1E293B',
  },
  saveButton: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  todayTotalText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#16A34A',
  },
  depositRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  depositMember: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  depositMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  depositAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#16A34A',
  },
  depositStatus: {
    fontSize: 10,
    color: '#64748B',
  },
  depositRowReversed: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 6,
    borderRadius: 6,
    marginVertical: 2,
  },
  textReversed: {
    color: '#991B1B',
    textDecorationLine: 'line-through',
  },
  depositAmountReversed: {
    color: '#991B1B',
    textDecorationLine: 'line-through',
  },
  reversedBadge: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
  },
  reversedBadgeText: {
    color: '#991B1B',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 10,
  },
  depositInfoLeft: {
    flex: 1,
    marginRight: 10,
  },
  depositInfoRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
  },
  depositDesc: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  inlineEditBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
    marginTop: 2,
  },
  inlineEditBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 12,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 8,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelBtnText: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: '#0284C7',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
