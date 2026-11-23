import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { useTransactionRefresh } from '../../hooks/useTransactionRefresh';
import { apiRequest } from '../../services/api/client';
import { getMemberById } from '../../database/repositories/memberRepo';
import { getTransactionsWithFilter } from '../../database/repositories/transactionRepo';
import { formatCurrency, formatDateIndian } from '../../shared/utils';

export const MemberDetailScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { memberId } = route.params;
  const { user, isOfflineMode } = useAuth();
  const { refreshToken } = useTransactionRefresh();
  const [member, setMember] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Edit Member Modal (Admin only)
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    loadDetails();
  }, [memberId, refreshToken]);

  async function loadDetails() {
    setLoading(true);
    if (!isOfflineMode) {
      const res = await apiRequest(`/api/members/${memberId}`);
      if (res.success && res.data) {
        setMember(res.data);
        setTransactions(res.data.recentTransactions || []);
        setLoading(false);
        return;
      }
    }

    // Fallback to SQLite
    const localMember = await getMemberById(memberId);
    if (localMember) {
      setMember(localMember);
      const localTxs = await getTransactionsWithFilter({ memberId });
      setTransactions(localTxs);
    }
    setLoading(false);
  }

  const openEditModal = () => {
    if (!member) return;
    setEditFullName(member.fullName);
    setEditPhone(member.phoneNumber);
    setEditAddress(member.address);
    setEditModalVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!editFullName.trim() || !editPhone.trim() || !editAddress.trim()) {
      Alert.alert('Validation Error', 'Full Name, Phone, and Address cannot be empty.');
      return;
    }

    setSavingEdit(true);
    const payload = {
      fullName: editFullName.trim(),
      phoneNumber: editPhone.trim(),
      address: editAddress.trim(),
    };

    const res = await apiRequest(`/api/members/${member.id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setSavingEdit(false);

    if (res.success) {
      setMember({
        ...member,
        ...payload,
      });
      setEditModalVisible(false);
      Alert.alert('Success', 'Member profile updated successfully.');
    } else {
      Alert.alert('Update Failed', res.message || 'Could not update member profile.');
    }
  };

  const toggleMemberStatus = async () => {
    if (!member) return;
    const nextStatus = member.status === 'active' ? 'inactive' : 'active';

    Alert.alert(
      'Confirm Status Change',
      `Are you sure you want to ${nextStatus === 'active' ? 'reactivate' : 'deactivate'} member ${member.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setUpdatingStatus(true);
            const res = await apiRequest(`/api/members/${member.id}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: nextStatus }),
            });
            setUpdatingStatus(false);

            if (res.success) {
              setMember({ ...member, status: nextStatus });
              Alert.alert('Updated', `Member status changed to ${nextStatus}.`);
            } else {
              Alert.alert('Update Failed', res.message || 'Could not update status.');
            }
          },
        },
      ]
    );
  };

  if (loading || !member) {
    return (
      <View style={styles.container}>
        <HeaderBar title="Member Details" />
        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HeaderBar title={member.fullName} />

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Profile Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.memberCode}>{member.memberCode}</Text>
              <Text style={styles.memberName}>{member.fullName}</Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                member.status === 'active' ? styles.activeBadge : styles.inactiveBadge,
              ]}
            >
              <Text style={styles.statusText}>{member.status.toUpperCase()}</Text>
            </View>
          </View>

          <View style={styles.infoDivider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phone Number</Text>
            <Text style={styles.infoValue}>{member.phoneNumber}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Address</Text>
            <Text style={styles.infoValue}>{member.address}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Joining Date</Text>
            <Text style={styles.infoValue}>{formatDateIndian(member.joiningDate)}</Text>
          </View>

          {user?.role === 'admin' && (
            <View style={styles.adminActionsRow}>
              <TouchableOpacity
                style={styles.editProfileButton}
                onPress={openEditModal}
              >
                <Text style={styles.editProfileButtonText}>✏️ Edit Profile</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.statusToggleButton,
                  styles.actionBtnFlex,
                  member.status === 'active' ? styles.deactivateBtn : styles.reactivateBtn,
                ]}
                onPress={toggleMemberStatus}
                disabled={updatingStatus}
              >
                <Text
                  style={[
                    styles.statusToggleText,
                    member.status !== 'active' && { color: '#15803D' },
                  ]}
                >
                  {updatingStatus
                    ? 'Updating...'
                    : member.status === 'active'
                    ? '🚫 Deactivate'
                    : '✅ Reactivate'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Ledger Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account Ledger Summary</Text>
          <View style={styles.balanceHighlight}>
            <Text style={styles.balanceHighlightLabel}>Current Balance</Text>
            <Text style={styles.balanceHighlightValue}>
              {formatCurrency(member.currentBalancePaise)}
            </Text>
          </View>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Deposits</Text>
              <Text style={styles.summaryValue}>
                {formatCurrency(member.totalDepositsPaise)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Withdrawals</Text>
              <Text style={styles.summaryValue}>
                {formatCurrency(member.totalWithdrawalsPaise)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Interest Credited</Text>
              <Text style={styles.summaryValue}>
                {formatCurrency(member.totalInterestPaise)}
              </Text>
            </View>
          </View>
        </View>

        {/* Recent Transactions List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Ledger Entries</Text>
          {transactions.length === 0 ? (
            <Text style={styles.emptyText}>No transactions recorded</Text>
          ) : (
            transactions.map((tx, idx) => (
              <View key={tx.id || idx} style={styles.txRow}>
                <View>
                  <Text style={styles.txType}>{tx.type.toUpperCase()}</Text>
                  <Text style={styles.txDate}>{formatDateIndian(tx.businessDate || tx.transactionDate)}</Text>
                  {tx.description && <Text style={styles.txDesc}>{tx.description}</Text>}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      styles.txAmount,
                      tx.type === 'deposit' || tx.type === 'interest'
                        ? styles.creditText
                        : styles.debitText,
                    ]}
                  >
                    {tx.type === 'deposit' || tx.type === 'interest' ? '+' : '-'}
                    {formatCurrency(tx.amountPaise)}
                  </Text>
                  <Text style={styles.txStatus}>{tx.status}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Edit Profile Modal (Admin only) */}
      <Modal visible={editModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Member Profile</Text>
            <Text style={styles.modalSubtitle}>Member Code: {member.memberCode} (Fixed)</Text>

            <Text style={styles.inputLabel}>Full Name *</Text>
            <TextInput
              style={styles.modalInput}
              value={editFullName}
              onChangeText={setEditFullName}
              placeholder="Enter full name"
            />

            <Text style={styles.inputLabel}>Phone Number *</Text>
            <TextInput
              style={styles.modalInput}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="10-digit mobile number"
              keyboardType="phone-pad"
            />

            <Text style={styles.inputLabel}>Address *</Text>
            <TextInput
              style={[styles.modalInput, styles.addressInput]}
              value={editAddress}
              onChangeText={setEditAddress}
              placeholder="Full address"
              multiline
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
                onPress={handleSaveEdit}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Changes</Text>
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
  scroll: {
    padding: 14,
    gap: 12,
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  memberCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  memberName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeBadge: {
    backgroundColor: '#DCFCE7',
  },
  inactiveBadge: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  infoDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  statusToggleButton: {
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deactivateBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  reactivateBtn: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  statusToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
  },
  balanceHighlight: {
    backgroundColor: '#EFF6FF',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 14,
  },
  balanceHighlightLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3B82F6',
  },
  balanceHighlightValue: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1E3A8A',
    marginTop: 4,
  },
  summaryGrid: {
    gap: 10,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  summaryLabel: {
    fontSize: 13,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  txType: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  txDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  txDesc: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  creditText: {
    color: '#16A34A',
  },
  debitText: {
    color: '#DC2626',
  },
  txStatus: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 10,
  },
  adminActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    alignItems: 'stretch',
  },
  editProfileButton: {
    flex: 1,
    backgroundColor: '#1E3A8A',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  editProfileButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  actionBtnFlex: {
    flex: 1,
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
    color: '#2563EB',
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 12,
  },
  inputLabel: {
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
  addressInput: {
    height: 60,
    textAlignVertical: 'top',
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
    backgroundColor: '#16A34A',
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
