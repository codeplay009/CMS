import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { HeaderBar } from '../../components/HeaderBar';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api/client';
import { exportRowsToExcel } from '../../services/exports/exportService';
import { formatCurrency, getBusinessDate } from '../../shared/utils';
import { useTransactionRefresh } from '../../hooks/useTransactionRefresh';

export const MonthlyRegisterScreen: React.FC = () => {
  const { user } = useAuth();
  const { refreshToken } = useTransactionRefresh();
  const [selectedMonth, setSelectedMonth] = useState(getBusinessDate().substring(0, 7)); // e.g. "2026-11"
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [registerData, setRegisterData] = useState<{
    month: string;
    daysInMonth: number;
    columns: { memberId: string; memberCode: string; fullName: string }[];
    rows: { day: number; date: string; cells: Record<string, number>; dailyTotalPaise: number }[];
    memberTotals: Record<string, number>;
    dailyTotals: Record<number, number>;
    monthlyGrandTotalPaise: number;
    memberCurrentBalances: Record<string, number>; // auto-reconciled from transactions
  } | null>(null);

  useEffect(() => {
    loadRegister();
  }, [selectedMonth]);

  // Auto-refresh when any transaction is created or edited elsewhere in the app
  useEffect(() => {
    if (refreshToken > 0) {
      loadRegister();
    }
  }, [refreshToken]);

  async function loadRegister() {
    setLoading(true);
    const res = await apiRequest(`/api/collections/monthly-register?month=${selectedMonth}`);
    if (res.success && res.data) {
      setRegisterData(res.data);
    }
    setLoading(false);
  }

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const res = await apiRequest(`/api/collections/monthly-register?month=${selectedMonth}`);
    if (res.success && res.data) {
      setRegisterData(res.data);
    }
    setRefreshing(false);
  }, [selectedMonth]);

  const handleExportExcel = async () => {
    if (!registerData) return;
    try {
      // Transposed Excel: Each Member is a row, days of month are columns
      const excelRows = registerData.columns.map((col) => {
        const item: any = {
          'Member Code': col.memberCode,
          'Member Name': col.fullName,
        };
        for (let day = 1; day <= registerData.daysInMonth; day++) {
          const val = registerData.rows[day - 1]?.cells[col.memberId] || 0;
          item[`Day ${day}`] = val > 0 ? val / 100 : 0;
        }
        item['Monthly Total (₹)'] = (registerData.memberTotals[col.memberId] || 0) / 100;
        // Total Available Balance: reconciled from all posted transactions (source of truth)
        item['Total Avail Balance (₹)'] =
          ((registerData.memberCurrentBalances ?? {})[col.memberId] ?? 0) / 100;
        // Comment column: left blank for admin to fill in manually after export
        item['Comment'] = '';
        return item;
      });

      // Add Daily Totals row
      const totalsRow: any = {
        'Member Code': 'TOTAL',
        'Member Name': 'Daily Total (₹)',
      };
      for (let day = 1; day <= registerData.daysInMonth; day++) {
        totalsRow[`Day ${day}`] = (registerData.dailyTotals[day] || 0) / 100;
      }
      totalsRow['Monthly Total (₹)'] = registerData.monthlyGrandTotalPaise / 100;
      totalsRow['Total Avail Balance (₹)'] = '';
      totalsRow['Comment'] = '';
      excelRows.push(totalsRow);

      await exportRowsToExcel(excelRows, `cms_monthly_register_${selectedMonth}.xlsx`, `Register_${selectedMonth}`);
    } catch (e: any) {
      Alert.alert('Export Failed', e.message || 'Error exporting to Excel.');
    }
  };

  const daysList = registerData
    ? Array.from({ length: registerData.daysInMonth }, (_, i) => i + 1)
    : [];

  return (
    <View style={styles.container}>
      <HeaderBar title="Monthly Collection Register" />

      {/* Month Selector & Export Actions */}
      <View style={styles.controlsBar}>
        <View style={styles.monthBadge}>
          <Text style={styles.monthText}>📅 Month: {selectedMonth}</Text>
        </View>

        {user?.role === 'admin' && (
          <View style={styles.exportGroup}>
            <TouchableOpacity style={styles.exportBtn} onPress={handleExportExcel}>
              <Text style={styles.exportBtnText}>📊 Export Excel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {loading && !registerData ? (
        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 40 }} />
      ) : !registerData ? null : (
        <ScrollView horizontal style={styles.horizontalScroll}>
          <ScrollView
            contentContainerStyle={styles.matrixContainer}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#1E3A8A']}
              />
            }
          >
            {/* Table Header: Members in row 1, then Day 1, Day 2 ... Day 31 as columns */}
            <View style={styles.headerRow}>
              <View style={[styles.cell, styles.memberHeaderCol]}>
                <Text style={styles.headerCellText}>Member (Code / Name)</Text>
              </View>

              {daysList.map((day) => (
                <View key={day} style={[styles.cell, styles.dayCol]}>
                  <Text style={styles.dayColText}>D{day}</Text>
                </View>
              ))}

              <View style={[styles.cell, styles.totalCol]}>
                <Text style={styles.headerCellText}>Total (₹)</Text>
              </View>
            </View>

            {/* Table Rows: Each Member is a row */}
            {registerData.columns.map((member) => {
              const memberTotal = registerData.memberTotals[member.memberId] || 0;
              return (
                <View key={member.memberId} style={styles.dataRow}>
                  <View style={[styles.cell, styles.memberDataCol]}>
                    <Text style={styles.memberCodeText}>{member.memberCode}</Text>
                    <Text style={styles.memberNameText} numberOfLines={1}>
                      {member.fullName}
                    </Text>
                  </View>

                  {daysList.map((day) => {
                    const rowData = registerData.rows[day - 1];
                    const amount = rowData?.cells[member.memberId] || 0;
                    return (
                      <View key={day} style={[styles.cell, styles.dayCol]}>
                        <Text
                          style={[
                            styles.amountText,
                            amount > 0 ? styles.positiveAmount : styles.zeroAmount,
                          ]}
                        >
                          {amount > 0 ? (amount / 100).toFixed(0) : '-'}
                        </Text>
                      </View>
                    );
                  })}

                  <View style={[styles.cell, styles.totalCol]}>
                    <Text style={styles.memberTotalText}>
                      {memberTotal > 0 ? formatCurrency(memberTotal) : '₹0'}
                    </Text>
                  </View>
                </View>
              );
            })}

            {/* Bottom Row: Column-wise Daily Totals & Monthly Grand Total */}
            <View style={styles.footerRow}>
              <View style={[styles.cell, styles.memberHeaderCol]}>
                <Text style={styles.footerLabel}>Daily Totals</Text>
              </View>

              {daysList.map((day) => {
                const dayTotal = registerData.dailyTotals[day] || 0;
                return (
                  <View key={day} style={[styles.cell, styles.dayCol]}>
                    <Text style={styles.dayTotalText}>
                      {dayTotal > 0 ? (dayTotal / 100).toFixed(0) : '-'}
                    </Text>
                  </View>
                );
              })}

              <View style={[styles.cell, styles.grandTotalCol]}>
                <Text style={styles.grandTotalLabel}>Grand Total</Text>
                <Text style={styles.grandTotalText}>
                  {formatCurrency(registerData.monthlyGrandTotalPaise)}
                </Text>
              </View>
            </View>
          </ScrollView>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  controlsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  monthBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  monthText: {
    color: '#1E40AF',
    fontWeight: '700',
    fontSize: 13,
  },
  exportGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  exportBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  horizontalScroll: {
    flex: 1,
  },
  matrixContainer: {
    padding: 12,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: '#1E3A8A',
  },
  dataRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  footerRow: {
    flexDirection: 'row',
    backgroundColor: '#EEF2FF',
    borderTopWidth: 2,
    borderTopColor: '#3B82F6',
  },
  cell: {
    borderRightWidth: 1,
    borderRightColor: '#CBD5E1',
    padding: 6,
    justifyContent: 'center',
  },
  memberHeaderCol: {
    width: 140,
    alignItems: 'flex-start',
    paddingLeft: 8,
  },
  memberDataCol: {
    width: 140,
    alignItems: 'flex-start',
    backgroundColor: '#F8FAFC',
    paddingLeft: 8,
  },
  headerCellText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11,
  },
  memberCodeText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '800',
  },
  memberNameText: {
    color: '#1E293B',
    fontSize: 12,
    fontWeight: '600',
  },
  dayCol: {
    width: 44,
    alignItems: 'center',
  },
  dayColText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 10,
  },
  totalCol: {
    width: 90,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  amountText: {
    fontSize: 11,
    fontWeight: '600',
  },
  positiveAmount: {
    color: '#16A34A',
    fontWeight: '700',
  },
  zeroAmount: {
    color: '#94A3B8',
  },
  memberTotalText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E40AF',
  },
  footerLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E40AF',
  },
  dayTotalText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
  },
  grandTotalCol: {
    width: 90,
    alignItems: 'center',
    backgroundColor: '#DBEAFE',
  },
  grandTotalLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#1E40AF',
  },
  grandTotalText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#1E3A8A',
  },
});
