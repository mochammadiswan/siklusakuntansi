import {
  Account,
  CashFlowItem,
  ClosingEntryGenerated,
  CompanyPeriod,
  ComputedCycle,
  FinancialStatementsData,
  GeneralLedgerAccount,
  JournalEntry,
  LedgerTransactionRow,
  PostClosingRow,
  StatementLineItem,
  WorksheetRow,
  WorksheetTotals,
} from '../types/accounting';

export function formatIDR(amount: number, showZeroDash = false): string {
  if (showZeroDash && Math.abs(amount) < 0.01) {
    return '—';
  }
  const absVal = Math.round(Math.abs(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(absVal);
  if (amount < -0.01) {
    return `(Rp ${formatted})`;
  }
  return `Rp ${formatted}`;
}

export function formatNumber(amount: number, showZeroDash = true): string {
  if (showZeroDash && Math.abs(amount) < 0.01) {
    return '—';
  }
  const absVal = Math.round(Math.abs(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(absVal);
  if (amount < -0.01) {
    return `(${formatted})`;
  }
  return formatted;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const m = parseInt(parts[1], 10) - 1;
  return `${parts[2]} ${months[m] ?? parts[1]} ${parts[0]}`;
}

export function computeAccountingCycle(period: CompanyPeriod): ComputedCycle {
  const accountMap: Record<string, Account> = {};
  for (const acc of period.accounts) {
    accountMap[acc.code] = acc;
  }

  // Sort entries chronologically, UMUM before PENYESUAIAN on same date
  const sortedEntries = [...period.entries].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.type !== b.type) return a.type === 'UMUM' ? -1 : 1;
    return a.ref.localeCompare(b.ref);
  });

  // 1. Build General Ledger (Buku Besar) including both UMUM and PENYESUAIAN
  const ledgerMap: Record<string, GeneralLedgerAccount> = {};
  for (const acc of period.accounts) {
    const openD = acc.openingDebit ?? 0;
    const openC = acc.openingCredit ?? 0;
    const openingBalance =
      acc.normalBalance === 'DEBIT' ? openD - openC : openC - openD;

    ledgerMap[acc.code] = {
      account: acc,
      openingBalance,
      rows: [],
      totalDebit: openD,
      totalCredit: openC,
      endingDebit: 0,
      endingCredit: 0,
      endingSigned: openingBalance,
    };
  }

  for (const entry of sortedEntries) {
    for (const line of entry.lines) {
      const target = ledgerMap[line.accountCode];
      if (!target) continue;
      if (line.debit === 0 && line.credit === 0) continue;

      const delta =
        target.account.normalBalance === 'DEBIT'
          ? line.debit - line.credit
          : line.credit - line.debit;

      target.endingSigned += delta;
      target.totalDebit += line.debit;
      target.totalCredit += line.credit;

      const row: LedgerTransactionRow = {
        entryId: entry.id,
        date: entry.date,
        ref: entry.ref,
        description: entry.description,
        type: entry.type,
        debit: line.debit,
        credit: line.credit,
        balance: target.endingSigned,
      };
      target.rows.push(row);
    }
  }

  const ledger: GeneralLedgerAccount[] = period.accounts
    .map((acc) => {
      const item = ledgerMap[acc.code];
      if (acc.normalBalance === 'DEBIT') {
        if (item.endingSigned >= 0) {
          item.endingDebit = item.endingSigned;
          item.endingCredit = 0;
        } else {
          item.endingDebit = 0;
          item.endingCredit = Math.abs(item.endingSigned);
        }
      } else {
        if (item.endingSigned >= 0) {
          item.endingCredit = item.endingSigned;
          item.endingDebit = 0;
        } else {
          item.endingCredit = 0;
          item.endingDebit = Math.abs(item.endingSigned);
        }
      }
      return item;
    })
    .sort((a, b) => a.account.code.localeCompare(b.account.code));

  // 2. Build 10-Column Worksheet (Neraca Lajur)
  const worksheetRows: WorksheetRow[] = [];
  const worksheetTotals: WorksheetTotals = {
    nsDebit: 0,
    nsKredit: 0,
    adjDebit: 0,
    adjKredit: 0,
    nssdDebit: 0,
    nssdKredit: 0,
    lrDebit: 0,
    lrKredit: 0,
    neracaDebit: 0,
    neracaKredit: 0,
    netIncome: 0,
  };

  for (const acc of [...period.accounts].sort((a, b) => a.code.localeCompare(b.code))) {
    const openD = acc.openingDebit ?? 0;
    const openC = acc.openingCredit ?? 0;

    let umumD = openD;
    let umumC = openC;
    let adjD = 0;
    let adjC = 0;

    for (const entry of sortedEntries) {
      for (const line of entry.lines) {
        if (line.accountCode !== acc.code) continue;
        if (entry.type === 'UMUM') {
          umumD += line.debit;
          umumC += line.credit;
        } else {
          adjD += line.debit;
          adjC += line.credit;
        }
      }
    }

    // Skip completely unused accounts
    if (umumD === 0 && umumC === 0 && adjD === 0 && adjC === 0) {
      continue;
    }

    const nsNet = umumD - umumC;
    const nsDebit = nsNet > 0 ? nsNet : 0;
    const nsKredit = nsNet < 0 ? Math.abs(nsNet) : 0;

    const adjDebit = adjD;
    const adjKredit = adjC;

    const nssdNet = nsDebit - nsKredit + (adjDebit - adjKredit);
    const nssdDebit = nssdNet > 0 ? nssdNet : 0;
    const nssdKredit = nssdNet < 0 ? Math.abs(nssdNet) : 0;

    const isNominal = acc.category === 'PENDAPATAN' || acc.category === 'BEBAN';
    const lrDebit = isNominal ? nssdDebit : 0;
    const lrKredit = isNominal ? nssdKredit : 0;
    const neracaDebit = !isNominal ? nssdDebit : 0;
    const neracaKredit = !isNominal ? nssdKredit : 0;

    worksheetRows.push({
      account: acc,
      nsDebit,
      nsKredit,
      adjDebit,
      adjKredit,
      nssdDebit,
      nssdKredit,
      lrDebit,
      lrKredit,
      neracaDebit,
      neracaKredit,
    });

    worksheetTotals.nsDebit += nsDebit;
    worksheetTotals.nsKredit += nsKredit;
    worksheetTotals.adjDebit += adjDebit;
    worksheetTotals.adjKredit += adjKredit;
    worksheetTotals.nssdDebit += nssdDebit;
    worksheetTotals.nssdKredit += nssdKredit;
    worksheetTotals.lrDebit += lrDebit;
    worksheetTotals.lrKredit += lrKredit;
    worksheetTotals.neracaDebit += neracaDebit;
    worksheetTotals.neracaKredit += neracaKredit;
  }

  worksheetTotals.netIncome = worksheetTotals.lrKredit - worksheetTotals.lrDebit;

  // 3. Financial Statements
  const revenues: StatementLineItem[] = [];
  const expenses: StatementLineItem[] = [];
  const currentAssets: StatementLineItem[] = [];
  const fixedAssets: StatementLineItem[] = [];
  const liabilities: StatementLineItem[] = [];

  let beginningCapital = 0;
  let capitalAdditions = 0;
  let drawings = 0; // Prive

  // Inspect capital & drawing movements (including opening balances)
  const modalAccount = accountMap['301'];
  if (modalAccount) {
    beginningCapital = (modalAccount.openingCredit ?? 0) - (modalAccount.openingDebit ?? 0);
  }
  const priveAccount = accountMap['302'];
  if (priveAccount) {
    drawings += (priveAccount.openingDebit ?? 0) - (priveAccount.openingCredit ?? 0);
  }

  for (const entry of sortedEntries) {
    for (const line of entry.lines) {
      if (line.accountCode === '301') {
        // Distinguish opening contribution vs subsequent equity changes
        capitalAdditions += line.credit - line.debit;
      }
      if (line.accountCode === '302') {
        drawings += line.debit - line.credit;
      }
    }
  }

  // If beginningCapital is 0 and capitalAdditions > 0 (new business started in period),
  // keep beginningCapital = 0 and capitalAdditions = full investment so Equity statement reads clearly!
  for (const row of worksheetRows) {
    const acc = row.account;

    if (acc.category === 'PENDAPATAN') {
      const amount = row.nssdKredit - row.nssdDebit;
      if (Math.abs(amount) < 0.01) continue;
      revenues.push({
        code: acc.code,
        name: acc.name,
        amount,
        isContra: Boolean(acc.isContra || acc.normalBalance === 'DEBIT'),
      });
    } else if (acc.category === 'BEBAN') {
      const amount = row.nssdDebit - row.nssdKredit;
      if (Math.abs(amount) < 0.01) continue;
      expenses.push({
        code: acc.code,
        name: acc.name,
        amount,
        isContra: Boolean(acc.isContra || acc.normalBalance === 'KREDIT'),
      });
    } else if (acc.category === 'ASET') {
      const amount = row.nssdDebit - row.nssdKredit;
      if (Math.abs(amount) < 0.01) continue;
      const isContraAsset = Boolean(acc.isContra || acc.normalBalance === 'KREDIT');
      if (acc.subCategory === 'Aset Tetap') {
        fixedAssets.push({
          code: acc.code,
          name: acc.name,
          amount,
          isContra: isContraAsset,
        });
      } else {
        currentAssets.push({
          code: acc.code,
          name: acc.name,
          amount,
          isContra: isContraAsset,
        });
      }
    } else if (acc.category === 'LIABILITAS') {
      const amount = row.nssdKredit - row.nssdDebit;
      if (Math.abs(amount) < 0.01) continue;
      liabilities.push({
        code: acc.code,
        name: acc.name,
        amount,
        isContra: Boolean(acc.isContra || acc.normalBalance === 'DEBIT'),
      });
    }
  }

  const totalRevenue = revenues.reduce((s, i) => s + i.amount, 0);
  const totalExpense = expenses.reduce((s, i) => s + i.amount, 0);
  const netIncome = totalRevenue - totalExpense;
  const endingCapital = beginningCapital + capitalAdditions + netIncome - drawings;

  // Include any additional equity accounts besides 301 & 302 if user created them
  const extraEquityRows = worksheetRows.filter(
    (r) => r.account.category === 'EKUITAS' && r.account.code !== '301' && r.account.code !== '302'
  );
  const extraEquityNet = extraEquityRows.reduce(
    (s, r) => s + (r.nssdKredit - r.nssdDebit),
    0
  );
  const totalEndingEquity = endingCapital + extraEquityNet;

  const totalCurrentAssets = currentAssets.reduce((s, i) => s + i.amount, 0);
  const totalFixedAssetsNet = fixedAssets.reduce((s, i) => s + i.amount, 0);
  const totalAssets = totalCurrentAssets + totalFixedAssetsNet;
  const totalLiabilities = liabilities.reduce((s, i) => s + i.amount, 0);

  const equityAccountsDetail: StatementLineItem[] = [
    {
      code: '301',
      name: modalAccount ? `${modalAccount.name} (Akhir)` : 'Modal Akhir Pemilik',
      amount: endingCapital,
    },
    ...extraEquityRows.map((r) => ({
      code: r.account.code,
      name: r.account.name,
      amount: r.nssdKredit - r.nssdDebit,
    })),
  ];

  // 4. Cash Flow Statement (Direct Method from Cash/Bank Journal Lines)
  const beginningCash = period.accounts
    .filter((a) => a.isCash)
    .reduce((s, a) => s + ((a.openingDebit ?? 0) - (a.openingCredit ?? 0)), 0);

  const operatingItems: CashFlowItem[] = [];
  const investingItems: CashFlowItem[] = [];
  const financingItems: CashFlowItem[] = [];

  for (const entry of sortedEntries) {
    const cashLines = entry.lines.filter((l) => accountMap[l.accountCode]?.isCash);
    if (cashLines.length === 0) continue;

    const netCashForEntry = cashLines.reduce((s, l) => s + (l.debit - l.credit), 0);
    if (Math.abs(netCashForEntry) < 0.01) continue; // Internal cash transfer (Kas <-> Bank) nets to 0

    const nonCashLines = entry.lines.filter((l) => !accountMap[l.accountCode]?.isCash);
    if (nonCashLines.length === 0) continue;

    // Classify based on primary non-cash counterpart
    let activity: 'OPERATING' | 'INVESTING' | 'FINANCING' = 'OPERATING';
    for (const ncl of nonCashLines) {
      const acc = accountMap[ncl.accountCode];
      if (!acc) continue;
      if (acc.category === 'ASET' && acc.subCategory === 'Aset Tetap') {
        activity = 'INVESTING';
        break;
      }
      if (acc.category === 'EKUITAS' || acc.code === '211') {
        activity = 'FINANCING';
        break;
      }
    }

    const item: CashFlowItem = {
      id: entry.id,
      date: entry.date,
      description: `${entry.ref} — ${entry.description}`,
      amount: netCashForEntry,
    };

    if (activity === 'INVESTING') investingItems.push(item);
    else if (activity === 'FINANCING') financingItems.push(item);
    else operatingItems.push(item);
  }

  const netOperating = operatingItems.reduce((s, i) => s + i.amount, 0);
  const netInvesting = investingItems.reduce((s, i) => s + i.amount, 0);
  const netFinancing = financingItems.reduce((s, i) => s + i.amount, 0);
  const netCashChange = netOperating + netInvesting + netFinancing;
  const endingCash = beginningCash + netCashChange;

  const statements: FinancialStatementsData = {
    incomeStatement: {
      revenues,
      expenses,
      totalRevenue,
      totalExpense,
      netIncome,
    },
    equityStatement: {
      beginningCapital,
      capitalAdditions,
      netIncome,
      drawings,
      endingCapital,
    },
    balanceSheet: {
      currentAssets,
      fixedAssets,
      totalCurrentAssets,
      totalFixedAssetsNet,
      totalAssets,
      liabilities,
      totalLiabilities,
      endingEquity: totalEndingEquity,
      equityAccountsDetail,
      totalLiabilitiesAndEquity: totalLiabilities + totalEndingEquity,
    },
    cashFlow: {
      beginningCash,
      operatingItems,
      investingItems,
      financingItems,
      netOperating,
      netInvesting,
      netFinancing,
      netCashChange,
      endingCash,
    },
  };

  // 5. Closing Entries (Jurnal Penutup)
  const closingEntries: ClosingEntryGenerated[] = [];
  if (revenues.length > 0) {
    closingEntries.push({
      ref: 'JP-001',
      title: '1. Menutup Akun Pendapatan',
      description: 'Memindahkan seluruh saldo pendapatan ke Ikhtisar Laba Rugi',
      lines: [
        ...revenues.map((r) => ({
          accountCode: r.code,
          accountName: r.name,
          debit: r.amount > 0 ? r.amount : 0,
          credit: r.amount < 0 ? Math.abs(r.amount) : 0,
        })),
        {
          accountCode: '399',
          accountName: 'Ikhtisar Laba Rugi',
          debit: totalRevenue < 0 ? Math.abs(totalRevenue) : 0,
          credit: totalRevenue > 0 ? totalRevenue : 0,
        },
      ],
    });
  }

  if (expenses.length > 0) {
    closingEntries.push({
      ref: 'JP-002',
      title: '2. Menutup Akun Beban',
      description: 'Memindahkan seluruh saldo beban usaha ke Ikhtisar Laba Rugi',
      lines: [
        {
          accountCode: '399',
          accountName: 'Ikhtisar Laba Rugi',
          debit: totalExpense > 0 ? totalExpense : 0,
          credit: totalExpense < 0 ? Math.abs(totalExpense) : 0,
        },
        ...expenses.map((e) => ({
          accountCode: e.code,
          accountName: e.name,
          debit: e.amount < 0 ? Math.abs(e.amount) : 0,
          credit: e.amount > 0 ? e.amount : 0,
        })),
      ],
    });
  }

  if (Math.abs(netIncome) >= 0.01) {
    closingEntries.push({
      ref: 'JP-003',
      title: netIncome >= 0 ? '3. Menutup Laba Bersih ke Modal' : '3. Menutup Rugi Bersih ke Modal',
      description:
        netIncome >= 0
          ? 'Memindahkan saldo laba bersih periode berjalan ke Modal Pemilik'
          : 'Memindahkan saldo rugi bersih periode berjalan ke Modal Pemilik',
      lines:
        netIncome >= 0
          ? [
              { accountCode: '399', accountName: 'Ikhtisar Laba Rugi', debit: netIncome, credit: 0 },
              { accountCode: '301', accountName: modalAccount?.name || 'Modal Pemilik', debit: 0, credit: netIncome },
            ]
          : [
              { accountCode: '301', accountName: modalAccount?.name || 'Modal Pemilik', debit: Math.abs(netIncome), credit: 0 },
              { accountCode: '399', accountName: 'Ikhtisar Laba Rugi', debit: 0, credit: Math.abs(netIncome) },
            ],
    });
  }

  if (Math.abs(drawings) >= 0.01) {
    closingEntries.push({
      ref: 'JP-004',
      title: '4. Menutup Akun Prive ke Modal',
      description: 'Mengurangi saldo Modal Pemilik sebesar penarikan pribadi (Prive)',
      lines:
        drawings >= 0
          ? [
              { accountCode: '301', accountName: modalAccount?.name || 'Modal Pemilik', debit: drawings, credit: 0 },
              { accountCode: '302', accountName: priveAccount?.name || 'Prive Pemilik', debit: 0, credit: drawings },
            ]
          : [
              { accountCode: '302', accountName: priveAccount?.name || 'Prive Pemilik', debit: Math.abs(drawings), credit: 0 },
              { accountCode: '301', accountName: modalAccount?.name || 'Modal Pemilik', debit: 0, credit: Math.abs(drawings) },
            ],
    });
  }

  // 6. Post-Closing Trial Balance (Neraca Saldo Setelah Penutupan)
  const postClosingRows: PostClosingRow[] = [];
  let pcDebit = 0;
  let pcCredit = 0;

  for (const row of worksheetRows) {
    const acc = row.account;
    if (acc.category === 'PENDAPATAN' || acc.category === 'BEBAN') continue;
    if (acc.code === '302') continue; // Prive is closed

    let d = row.nssdDebit;
    let c = row.nssdKredit;

    if (acc.code === '301') {
      if (endingCapital >= 0) {
        d = 0;
        c = endingCapital;
      } else {
        d = Math.abs(endingCapital);
        c = 0;
      }
    }

    if (d === 0 && c === 0) continue;
    postClosingRows.push({ account: acc, debit: d, credit: c });
    pcDebit += d;
    pcCredit += c;
  }

  // If 301 wasn't in worksheetRows directly (e.g., only revenues/expenses were entered), add it if endingCapital != 0
  if (!postClosingRows.some((r) => r.account.code === '301') && Math.abs(endingCapital) >= 0.01 && modalAccount) {
    const d = endingCapital < 0 ? Math.abs(endingCapital) : 0;
    const c = endingCapital >= 0 ? endingCapital : 0;
    postClosingRows.push({ account: modalAccount, debit: d, credit: c });
    pcDebit += d;
    pcCredit += c;
    postClosingRows.sort((a, b) => a.account.code.localeCompare(b.account.code));
  }

  return {
    ledger,
    ledgerMap,
    worksheetRows,
    worksheetTotals,
    statements,
    closingEntries,
    postClosingRows,
    postClosingTotals: { debit: pcDebit, credit: pcCredit },
    equation: {
      totalAssets,
      totalLiabilities,
      totalEquity: totalEndingEquity,
      isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEndingEquity)) < 1,
    },
  };
}

