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
import { useAuth } from '../../hooks/useAuth';
import { Member } from '../../shared/types';
import { getAllLocalMembers } from '../../database/repositories/memberRepo';
import { apiRequest } from '../../services/api/client';
import { formatCurrency, rupeesToPaise } from '../../shared/utils';

export const WithdrawalScreen: React.FC = () => {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [amountRupees, setAmountRupees] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadMembers();
  }, []);

  async function loadMembers() {
    const list = await getAllLocalMembers();
    setMembers(list);
  }

  const handleWithdrawal = async () => {
    if (!selectedMember) {
      Alert.alert('Required', 'Please select a member.');
      return;
    }

    if (selectedMember.status !== 'active') {
      Alert.alert('Restricted', 'Cannot process withdrawal for an inactive member.');
      return;
    }

    const requestedPaise = rupeesToPaise(amountRupees);
    if (requestedPaise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive withdrawal amount.');
      return;
    }

    // Available balance validation
    if (requestedPaise > selectedMember.currentBalancePaise) {
      Alert.alert(
        'Insufficient Balance',
        `Available Balance: ${formatCurrency(selectedMember.currentBalancePaise)}\nRequested: ${formatCurrency(requestedPaise)}`
      );
      return;
    }

    Alert.alert(
      'Confirm Withdrawal',
      `Withdraw ${formatCurrency(requestedPaise)} from ${selectedMember.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Payout',
          onPress: async () => {
            setLoading(true);
            const res = await apiRequest('/api/transactions/withdrawal', {
              method: 'POST',
              body: JSON.stringify({
                memberId: selectedMember.id,
                amountPaise: requestedPaise,
                description: notes.trim() || 'Member withdrawal payout',
              }),
            });
            setLoading(false);

            if (res.success && res.data) {
              Alert.alert('Success', `Withdrawal of ${formatCurrency(requestedPaise)} processed.`);
              setAmountRupees('');
              setNotes('');
              setSelectedMember(null);
              loadMembers();
            } else {
              Alert.alert('Withdrawal Failed', res.message || 'Error processing withdrawal.');
            }
          },
        },
      ]
    );
  };

  const filtered = members.filter(
    (m) =>
      m.status === 'active' &&
      (m.memberCode.toLowerCase().includes(search.toLowerCase()) ||
        m.fullName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <View style={styles.container}>
      <HeaderBar title="Process Withdrawal" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Member Payout / Withdrawal</Text>

          <Text style={styles.label}>Select Member *</Text>
          {selectedMember ? (
            <View style={styles.selectedBox}>
              <View>
                <Text style={styles.selectedCode}>{selectedMember.memberCode}</Text>
                <Text style={styles.selectedName}>{selectedMember.fullName}</Text>
                <Text style={styles.selectedBal}>
                  Available Balance: {formatCurrency(selectedMember.currentBalancePaise)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.changeBtn}
                onPress={() => setSelectedMember(null)}
              >
                <Text style={styles.changeBtnText}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <TextInput
                style={styles.input}
                placeholder="Search member by code or name..."
                value={search}
                onChangeText={setSearch}
              />
              {search.trim().length > 0 && (
                <View style={styles.dropdown}>
                  {filtered.slice(0, 5).map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setSelectedMember(m);
                        setSearch('');
                      }}
                    >
                      <Text style={styles.dropdownCode}>{m.memberCode}</Text>
                      <Text style={styles.dropdownName}>{m.fullName}</Text>
                      <Text style={styles.dropdownBal}>
                        Bal: {formatCurrency(m.currentBalancePaise)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}

          <Text style={styles.label}>Withdrawal Amount (₹) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 1000"
            value={amountRupees}
            onChangeText={setAmountRupees}
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>Notes / Purpose</Text>
          <TextInput
            style={styles.input}
            placeholder="Optional withdrawal notes..."
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={styles.payoutButton}
            onPress={handleWithdrawal}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.payoutButtonText}>Authorize Withdrawal</Text>
            )}
          </TouchableOpacity>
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
  selectedBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 12,
  },
  selectedCode: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#991B1B',
  },
  selectedBal: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '700',
    marginTop: 2,
  },
  changeBtn: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  changeBtnText: {
    color: '#991B1B',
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
    color: '#DC2626',
  },
  dropdownName: {
    fontSize: 14,
    color: '#1E293B',
  },
  dropdownBal: {
    fontSize: 11,
    color: '#64748B',
  },
  payoutButton: {
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  payoutButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
