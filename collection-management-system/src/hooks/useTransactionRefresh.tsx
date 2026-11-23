/**
 * useTransactionRefresh
 *
 * A lightweight global context that acts as a pub/sub bus for transaction
 * mutations (edits, reversals, new deposits).
 *
 * Usage:
 *   • After editing / reversing in any screen → call `notifyTransactionChanged()`
 *   • In any screen that shows transaction data → add this to useEffect deps:
 *       useEffect(() => { loadData(); }, [refreshToken]);
 */

import React, { createContext, useContext, useState, useCallback } from 'react';

interface TransactionRefreshContextType {
  /** Increments each time any transaction mutation happens. Use as a useEffect dep. */
  refreshToken: number;
  /** Call this after any edit, reversal, or new deposit so all listening screens reload. */
  notifyTransactionChanged: () => void;
}

const TransactionRefreshContext = createContext<TransactionRefreshContextType>({
  refreshToken: 0,
  notifyTransactionChanged: () => {},
});

export const TransactionRefreshProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [refreshToken, setRefreshToken] = useState(0);

  const notifyTransactionChanged = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
  }, []);

  return (
    <TransactionRefreshContext.Provider value={{ refreshToken, notifyTransactionChanged }}>
      {children}
    </TransactionRefreshContext.Provider>
  );
};

export function useTransactionRefresh() {
  return useContext(TransactionRefreshContext);
}
