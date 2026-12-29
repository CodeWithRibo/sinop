import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { EncodingType, writeAsStringAsync } from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getAllTransactions, getTransactionsForMonth, type HistoryTransaction } from '@/db';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(amountCents: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'PHP',
  }).format(amountCents / 100);
}

function transactionLabel(transaction: HistoryTransaction): string {
  if (transaction.type === 'beginning_balance') return 'Balance adjustment';
  if (transaction.type === 'transfer') return 'Transfer';
  return transaction.type === 'income' ? 'Income' : 'Expense';
}

function amountLabel(transaction: HistoryTransaction): string {
  const sign =
    transaction.type === 'income' ||
    (transaction.type === 'beginning_balance' && transaction.direction === 'in')
      ? '+'
      : transaction.type === 'expense' ||
          (transaction.type === 'beginning_balance' && transaction.direction === 'out')
        ? '−'
        : '';
  return `${sign}${money(transaction.amountCents)}`;
}

function transactionDetail(transaction: HistoryTransaction): string {
  if (transaction.type === 'transfer') {
    return `From ${transaction.accountName} to ${transaction.transferAccountName ?? 'another account'}`;
  }
  return [transaction.accountName, transaction.categoryName].filter(Boolean).join(' · ');
}

function statementHtml(
  transactions: HistoryTransaction[],
  rangeLabel: string,
  emptyMessage: string = 'No transactions recorded for this period.'
): string {
  const income = transactions
    .filter((item) => item.type === 'income' || (item.type === 'beginning_balance' && item.direction === 'in'))
    .reduce((sum, item) => sum + item.amountCents, 0);
  const expenses = transactions
    .filter((item) => item.type === 'expense' || (item.type === 'beginning_balance' && item.direction === 'out'))
    .reduce((sum, item) => sum + item.amountCents, 0);
  const rows = transactions
    .map((transaction) => {
      const date = new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(transaction.timestamp));
      return `<tr>
        <td>${escapeHtml(date)}</td>
        <td><strong>${escapeHtml(transaction.title)}</strong><small>${escapeHtml(transactionDetail(transaction))}</small></td>
        <td>${escapeHtml(transactionLabel(transaction))}</td>
        <td class="amount">${escapeHtml(amountLabel(transaction))}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
  <html><head><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#18231b;margin:32px}
    .brand{display:flex;align-items:center;gap:12px;border-bottom:1px solid #dce5dc;padding-bottom:18px}
    .mark{width:44px;height:44px;background:#0b110d;border-radius:14px;display:grid;place-items:center}
    .brand-name{font-weight:800;letter-spacing:3px;font-size:18px;color:#18231b}
    .eyebrow{font-size:10px;letter-spacing:2px;color:#68766b;margin:28px 0 6px}
    h1{font-size:28px;margin:0 0 18px}.summary{display:flex;gap:12px;margin-bottom:26px}
    .metric{flex:1;padding:14px;border:1px solid #dce5dc;border-radius:12px}
    .metric span{display:block;color:#68766b;font-size:11px;margin-bottom:7px}.metric strong{font-size:16px}
    table{width:100%;border-collapse:collapse;font-size:11px}th{text-align:left;color:#68766b;font-size:9px;letter-spacing:1px;padding:10px 6px;border-bottom:1px solid #dce5dc}
    td{padding:12px 6px;border-bottom:1px solid #edf1ed;vertical-align:top}td small{display:block;color:#68766b;margin-top:4px}
    .amount{text-align:right;white-space:nowrap;font-weight:700}th:last-child{text-align:right}
    .empty{text-align:center;color:#68766b;padding:36px 0}.foot{margin-top:24px;color:#68766b;font-size:9px}
  </style></head>
  <body>
    <header class="brand"><div class="mark"><svg width="30" height="30" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="15" stroke="#71B879" stroke-width="2.4"/><path d="M12 25V17h3v8m3 0V12h3v13m3 0v-6h3v6" stroke="#F3F7F1" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="m9 30 22-21" stroke="#71B879" stroke-width="2.4" stroke-linecap="round"/></svg></div><div class="brand-name">SINOP</div></header>
    <div class="eyebrow">PERSONAL FINANCE STATEMENT</div><h1>${escapeHtml(rangeLabel)}</h1>
    <section class="summary"><div class="metric"><span>INCOME</span><strong>${escapeHtml(money(income))}</strong></div><div class="metric"><span>EXPENSES</span><strong>${escapeHtml(money(expenses))}</strong></div><div class="metric"><span>TRANSACTIONS</span><strong>${transactions.length}</strong></div></section>
    ${transactions.length ? `<table><thead><tr><th>DATE</th><th>DESCRIPTION</th><th>TYPE</th><th>AMOUNT</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="empty">${escapeHtml(emptyMessage)}</p>`}
    <p class="foot">Generated locally by Sinop · Amounts shown in PHP</p>
  </body></html>`;
}

async function shareStatementPdf(html: string, filenamePrefix: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) {
    throw new Error('The PDF could not be generated.');
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is not available on this device.');
  }
  const shareFile = new File(Paths.cache, `${filenamePrefix}-${Date.now()}.pdf`);
  await writeAsStringAsync(shareFile.uri, base64, {
    encoding: EncodingType.Base64,
  });
  await Sharing.shareAsync(shareFile.uri, {
    dialogTitle: 'Share your Sinop statement',
    mimeType: 'application/pdf',
    UTI: '.pdf',
  });
}

function formatRangeKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export async function exportMonthlyStatement(
  db: SQLiteDatabase,
  year: number,
  monthIndex: number
): Promise<void> {
  const transactions = await getTransactionsForMonth(db, year, monthIndex);
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1));
  const html = statementHtml(
    transactions,
    monthLabel,
    'No transactions recorded for this month.'
  );
  await shareStatementPdf(html, `sinop-statement-${year}-${monthIndex + 1}`);
}

export async function exportStatementForRange(
  db: SQLiteDatabase,
  startDate: Date,
  endDate: Date
): Promise<void> {
  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 0, 0, 0, 0);
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999);
  if (start.getTime() > end.getTime()) {
    throw new Error('Start date must be on or before end date.');
  }
  const all = await getAllTransactions(db);
  const transactions = all.filter(
    (item) => item.timestamp >= start.getTime() && item.timestamp <= end.getTime()
  );
  const fmt = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const rangeLabel = `${fmt.format(start)} – ${fmt.format(end)}`;
  const html = statementHtml(
    transactions,
    rangeLabel,
    'No transactions recorded for this date range.'
  );
  await shareStatementPdf(
    html,
    `sinop-statement-${formatRangeKey(start)}-to-${formatRangeKey(end)}`
  );
}
