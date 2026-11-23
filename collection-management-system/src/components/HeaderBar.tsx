import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useAuth } from '../hooks/useAuth';

interface HeaderBarProps {
  title: string;
  onSyncPress?: () => void;
  isSyncing?: boolean;
  pendingCount?: number;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  title,
  onSyncPress,
  isSyncing = false,
  pendingCount = 0,
}) => {
  const { user, isOfflineMode, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Top Status & Brand Row */}
      <View style={styles.topRow}>
        <View style={styles.leftBrand}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandText}>CMS</Text>
          </View>
          {user?.fullName ? (
            <Text style={styles.userName} numberOfLines={1}>
              {user.fullName}
            </Text>
          ) : null}
        </View>

        <View style={styles.rightActions}>
          {/* Online / Offline Pill */}
          <View
            style={[
              styles.statusPill,
              isOfflineMode ? styles.offlinePill : styles.onlinePill,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                isOfflineMode ? styles.offlineDot : styles.onlineDot,
              ]}
            />
            <Text
              style={[
                styles.statusText,
                isOfflineMode ? styles.offlineText : styles.onlineText,
              ]}
            >
              {isOfflineMode ? 'Offline' : 'Online'}
            </Text>
          </View>

          {/* Sync Button (Only visible when Online) */}
          {!isOfflineMode && onSyncPress && (
            <TouchableOpacity
              style={styles.syncButton}
              onPress={onSyncPress}
              disabled={isSyncing}
              activeOpacity={0.8}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.syncButtonText}>
                  🔄 Sync{pendingCount > 0 ? ` (${pendingCount})` : ''}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {/* Logout Button */}
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Screen Title */}
      <View style={styles.titleRow}>
        <Text style={styles.pageTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1E3A8A',
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E40AF',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  leftBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  brandBadge: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  brandText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  userName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#BFDBFE',
    flexShrink: 1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  onlinePill: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  offlinePill: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  onlineDot: {
    backgroundColor: '#34D399',
  },
  offlineDot: {
    backgroundColor: '#FBBF24',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  onlineText: {
    color: '#34D399',
  },
  offlineText: {
    color: '#FBBF24',
  },
  syncButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  logoutButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  logoutText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  titleRow: {
    marginTop: 2,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
});
