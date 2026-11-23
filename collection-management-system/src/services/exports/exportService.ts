import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as XLSX from 'xlsx';
import { Transaction } from '../../shared/types';
import { formatCurrency, formatDateIndian } from '../../shared/utils';

/**
 * Sanitizes a field against spreadsheet formula injection (CSV Injection).
 */
function sanitizeCsvField(val: any): string {
  if (val === null || val === undefined) return '';
  let str = String(val);

  // If first char is =, +, -, @, or tab/return, prepend single quote to prevent code execution in Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // Escape quotes
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportTransactionsToCSV(
  transactions: Transaction[],
  fileName = 'cms_transactions.csv'
): Promise<void> {
  const headers = [
    'Transaction ID',
    'Member ID',
    'Type',
    'Amount (₹)',
    'Amount (Paise)',
    'Transaction Date',
    'Business Date',
    'Status',
    'Description',
    'Created By',
  ];

  const rows = transactions.map((t) => [
    sanitizeCsvField(t.id),
    sanitizeCsvField(t.memberId),
    sanitizeCsvField(t.type),
    sanitizeCsvField((t.amountPaise / 100).toFixed(2)),
    sanitizeCsvField(t.amountPaise),
    sanitizeCsvField(formatDateIndian(t.transactionDate)),
    sanitizeCsvField(formatDateIndian(t.businessDate)),
    sanitizeCsvField(t.status),
    sanitizeCsvField(t.description || ''),
    sanitizeCsvField(t.createdByName || t.createdBy),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const fileUri = `${FileSystem.documentDirectory}${fileName}`;

  await FileSystem.writeAsStringAsync(fileUri, csvContent, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/csv',
      dialogTitle: 'Share Transaction CSV Export',
      UTI: 'public.comma-separated-values-text',
    });
  }
}

/**
 * Generic Excel export — accepts any array of plain objects (key = column header, value = cell).
 * Used by Monthly Register and any screen that builds its own row shape.
 */
export async function exportRowsToExcel(
  rows: Record<string, any>[],
  fileName = 'cms_export.xlsx',
  sheetName = 'Sheet1'
): Promise<void> {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
  const fileUri = `${FileSystem.documentDirectory}${fileName}`;

  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: 'Share Excel Export',
    });
  }
}

export async function exportTransactionsToExcel(
  transactions: Transaction[],
  fileName = 'cms_transactions.xlsx'
): Promise<void> {
  const data = transactions.map((t) => ({
    'Transaction ID': t.id,
    'Member ID': t.memberId,
    Type: t.type.toUpperCase(),
    'Amount (₹)': t.amountPaise / 100,
    'Transaction Date': formatDateIndian(t.transactionDate),
    'Business Date': formatDateIndian(t.businessDate),
    Status: t.status.toUpperCase(),
    Description: t.description || '',
    'Created By': t.createdByName || t.createdBy,
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');

  const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
  const fileUri = `${FileSystem.documentDirectory}${fileName}`;

  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: 'Share Transaction Excel Export',
    });
  }
}

export async function exportTransactionsToPDF(
  transactions: Transaction[],
  dateRangeTitle: string,
  fileName = 'cms_transactions.pdf'
): Promise<void> {
  const rowsHtml = transactions
    .map(
      (t) => `
      <tr>
        <td>${formatDateIndian(t.businessDate || t.transactionDate)}</td>
        <td>${(t.id || '').substring(0, 8)}...</td>
        <td>${(t.type || '').toUpperCase()}</td>
        <td>${formatCurrency(t.amountPaise || 0)}</td>
        <td>${t.status || 'posted'}</td>
        <td>${t.description || '-'}</td>
      </tr>
    `
    )
    .join('');

  const totalPaise = transactions.reduce((sum, t) => sum + (t.amountPaise || 0), 0);

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Collection Management System - Financial Report</title>
        <style>
          body { font-family: Helvetica, Arial, sans-serif; padding: 20px; color: #333; }
          h1 { color: #1E3A8A; font-size: 20px; margin-bottom: 4px; }
          .subtitle { color: #666; font-size: 13px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th { background-color: #F1F5F9; border: 1px solid #CBD5E1; padding: 8px; font-size: 11px; text-align: left; }
          td { border: 1px solid #E2E8F0; padding: 8px; font-size: 11px; }
          .total-card { margin-top: 20px; text-align: right; font-size: 14px; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>Collection Management System (CMS)</h1>
        <div class="subtitle">Transaction Report: ${dateRangeTitle} | Generated: ${new Date().toLocaleDateString('en-IN')}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Tx ID</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <div class="total-card">
          Total Amount: ${formatCurrency(totalPaise)} (${transactions.length} records)
        </div>
      </body>
    </html>
  `;

  // On Web, open print window or use Print.printAsync
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 300);
        return;
      }
    }
    await Print.printAsync({ html });
    return;
  }

  // On Native (Android / iOS):
  try {
    const printResult = await Print.printToFileAsync({ html });
    const targetUri = `${FileSystem.documentDirectory}${fileName}`;

    // Copy to documentDirectory so it has the proper filename and accessible permissions
    try {
      await FileSystem.copyAsync({
        from: printResult.uri,
        to: targetUri,
      });
    } catch {
      // If copy fails, fallback to original printResult.uri
    }

    const fileInfo = await FileSystem.getInfoAsync(targetUri);
    const shareUri = fileInfo.exists ? targetUri : printResult.uri;

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(shareUri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share Transaction PDF Report',
        UTI: 'com.adobe.pdf',
      });
    } else {
      // If sharing is not available on device, open native print / save-as-PDF dialog
      await Print.printAsync({ html });
    }
  } catch (err: any) {
    // If printToFileAsync fails, fall back to native printAsync directly
    console.warn('PDF export fallback to printAsync:', err?.message);
    await Print.printAsync({ html });
  }
}
