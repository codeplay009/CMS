import { rupeesToPaise, paiseToRupees, formatCurrency, getBusinessDate, isTodayBusinessDate } from '../../shared/utils';

describe('Financial Arithmetic & Ledger Safety Tests', () => {
  test('Accurately converts rupee floats/strings to integer paise without floating point issues', () => {
    expect(rupeesToPaise(1250.50)).toBe(125050);
    expect(rupeesToPaise('1250.50')).toBe(125050);
    expect(rupeesToPaise('1,250.50')).toBe(125050);
    expect(rupeesToPaise(0.01)).toBe(1);
    expect(rupeesToPaise(100)).toBe(10000);
  });

  test('Accurately converts integer paise to rupees', () => {
    expect(paiseToRupees(125050)).toBe(1250.5);
    expect(paiseToRupees(100)).toBe(1);
    expect(paiseToRupees(1)).toBe(0.01);
  });

  test('Formats currency with standard Indian formatting', () => {
    expect(formatCurrency(125050)).toBe('₹1,250.50');
    expect(formatCurrency(10000000)).toBe('₹1,00,000.00'); // 1 Lakh
  });

  test('Enforces business timezone (Asia/Kolkata) date checks', () => {
    const today = getBusinessDate();
    expect(typeof today).toBe('string');
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(isTodayBusinessDate(today)).toBe(true);
    expect(isTodayBusinessDate('2020-01-01')).toBe(false);
  });
});

describe('Security & Formula Injection Escaping Tests', () => {
  function sanitizeCsvField(val: any): string {
    if (val === null || val === undefined) return '';
    let str = String(val);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      str = `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  test('Sanitizes potential formula injection symbols in CSV export', () => {
    expect(sanitizeCsvField('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
    expect(sanitizeCsvField('+12345')).toBe("'+12345");
    expect(sanitizeCsvField('-CMD')).toBe("'-CMD");
    expect(sanitizeCsvField('@echo')).toBe("'@echo");
    expect(sanitizeCsvField('Normal description')).toBe('Normal description');
    expect(sanitizeCsvField('Item, with comma')).toBe('"Item, with comma"');
  });
});
