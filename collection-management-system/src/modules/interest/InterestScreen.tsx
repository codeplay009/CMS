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
import { Member, InterestEntry } from '../../shared/types';
import { getAllLocalMembers } from '../../database/repositories/memberRepo';
import { apiRequest } from '../../services/api/client';
import { formatCurrency, rupeesToPaise, formatDateIndian } from '../../shared/utils';

export const InterestScreen: React.FC = () => {
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [amountRupees, setAmountRupees] = useState('');
  const [period, setPeriod] = useState('2026-Q1');
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState<InterestEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadMembers();
    loadHistory();
  }, []);

  async function loadMembers() {
    const list = await getAllLocalMembers();
    setMembers(list);
  }

  async function loadHistory() {
    const res = await apiRequest<InterestEntry[]>('/api/interest');
    if (res.success && res.data) {
      setHistory(res.data);
    }
  }

  const handleCreditInterest = async () => {
    if (!selectedMember) {
      Alert.alert('Required', 'Please select a member.');
      return;
    }

    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive interest amount.');
      return;
    }

    if (!period.trim()) {
      Alert.alert('Required', 'Applicable period is required.');
      return;
    }

    setLoading(true);
    const res = await apiRequest('/api/interest', {
      method: 'POST',
      body: JSON.stringify({
        memberId: selectedMember.id,
        interestAmountPaise: paise,
        applicablePeriod: period.trim(),
        notes: notes.trim(),
      }),
    });
    setLoading(false);

    if (res.success && res.data) {
      Alert.alert('Success', `Interest of ${formatCurrency(paise)} credited to ${selectedMember.fullName}.`);
      setAmountRupees('');
      setNotes('');
      setSelectedMember(null);
      loadHistory();
      loadMembers();
    } else {
      Alert.alert('Error', res.message || 'Could not credit interest.');
    }
  };

  const filtered = members.filter(
    (m) =>
      m.memberCode.toLowerCase().includes(search.toLowerCase()) ||
      m.fullName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <HeaderBar title="Manual Interest Entry" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Credit Interest</Text>

          <Text style={styles.label}>Select Member *</Text>
          {selectedMember ? (
            <View style={styles.selectedBox}>
              <View>
                <Text style={styles.selectedCode}>{selectedMember.memberCode}</Text>
                <Text style={styles.selectedName}>{selectedMember.fullName}</Text>
                <Text style={styles.selectedBal}>
                  Current Balance: {formatCurrency(selectedMember.currentBalancePaise)}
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
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}

          <Text style={styles.label}>Interest Amount (₹) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 150.00"
            value={amountRupees}
            onChangeText={setAmountRupees}
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>Applicable Period *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2026-Q1 or 2026-03"
            value={period}
            onChangeText={setPeriod}
          />

          <Text style={styles.label}>Notes</Text>
          <TextInput
            style={styles.input}
            placeholder="Optional calculation remarks..."
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={styles.creditBtn}
            onPress={handleCreditInterest}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.creditBtnText}>Credit Interest to Account</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* History */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Interest Credits</Text>
          {history.length === 0 ? (
            <Text style={styles.emptyText}>No interest credits recorded</Text>
          ) : (
            history.map((h) => (
              <View key={h.id} style={styles.histRow}>
                <View>
                  <Text style={styles.histPeriod}>Period: {h.applicablePeriod}</Text>
                  <Text style={styles.histMeta}>{formatDateIndian(h.entryDate)} • By: {h.enteredByName || 'Admin'}</Text>
                  {h.notes && <Text style={styles.histNotes}>{h.notes}</Text>}
                </View>
                <Text style={styles.histAmount}>+{formatCurrency(h.interestAmountPaise)}</Text>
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
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 8,
    padding: 12,
  },
  selectedCode: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7C3AED',
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#5B21B6',
  },
  selectedBal: {
    fontSize: 12,
    color: '#6D28D9',
    marginTop: 2,
  },
  changeBtn: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  changeBtnText: {
    color: '#5B21B6',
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
    color: '#7C3AED',
  },
  dropdownName: {
    fontSize: 14,
    color: '#1E293B',
  },
  creditBtn: {
    backgroundColor: '#6D28D9',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  creditBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  histRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  histPeriod: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  histMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  histNotes: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  histAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#7C3AED',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 10,
  },
});
