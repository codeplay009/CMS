import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../hooks/useAuth';
import { LoginScreen } from '../modules/auth/LoginScreen';
import { DashboardScreen } from '../modules/dashboard/DashboardScreen';
import { MembersScreen } from '../modules/members/MembersScreen';
import { MemberDetailScreen } from '../modules/members/MemberDetailScreen';
import { DepositScreen } from '../modules/deposits/DepositScreen';
import { WithdrawalScreen } from '../modules/withdrawals/WithdrawalScreen';
import { InterestScreen } from '../modules/interest/InterestScreen';
import { MonthlyRegisterScreen } from '../modules/reports/MonthlyRegisterScreen';
import { UniversalTransactionFilterScreen } from '../modules/transactions/UniversalTransactionFilterScreen';
import { ArchivesScreen } from '../modules/archives/ArchivesScreen';
import { BackupsScreen } from '../modules/backups/BackupsScreen';
import { UserManagementScreen } from '../modules/users/UserManagementScreen';

type AgentScreenTab = 'Dashboard' | 'Members' | 'Deposits' | 'History' | 'MemberDetail';
type AdminScreenTab =
  | 'Dashboard'
  | 'Members'
  | 'Deposits'
  | 'Withdrawals'
  | 'Interest'
  | 'Register'
  | 'History'
  | 'Archives'
  | 'Backups'
  | 'Users'
  | 'MemberDetail';

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, role, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<any>('Dashboard');
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading Collection Management System...</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  // Navigation simulation object for child screens
  const navigation = {
    navigate: (screen: string, params?: any) => {
      if (screen === 'MemberDetail' && params?.memberId) {
        setDetailMemberId(params.memberId);
        setCurrentTab('MemberDetail');
      } else {
        setCurrentTab(screen);
      }
    },
    goBack: () => {
      setCurrentTab('Members');
    },
  };

  const renderCurrentScreen = () => {
    switch (currentTab) {
      case 'Dashboard':
        return <DashboardScreen navigation={navigation} />;
      case 'Members':
        return <MembersScreen navigation={navigation} />;
      case 'MemberDetail':
        return (
          <MemberDetailScreen
            route={{ params: { memberId: detailMemberId } }}
            navigation={navigation}
          />
        );
      case 'Deposits':
        return <DepositScreen />;
      case 'Withdrawals':
        return role === 'admin' ? <WithdrawalScreen /> : <DashboardScreen navigation={navigation} />;
      case 'Interest':
        return role === 'admin' ? <InterestScreen /> : <DashboardScreen navigation={navigation} />;
      case 'Register':
        return <MonthlyRegisterScreen />;
      case 'History':
        return <UniversalTransactionFilterScreen />;
      case 'Archives':
        return role === 'admin' ? <ArchivesScreen /> : <DashboardScreen navigation={navigation} />;
      case 'Backups':
        return role === 'admin' ? <BackupsScreen /> : <DashboardScreen navigation={navigation} />;
      case 'Users':
        return role === 'admin' ? <UserManagementScreen /> : <DashboardScreen navigation={navigation} />;
      default:
        return <DashboardScreen navigation={navigation} />;
    }
  };

  const agentTabs: { id: AgentScreenTab; label: string; icon: string }[] = [
    { id: 'Dashboard', label: 'Home', icon: '🏠' },
    { id: 'Members', label: 'Members', icon: '👥' },
    { id: 'Deposits', label: 'Deposit', icon: '💰' },
    { id: 'History', label: 'History', icon: '📜' },
  ];

  const adminTabs: { id: AdminScreenTab; label: string; icon: string }[] = [
    { id: 'Dashboard', label: 'Dashboard', icon: '🏠' },
    { id: 'Members', label: 'Members', icon: '👥' },
    { id: 'Deposits', label: 'Deposits', icon: '📥' },
    { id: 'Withdrawals', label: 'Withdraw', icon: '📤' },
    { id: 'Interest', label: 'Interest', icon: '📈' },
    { id: 'Register', label: 'Register', icon: '📋' },
    { id: 'History', label: 'Filters/Export', icon: '🔍' },
    { id: 'Users', label: 'Staff/Access', icon: '👤' },
    { id: 'Archives', label: 'Archives', icon: '🗄️' },
    { id: 'Backups', label: 'Backups', icon: '💾' },
  ];

  const activeTabs = role === 'admin' ? adminTabs : agentTabs;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.screenWrapper}>{renderCurrentScreen()}</View>

      {/* Role-Based Bottom Bar */}
      <View style={styles.bottomBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {activeTabs.map((tab) => {
            const isActive = currentTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tabButton, isActive && styles.activeTabButton]}
                onPress={() => setCurrentTab(tab.id)}
              >
                <Text style={styles.tabIcon}>{tab.icon}</Text>
                <Text style={[styles.tabLabel, isActive && styles.activeTabLabel]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1E3A8A',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0F172A',
  },
  loadingText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  screenWrapper: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  bottomBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 6,
  },
  tabScroll: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    gap: 6,
  },
  tabButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
  },
  activeTabButton: {
    backgroundColor: '#EFF6FF',
  },
  tabIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  activeTabLabel: {
    color: '#1E3A8A',
    fontWeight: '800',
  },
});
