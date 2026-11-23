import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api/client';
import { formatDateIndian } from '../../shared/utils';

interface UserItem {
  id: string;
  username: string;
  fullName: string;
  role: 'admin' | 'agent';
  status: 'active' | 'inactive';
  createdAt: string;
  activeSessionCount: number;
  lastActiveAt: string;
}

export const UserManagementScreen: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);

  // Add User Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers() {
    setLoading(true);
    const res = await apiRequest<UserItem[]>('/api/auth/users');
    if (res.success && res.data) {
      setUsers(res.data);
    }
    setLoading(false);
  }

  const handleRevokeSessions = (user: UserItem) => {
    Alert.alert(
      'Confirm Session Revocation',
      `Revoke all active device sessions for "${user.fullName}" (@${user.username})?\n\nThis will instantly force any phone logged in with this account to log out.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke Now',
          style: 'destructive',
          onPress: async () => {
            setActionInProgressId(user.id);
            const res = await apiRequest(`/api/auth/users/${user.id}/revoke-sessions`, {
              method: 'POST',
            });
            setActionInProgressId(null);

            if (res.success) {
              Alert.alert('Sessions Revoked', res.message || 'All sessions have been revoked.');
              loadUsers();
            } else {
              Alert.alert('Error', res.message || 'Could not revoke sessions.');
            }
          },
        },
      ]
    );
  };

  const handleToggleUserStatus = (user: UserItem) => {
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    const actionLabel = nextStatus === 'active' ? 'Reactivate' : 'Deactivate';

    Alert.alert(
      `Confirm ${actionLabel}`,
      `Are you sure you want to ${actionLabel.toLowerCase()} user "${user.fullName}" (@${user.username})?${
        nextStatus === 'inactive' ? '\n\nDeactivating will also revoke all active sessions immediately.' : ''
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          style: nextStatus === 'inactive' ? 'destructive' : 'default',
          onPress: async () => {
            setActionInProgressId(user.id);
            const res = await apiRequest(`/api/auth/users/${user.id}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: nextStatus }),
            });
            setActionInProgressId(null);

            if (res.success) {
              Alert.alert('Status Updated', res.message || 'User status updated.');
              loadUsers();
            } else {
              Alert.alert('Error', res.message || 'Could not update user status.');
            }
          },
        },
      ]
    );
  };

  const handleCreateUser = async () => {
    if (!username.trim() || !fullName.trim() || !password.trim()) {
      Alert.alert('Validation Error', 'Username, Full Name, and Password are required.');
      return;
    }

    setSubmitting(true);
    const res = await apiRequest('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        password: password.trim(),
        role: 'agent',
      }),
    });
    setSubmitting(false);

    if (res.success && res.data) {
      Alert.alert('Agent Created', `Agent "${fullName}" created successfully.`);
      setModalVisible(false);
      setUsername('');
      setFullName('');
      setPassword('');
      loadUsers();
    } else {
      Alert.alert('Creation Failed', res.message || 'Could not create agent account.');
    }
  };

  const renderItem = ({ item }: { item: UserItem }) => {
    const isSelf = item.id === currentUser?.id;
    const isBusy = actionInProgressId === item.id;

    return (
      <View style={styles.userCard}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.fullName}>{item.fullName}</Text>
            <Text style={styles.username}>@{item.username}</Text>
          </View>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.roleBadge,
                item.role === 'admin' ? styles.adminBadge : styles.agentBadge,
              ]}
            >
              <Text style={styles.badgeText}>{item.role.toUpperCase()}</Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                item.status === 'active' ? styles.activeBadge : styles.inactiveBadge,
              ]}
            >
              <Text style={styles.badgeText}>{item.status.toUpperCase()}</Text>
            </View>
          </View>
        </View>

        <View style={styles.sessionInfo}>
          <Text style={styles.sessionText}>
            Active Sessions: <Text style={{ fontWeight: '700' }}>{item.activeSessionCount}</Text>
          </Text>
          <Text style={styles.sessionText}>
            Last Active: {item.lastActiveAt ? formatDateIndian(item.lastActiveAt) : 'Never'}
          </Text>
        </View>

        {!isSelf && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, styles.revokeBtn]}
              onPress={() => handleRevokeSessions(item)}
              disabled={isBusy}
            >
              <Text style={styles.revokeBtnText}>Revoke Device Sessions</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.actionBtn,
                item.status === 'active' ? styles.deactivateBtn : styles.reactivateBtn,
              ]}
              onPress={() => handleToggleUserStatus(item)}
              disabled={isBusy}
            >
              <Text
                style={[
                  styles.toggleBtnText,
                  item.status === 'active' ? styles.deactivateText : styles.reactivateText,
                ]}
              >
                {item.status === 'active' ? 'Deactivate' : 'Reactivate'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar title="Staff & Device Access" />

      <View style={styles.topActions}>
        <View style={styles.infoBanner}>
          <Text style={styles.infoBannerText}>
            Manage agents, device access, and remotely revoke stolen or inactive devices.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addAgentBtn}
          onPress={() => setModalVisible(true)}
        >
          <Text style={styles.addAgentBtnText}>+ Add New Agent</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No users found</Text>
            </View>
          }
        />
      )}

      {/* Add Agent Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Field Agent Account</Text>

            <Text style={styles.fieldLabel}>Username *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. agent2"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
            />

            <Text style={styles.fieldLabel}>Full Name *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Sunil Verma"
              value={fullName}
              onChangeText={setFullName}
            />

            <Text style={styles.fieldLabel}>Initial Password *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Minimum 6 characters"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setModalVisible(false)}
                disabled={submitting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleCreateUser}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Create Agent</Text>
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
  topActions: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  infoBanner: {
    backgroundColor: '#EFF6FF',
    padding: 8,
    borderRadius: 6,
  },
  infoBannerText: {
    fontSize: 12,
    color: '#1E40AF',
  },
  addAgentBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  addAgentBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  list: {
    padding: 12,
    gap: 10,
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  fullName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  username: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  roleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  adminBadge: {
    backgroundColor: '#DBEAFE',
  },
  agentBadge: {
    backgroundColor: '#E0E7FF',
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
  badgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  sessionInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
  },
  sessionText: {
    fontSize: 12,
    color: '#475569',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revokeBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  revokeBtnText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 11,
  },
  deactivateBtn: {
    backgroundColor: '#F1F5F9',
  },
  reactivateBtn: {
    backgroundColor: '#ECFDF5',
  },
  toggleBtnText: {
    fontWeight: '700',
    fontSize: 11,
  },
  deactivateText: {
    color: '#64748B',
  },
  reactivateText: {
    color: '#059669',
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
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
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
    marginTop: 20,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  cancelBtnText: {
    color: '#64748B',
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
