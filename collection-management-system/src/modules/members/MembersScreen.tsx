import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { Member } from '../../shared/types';
import { getAllLocalMembers, upsertMembers } from '../../database/repositories/memberRepo';
import { apiRequest } from '../../services/api/client';
import { formatCurrency, getBusinessDate, formatDateIndian } from '../../shared/utils';

export const MembersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, isOfflineMode } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [filteredMembers, setFilteredMembers] = useState<Member[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Add Member Modal State (Admin only)
  const [modalVisible, setModalVisible] = useState(false);
  const [memberCode, setMemberCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadMembers();
  }, []);

  async function loadMembers() {
    setLoading(true);
    // 1. Try fetching from server if online
    if (!isOfflineMode) {
      const res = await apiRequest<Member[]>('/api/members');
      if (res.success && res.data) {
        setMembers(res.data);
        setFilteredMembers(res.data);
        await upsertMembers(res.data);
        setLoading(false);
        return;
      }
    }

    // 2. Load from local SQLite
    const local = await getAllLocalMembers();
    setMembers(local);
    setFilteredMembers(local);
    setLoading(false);
  }

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (!text.trim()) {
      setFilteredMembers(members);
      return;
    }
    const lower = text.toLowerCase();
    const filtered = members.filter(
      (m) =>
        m.memberCode.toLowerCase().includes(lower) ||
        m.fullName.toLowerCase().includes(lower) ||
        m.phoneNumber.includes(lower)
    );
    setFilteredMembers(filtered);
  };

  const handleCreateMember = async () => {
    if (!memberCode.trim() || !fullName.trim() || !phoneNumber.trim()) {
      Alert.alert('Validation Error', 'Member code, full name, and phone number are required.');
      return;
    }

    setSubmitting(true);
    const newMemberPayload = {
      memberCode: memberCode.trim().toUpperCase(),
      fullName: fullName.trim(),
      phoneNumber: phoneNumber.trim(),
      address: address.trim() || 'Not specified',
      joiningDate: getBusinessDate(),
    };

    const res = await apiRequest('/api/members', {
      method: 'POST',
      body: JSON.stringify(newMemberPayload),
    });

    setSubmitting(false);

    if (res.success && res.data) {
      Alert.alert('Success', `Member ${newMemberPayload.memberCode} created successfully.`);
      setModalVisible(false);
      setMemberCode('');
      setFullName('');
      setPhoneNumber('');
      setAddress('');
      loadMembers();
    } else {
      Alert.alert('Creation Failed', res.message || 'Error creating member.');
    }
  };

  const renderItem = ({ item }: { item: Member }) => (
    <TouchableOpacity
      style={styles.memberCard}
      onPress={() => navigation.navigate('MemberDetail', { memberId: item.id })}
    >
      <View style={styles.cardHeader}>
        <View style={styles.codeContainer}>
          <Text style={styles.memberCode}>{item.memberCode}</Text>
          <View
            style={[
              styles.statusBadge,
              item.status === 'active' ? styles.activeBadge : styles.inactiveBadge,
            ]}
          >
            <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
          </View>
        </View>
        <Text style={styles.balanceText}>
          {formatCurrency(item.currentBalancePaise)}
        </Text>
      </View>

      <Text style={styles.memberName}>{item.fullName}</Text>
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>📞 {item.phoneNumber}</Text>
        <Text style={styles.metaText}>Joined: {formatDateIndian(item.joiningDate)}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <HeaderBar title="Member Directory" />

      <View style={styles.searchBarContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by code, name, or phone..."
          value={searchQuery}
          onChangeText={handleSearch}
        />
        {user?.role === 'admin' && (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setModalVisible(true)}
          >
            <Text style={styles.addButtonText}>+ New</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredMembers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No members found</Text>
            </View>
          }
        />
      )}

      {/* Admin Add Member Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add New Member</Text>

            <Text style={styles.fieldLabel}>Member Code *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. M-101"
              value={memberCode}
              onChangeText={setMemberCode}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>Full Name *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Ramesh Kumar"
              value={fullName}
              onChangeText={setFullName}
            />

            <Text style={styles.fieldLabel}>Phone Number *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 9876543210"
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              keyboardType="phone-pad"
            />

            <Text style={styles.fieldLabel}>Address</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Main Street, Sector 4"
              value={address}
              onChangeText={setAddress}
            />

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
                disabled={submitting}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleCreateMember}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitButtonText}>Create Member</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  searchBarContainer: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
  },
  addButton: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  listContent: {
    padding: 12,
    gap: 10,
  },
  memberCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activeBadge: {
    backgroundColor: '#DCFCE7',
  },
  inactiveBadge: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  balanceText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  memberName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
  },
  emptyContainer: {
    marginTop: 60,
    alignItems: 'center',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 10,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
  },
  modalButtonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 22,
  },
  cancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  cancelButtonText: {
    color: '#64748B',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
