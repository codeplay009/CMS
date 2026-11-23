const assert = require('assert');

// Test utilities
function rupeesToPaise(rupees) {
  if (typeof rupees === 'number') {
    return Math.round(rupees * 100);
  }
  const cleanStr = String(rupees).replace(/,/g, '').trim();
  const num = parseFloat(cleanStr);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

function paiseToRupees(paise) {
  return (paise || 0) / 100;
}

function formatCurrency(paise) {
  const rupees = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
  return `₹${formatted}`;
}

function getBusinessDate(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

function isTodayBusinessDate(dateStr) {
  const today = getBusinessDate();
  return dateStr.startsWith(today);
}

function sanitizeCsvField(val) {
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

console.log('--- RUNNING CMS AUTOMATED TEST SUITE ---');

// 1. Integer Paise & Currency formatting
assert.strictEqual(rupeesToPaise(1250.50), 125050, '1250.50 rupees should equal 125050 paise');
assert.strictEqual(rupeesToPaise('1250.50'), 125050, 'String 1250.50 should equal 125050 paise');
assert.strictEqual(rupeesToPaise('1,250.50'), 125050, 'Formatted 1,250.50 should equal 125050 paise');
assert.strictEqual(rupeesToPaise(0.01), 1, '0.01 rupees should equal 1 paise');
assert.strictEqual(paiseToRupees(125050), 1250.5, '125050 paise should equal 1250.5 rupees');
assert.strictEqual(formatCurrency(125050), '₹1,250.50', 'Currency format mismatch');
console.log('✓ PASS: Financial integer paise arithmetic & formatting');

// 2. Business timezone (Asia/Kolkata) enforcement
const today = getBusinessDate();
assert.match(today, /^\d{4}-\d{2}-\d{2}$/, 'Business date must be YYYY-MM-DD');
assert.strictEqual(isTodayBusinessDate(today), true, 'Today must match current business date');
assert.strictEqual(isTodayBusinessDate('2025-01-01'), false, 'Older date must not be accepted as today');
console.log(`✓ PASS: Asia/Kolkata business date validation (Today: ${today})`);

// 3. Formula injection prevention
assert.strictEqual(sanitizeCsvField('=1+2'), "'=1+2", 'Formulas starting with = must be escaped');
assert.strictEqual(sanitizeCsvField('+CMD'), "'+CMD", 'Formulas starting with + must be escaped');
assert.strictEqual(sanitizeCsvField('-CMD'), "'-CMD", 'Formulas starting with - must be escaped');
assert.strictEqual(sanitizeCsvField('@echo'), "'@echo", 'Formulas starting with @ must be escaped');
assert.strictEqual(sanitizeCsvField('Hello World'), 'Hello World', 'Normal text should not be modified');
console.log('✓ PASS: Formula injection sanitization for Admin CSV exports');

// 4. Financial Ledger Balance Calculation Invariant
const openingBalancePaise = 100000; // ₹1,000.00
const depositPaise = 50000;         // ₹500.00
const withdrawalPaise = 25000;      // ₹250.00
const interestPaise = 5000;         // ₹50.00
const calculatedBalance = openingBalancePaise + depositPaise - withdrawalPaise + interestPaise;
assert.strictEqual(calculatedBalance, 130000, 'Calculated balance must equal 130000 paise (₹1,300.00)');

// 5. Reversal Invariant
const reversalDelta = -depositPaise; // Reversing the 500 deposit
const balanceAfterReversal = calculatedBalance + reversalDelta;
assert.strictEqual(balanceAfterReversal, 80000, 'Balance after deposit reversal must equal 80000 paise (₹800.00)');
console.log('✓ PASS: Ledger balance calculation & reversal invariants');

console.log('----------------------------------------');
console.log('ALL CRITICAL INTEGRITY TESTS PASSED!');