export function getNextRefNumber(entries: JournalEntry[], type: 'UMUM' | 'PENYESUAIAN'): string {
  const prefix = type === 'UMUM' ? 'JU-' : 'AJP-';
  const count = entries.filter((e) => e.type === type).length + 1;
  return `${prefix}${String(count).padStart(3, '0')}`;
}

export function getNextCashRefNumber(
  entries: JournalEntry[],
  mode: 'MASUK' | 'KELUAR'
): string {
  const prefix = mode === 'MASUK' ? 'BKM-' : 'BKK-';
  let maxNum = 0;
  for (const e of entries) {
    if (e.ref.toUpperCase().startsWith(prefix)) {
      const parsed = parseInt(e.ref.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export interface CashEntrySummary {
  direction: 'MASUK' | 'KELUAR';
  amount: number;
  cashAccountCodes: string[];
  counterpartLines: { accountCode: string; amount: number }[];
}

export function summarizeCashEntry(
  entry: JournalEntry,
  accountMap: Record<string, Account>
): CashEntrySummary | null {
  if (entry.type !== 'UMUM') return null;
  const cashLines = entry.lines.filter((l) => accountMap[l.accountCode]?.isCash);
  if (cashLines.length === 0) return null;

  const netCash = cashLines.reduce((sum, l) => sum + (l.debit - l.credit), 0);
  if (Math.abs(netCash) < 0.01) return null;

  const direction: 'MASUK' | 'KELUAR' = netCash > 0 ? 'MASUK' : 'KELUAR';
  const cashAccountCodes = Array.from(new Set(cashLines.map((l) => l.accountCode)));
  const counterpartLines = entry.lines
    .filter((l) => !accountMap[l.accountCode]?.isCash)
    .map((l) => ({
      accountCode: l.accountCode,
      amount: direction === 'MASUK' ? l.credit : l.debit,
    }))
    .filter((l) => l.amount > 0);

  return {
    direction,
    amount: Math.abs(netCash),
    cashAccountCodes,
    counterpartLines,
  };
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
