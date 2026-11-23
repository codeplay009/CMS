import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/hooks/useAuth';
import { TransactionRefreshProvider } from './src/hooks/useTransactionRefresh';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <TransactionRefreshProvider>
          <StatusBar style="light" />
          <RootNavigator />
        </TransactionRefreshProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
