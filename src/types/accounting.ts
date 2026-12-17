export type AccountCategory =
  | 'ASET'
  | 'LIABILITAS'
  | 'EKUITAS'
  | 'PENDAPATAN'
  | 'BEBAN';

export type NormalBalance = 'DEBIT' | 'KREDIT';

export type JournalType = 'UMUM' | 'PENYESUAIAN';

export type CycleStageId =
  | 'siklus'
  | 'kas-masuk'
  | 'kas-keluar'
  | 'jurnal-umum'
  | 'buku-besar'
  | 'neraca-saldo'
  | 'penyesuaian'
  | 'neraca-lajur'
  | 'laporan-keuangan'
  | 'penutup'
  | 'profil-perusahaan';

export interface Account {
  code: string;
  name: string;
  category: AccountCategory;
  subCategory: string;
  normalBalance: NormalBalance;
  isContra?: boolean;
  isCash?: boolean;
  openingDebit?: number;
  openingCredit?: number;
}

export interface JournalLine {
  id: string;
  accountCode: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  ref: string; // e.g., JU-001 or AJP-001
  description: string;
  type: JournalType;
  lines: JournalLine[];
}

export type UserRole = 'admin' | 'akuntan' | 'manajer';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface CompanyPeriod {
  id: string;
  ownerId?: string;
  status?: 'aktif' | 'ditutup';
  companyName: string;
  businessType: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  accounts: Account[];
  entries: JournalEntry[];
}

export interface DateRangeSettings {
  enabled: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface CompanyProfile {
  companyName: string;
  legalEntity: string;
  businessType: string;
  npwp: string;
  nib: string;
  establishedDate: string; // YYYY-MM-DD or ''
  address: string;
  city: string;
  province: string;
  postalCode: string;
  phone: string;
  email: string;
  website: string;
  directorName: string;
  directorTitle: string;
  accountantName: string;
  accountantTitle: string;
  accountingStandard: string;
  currency: string;
  fiscalYearStart: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  isSavedToCloud?: boolean;
  updatedAtIso?: string;
}

export interface LedgerTransactionRow {
  entryId: string;
  date: string;
  ref: string;
  description: string;
  type: JournalType;
  debit: number;
  credit: number;
  balance: number; // positive means normal balance direction, negative means opposite
}

export interface GeneralLedgerAccount {
  account: Account;
  openingBalance: number; // signed according to normalBalance
  rows: LedgerTransactionRow[];
  totalDebit: number;
  totalCredit: number;
  endingDebit: number;
  endingCredit: number;
  endingSigned: number;
}

export interface WorksheetRow {
  account: Account;
  nsDebit: number;
  nsKredit: number;
  adjDebit: number;
  adjKredit: number;
  nssdDebit: number;
  nssdKredit: number;
  lrDebit: number;
  lrKredit: number;
  neracaDebit: number;
  neracaKredit: number;
}

export interface WorksheetTotals {
  nsDebit: number;
  nsKredit: number;
  adjDebit: number;
  adjKredit: number;
  nssdDebit: number;
  nssdKredit: number;
  lrDebit: number;
  lrKredit: number;
  neracaDebit: number;
  neracaKredit: number;
  netIncome: number; // positive = laba, negative = rugi
}

export interface StatementLineItem {
  code: string;
  name: string;
  amount: number;
  isContra?: boolean;
}

export interface CashFlowItem {
  id: string;
  date: string;
  description: string;
  amount: number; // positive = inflow, negative = outflow
}

export interface FinancialStatementsData {
  incomeStatement: {
    revenues: StatementLineItem[];
    expenses: StatementLineItem[];
    totalRevenue: number;
    totalExpense: number;
    netIncome: number;
  };
  equityStatement: {
    beginningCapital: number;
    capitalAdditions: number;
    netIncome: number;
    drawings: number; // Prive
    endingCapital: number;
  };
  balanceSheet: {
    currentAssets: StatementLineItem[];
    fixedAssets: StatementLineItem[];
    totalCurrentAssets: number;
    totalFixedAssetsNet: number;
    totalAssets: number;
    liabilities: StatementLineItem[];
    totalLiabilities: number;
    endingEquity: number;
    equityAccountsDetail: StatementLineItem[];
    totalLiabilitiesAndEquity: number;
  };
  cashFlow: {
    beginningCash: number;
    operatingItems: CashFlowItem[];
    investingItems: CashFlowItem[];
    financingItems: CashFlowItem[];
    netOperating: number;
    netInvesting: number;
    netFinancing: number;
    netCashChange: number;
    endingCash: number;
  };
}

export interface ClosingEntryGenerated {
  ref: string;
  title: string;
  description: string;
  lines: { accountCode: string; accountName: string; debit: number; credit: number }[];
}

export interface PostClosingRow {
  account: Account;
  debit: number;
  credit: number;
}

export interface ComputedCycle {
  ledger: GeneralLedgerAccount[];
  ledgerMap: Record<string, GeneralLedgerAccount>;
  worksheetRows: WorksheetRow[];
  worksheetTotals: WorksheetTotals;
  statements: FinancialStatementsData;
  closingEntries: ClosingEntryGenerated[];
  postClosingRows: PostClosingRow[];
  postClosingTotals: { debit: number; credit: number };
  equation: {
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
    isBalanced: boolean;
  };
}
