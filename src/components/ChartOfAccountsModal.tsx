import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Account,
  AccountCategory,
  JournalEntry,
  NormalBalance,
} from '../types/accounting';
import { formatIDR } from '../utils/accountingEngine';

interface ChartOfAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  entries: JournalEntry[];
  canEdit: boolean;
  onAddAccount: (account: Account) => Promise<void> | void;
  onUpdateAccount: (oldCode: string, account: Account) => Promise<void> | void;
  onDeleteAccount: (code: string) => Promise<void> | void;
  onSaveOpeningBalances: (updatedAccounts: Account[]) => Promise<void> | void;
}

type CoaTab = 'kelola' | 'saldo-awal';
type OpeningScopeFilter = 'RIIL' | 'SEMUA';

interface OpeningDraftItem {
  amount: string;
  side: NormalBalance;
}

const CATEGORY_OPTIONS: {
  value: AccountCategory;
  label: string;
  defaultNormal: NormalBalance;
  defaultSub: string;
}[] = [
  { value: 'ASET', label: 'Aset', defaultNormal: 'DEBIT', defaultSub: 'Aset Lancar' },
  {
    value: 'LIABILITAS',
    label: 'Liabilitas',
    defaultNormal: 'KREDIT',
    defaultSub: 'Liabilitas Jangka Pendek',
  },
  {
    value: 'EKUITAS',
    label: 'Ekuitas',
    defaultNormal: 'KREDIT',
    defaultSub: 'Modal Disetor',
  },
  {
    value: 'PENDAPATAN',
    label: 'Pendapatan',
    defaultNormal: 'KREDIT',
    defaultSub: 'Pendapatan Usaha',
  },
  { value: 'BEBAN', label: 'Beban', defaultNormal: 'DEBIT', defaultSub: 'Beban Usaha' },
];

const REAL_CATEGORIES: AccountCategory[] = ['ASET', 'LIABILITAS', 'EKUITAS'];

function parseAmountInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function getAccountOpeningSummary(acc: Account): {
  amount: number;
  side: NormalBalance;
  debit: number;
  credit: number;
} {
  const d = Math.max(0, Math.round(Number(acc.openingDebit ?? 0)));
  const c = Math.max(0, Math.round(Number(acc.openingCredit ?? 0)));
  const net = d - c;
  if (net > 0) {
    return { amount: net, side: 'DEBIT', debit: net, credit: 0 };
  }
  if (net < 0) {
    return { amount: Math.abs(net), side: 'KREDIT', debit: 0, credit: Math.abs(net) };
  }
  return { amount: 0, side: acc.normalBalance, debit: 0, credit: 0 };
}

function buildOpeningDrafts(accounts: Account[]): Record<string, OpeningDraftItem> {
  const map: Record<string, OpeningDraftItem> = {};
  for (const acc of accounts) {
    const info = getAccountOpeningSummary(acc);
    map[acc.code] = {
      amount: info.amount > 0 ? String(info.amount) : '',
      side: info.side,
    };
  }
  return map;
}

function isContraByDefault(category: AccountCategory, normalBalance: NormalBalance): boolean {
  const meta = CATEGORY_OPTIONS.find((c) => c.value === category);
  if (!meta) return false;
  return meta.defaultNormal !== normalBalance;
}

export const ChartOfAccountsModal: React.FC<ChartOfAccountsModalProps> = ({
  isOpen,
  onClose,
  accounts,
  entries,
  canEdit,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onSaveOpeningBalances,
}) => {
  const [activeTab, setActiveTab] = useState<CoaTab>('kelola');
  const [openingFilter, setOpeningFilter] = useState<OpeningScopeFilter>('RIIL');
  const [search, setSearch] = useState('');
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  // Add / Edit single account form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AccountCategory>('ASET');
  const [subCategory, setSubCategory] = useState('Aset Lancar');
  const [normalBalance, setNormalBalance] = useState<NormalBalance>('DEBIT');
  const [isCash, setIsCash] = useState(false);
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingSide, setOpeningSide] = useState<NormalBalance>('DEBIT');

  // Bulk opening balance draft state
  const [openingDrafts, setOpeningDrafts] = useState<Record<string, OpeningDraftItem>>(() =>
    buildOpeningDrafts(accounts)
  );

  const [saving, setSaving] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const usageCountMap = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of entries) {
      const seenInEntry = new Set<string>();
      for (const line of entry.lines) {
        if (!seenInEntry.has(line.accountCode)) {
          counts[line.accountCode] = (counts[line.accountCode] ?? 0) + 1;
          seenInEntry.add(line.accountCode);
        }
      }
    }
    return counts;
  }, [entries]);

  const resetForm = () => {
    setEditingCode(null);
    setCode('');
    setName('');
    setCategory('ASET');
    setSubCategory('Aset Lancar');
    setNormalBalance('DEBIT');
    setIsCash(false);
    setOpeningAmount('');
    setOpeningSide('DEBIT');
    setError('');
  };

  useEffect(() => {
    if (isOpen) {
      setOpeningDrafts(buildOpeningDrafts(accounts));
    } else {
      resetForm();
      setActiveTab('kelola');
      setOpeningFilter('RIIL');
      setConfirmDeleteCode(null);
      setFeedback('');
      setSearch('');
    }
  }, [isOpen, accounts]);

  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  // Totals from live accounts (tab kelola) or drafts (tab saldo-awal)
  const openingTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let filledCount = 0;

    if (activeTab === 'saldo-awal') {
      for (const acc of accounts) {
        const draft = openingDrafts[acc.code];
        const amt = draft ? parseAmountInput(draft.amount) : 0;
        const side = draft ? draft.side : acc.normalBalance;
        if (amt > 0) {
          filledCount += 1;
          if (side === 'DEBIT') debit += amt;
          else credit += amt;
        }
      }
    } else {
      for (const acc of accounts) {
        const info = getAccountOpeningSummary(acc);
        if (info.amount > 0) {
          filledCount += 1;
          debit += info.debit;
          credit += info.credit;
        }
      }
    }

    const diff = debit - credit;
    return {
      debit,
      credit,
      diff,
      absDiff: Math.abs(diff),
      isBalanced: Math.abs(diff) < 1,
      filledCount,
    };
  }, [accounts, activeTab, openingDrafts]);

  const hasUnsavedBulkChanges = useMemo(() => {
    for (const acc of accounts) {
      const current = getAccountOpeningSummary(acc);
      const draft = openingDrafts[acc.code];
      const draftAmt = draft ? parseAmountInput(draft.amount) : 0;
      const draftSide = draft ? draft.side : acc.normalBalance;
      const draftDebit = draftSide === 'DEBIT' ? draftAmt : 0;
      const draftCredit = draftSide === 'KREDIT' ? draftAmt : 0;
      if (draftDebit !== current.debit || draftCredit !== current.credit) {
        return true;
      }
    }
    return false;
  }, [accounts, openingDrafts]);

  const modalAccountExists = useMemo(
    () => accounts.some((a) => a.code === '301'),
    [accounts]
  );

  if (!isOpen) return null;

  const filtered = sortedAccounts.filter((a) => {
    if (
      activeTab === 'saldo-awal' &&
      openingFilter === 'RIIL' &&
      !REAL_CATEGORIES.includes(a.category)
    ) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.code.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.subCategory.toLowerCase().includes(q)
    );
  });

  const handleCategoryChange = (nextCat: AccountCategory) => {
    setCategory(nextCat);
    const meta = CATEGORY_OPTIONS.find((c) => c.value === nextCat);
    if (meta) {
      setNormalBalance(meta.defaultNormal);
      setOpeningSide(meta.defaultNormal);
      setSubCategory(meta.defaultSub);
    }
    if (nextCat !== 'ASET') {
      setIsCash(false);
    }
  };

  const handleNormalBalanceChange = (nextNormal: NormalBalance) => {
    setNormalBalance(nextNormal);
    setOpeningSide(nextNormal);
  };

  const handleStartEdit = (acc: Account) => {
    const opening = getAccountOpeningSummary(acc);
    setActiveTab('kelola');
    setError('');
    setFeedback('');
    setConfirmDeleteCode(null);
    setEditingCode(acc.code);
    setCode(acc.code);
    setName(acc.name);
    setCategory(acc.category);
    setSubCategory(acc.subCategory);
    setNormalBalance(acc.normalBalance);
    setIsCash(Boolean(acc.isCash));
    setOpeningAmount(opening.amount > 0 ? String(opening.amount) : '');
    setOpeningSide(opening.side);
  };

  const handleRequestDelete = (acc: Account) => {
    setError('');
    setFeedback('');
    const usageCount = usageCountMap[acc.code] ?? 0;
    const hasOpening = (acc.openingDebit ?? 0) !== 0 || (acc.openingCredit ?? 0) !== 0;

    if (usageCount > 0) {
      setConfirmDeleteCode(null);
      setError(
        `Akun ${acc.code} (${acc.name}) tidak dapat dihapus karena masih dipakai pada ${usageCount} entri jurnal.`
      );
      return;
    }
    if (hasOpening) {
      setConfirmDeleteCode(null);
      setError(
        `Akun ${acc.code} (${acc.name}) memiliki saldo awal periode. Nolkan saldo awalnya terlebih dahulu jika ingin menghapus akun ini.`
      );
      return;
    }
    setConfirmDeleteCode(acc.code);
  };

  const handleConfirmDelete = async (acc: Account) => {
    setError('');
    setFeedback('');
    setDeletingCode(acc.code);
    try {
      await onDeleteAccount(acc.code);
      if (editingCode === acc.code) {
        resetForm();
      }
      setConfirmDeleteCode(null);
      setFeedback(`Akun ${acc.code} — ${acc.name} berhasil dihapus.`);
    } catch (err) {
      setConfirmDeleteCode(null);
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    } finally {
      setDeletingCode(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      setError('Kode akun dan nama akun wajib diisi.');
      return;
    }

    const duplicate = accounts.some(
      (a) => a.code === trimmedCode && a.code !== editingCode
    );
    if (duplicate) {
      setError(`Kode akun ${trimmedCode} sudah terdaftar.`);
      return;
    }

    const original = editingCode
      ? accounts.find((a) => a.code === editingCode)
      : undefined;

    const parsedOpening = parseAmountInput(openingAmount);
    const nextOpeningDebit =
      parsedOpening > 0 && openingSide === 'DEBIT' ? parsedOpening : 0;
    const nextOpeningCredit =
      parsedOpening > 0 && openingSide === 'KREDIT' ? parsedOpening : 0;

    const payload: Account = {
      ...original,
      code: trimmedCode,
      name: trimmedName,
      category,
      subCategory: subCategory.trim() || category,
      normalBalance,
      isContra: isContraByDefault(category, normalBalance),
      isCash: category === 'ASET' && isCash,
      openingDebit: nextOpeningDebit,
      openingCredit: nextOpeningCredit,
    };

    setSaving(true);
    try {
      if (editingCode) {
        await onUpdateAccount(editingCode, payload);
        setFeedback(
          parsedOpening > 0
            ? `Akun ${trimmedCode} — ${trimmedName} diperbarui dengan saldo awal ${formatIDR(parsedOpening)} (${openingSide === 'DEBIT' ? 'D' : 'K'}).`
            : `Akun ${trimmedCode} — ${trimmedName} berhasil diperbarui.`
        );
      } else {
        await onAddAccount(payload);
        setFeedback(
          parsedOpening > 0
            ? `Akun ${trimmedCode} — ${trimmedName} ditambahkan dengan saldo awal ${formatIDR(parsedOpening)} (${openingSide === 'DEBIT' ? 'D' : 'K'}).`
            : `Akun ${trimmedCode} — ${trimmedName} berhasil ditambahkan.`
        );
      }
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan bagan akun.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDraftChange = (
    accCode: string,
    patch: Partial<OpeningDraftItem>,
    fallbackSide: NormalBalance
  ) => {
    setError('');
    setFeedback('');
    setOpeningDrafts((prev) => {
      const existing = prev[accCode] ?? { amount: '', side: fallbackSide };
      return {
        ...prev,
        [accCode]: {
          ...existing,
          ...patch,
        },
      };
    });
  };

  const handleAutoBalanceToCapital = async () => {
    if (!canEdit || !modalAccountExists || openingTotals.isBalanced) return;
    setError('');
    setFeedback('');

    const modalAcc = accounts.find((a) => a.code === '301');
    if (!modalAcc) return;

    if (activeTab === 'saldo-awal') {
      const currentDraft = openingDrafts['301'] ?? { amount: '', side: 'KREDIT' };
      const currentAmt = parseAmountInput(currentDraft.amount);
      const currentSignedCredit =
        currentDraft.side === 'KREDIT' ? currentAmt : -currentAmt;
      // diff = totalDebit - totalCredit. Adding diff to Credit balances it!
      const nextSignedCredit = currentSignedCredit + openingTotals.diff;

      setOpeningDrafts((prev) => ({
        ...prev,
        '301': {
          amount: nextSignedCredit !== 0 ? String(Math.abs(nextSignedCredit)) : '',
          side: nextSignedCredit >= 0 ? 'KREDIT' : 'DEBIT',
        },
      }));
      setFeedback(
        `Saldo awal akun 301 (${modalAcc.name}) disesuaikan agar Total Debit = Total Kredit. Klik "Simpan Semua Saldo Awal" untuk menerapkan.`
      );
      return;
    }

    // In 'kelola' tab: apply directly and persist
    const currentOpening = getAccountOpeningSummary(modalAcc);
    const currentSignedCredit = currentOpening.credit - currentOpening.debit;
    const nextSignedCredit = currentSignedCredit + openingTotals.diff;
    const updatedAccounts = accounts.map((acc) => {
      if (acc.code !== '301') return acc;
      return {
        ...acc,
        openingDebit: nextSignedCredit < 0 ? Math.abs(nextSignedCredit) : 0,
        openingCredit: nextSignedCredit > 0 ? nextSignedCredit : 0,
      };
    });

    setSavingBulk(true);
    try {
      await onSaveOpeningBalances(updatedAccounts);
      setFeedback(
        `Saldo awal 301 (${modalAcc.name}) otomatis diseimbangkan menjadi ${formatIDR(
          Math.abs(nextSignedCredit)
        )} (${nextSignedCredit >= 0 ? 'K' : 'D'}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyeimbangkan saldo awal ke Modal.'
      );
    } finally {
      setSavingBulk(false);
    }
  };

  const handleSaveAllOpeningBalances = async () => {
    if (!canEdit) return;
    setError('');
    setFeedback('');

    const updatedAccounts: Account[] = accounts.map((acc) => {
      const draft = openingDrafts[acc.code];
      const amt = draft ? parseAmountInput(draft.amount) : 0;
      const side = draft ? draft.side : acc.normalBalance;
      return {
        ...acc,
        openingDebit: amt > 0 && side === 'DEBIT' ? amt : 0,
        openingCredit: amt > 0 && side === 'KREDIT' ? amt : 0,
      };
    });

    setSavingBulk(true);
    try {
      await onSaveOpeningBalances(updatedAccounts);
      if (openingTotals.isBalanced) {
        setFeedback(
          'Seluruh saldo awal berhasil disimpan dan langsung tersinkronisasi ke Buku Besar, Neraca Saldo, Neraca Lajur, dan Laporan Keuangan.'
        );
      } else {
        setFeedback(
          `Saldo awal berhasil disimpan, namun masih terdapat selisih ${formatIDR(
            openingTotals.absDiff
          )}. Seimbangkan Total Debit dan Kredit agar Neraca tidak selisih.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan saldo awal ke database.'
      );
    } finally {
      setSavingBulk(false);
    }
  };

  const handleResetOpeningDrafts = () => {
    setOpeningDrafts(buildOpeningDrafts(accounts));
    setError('');
    setFeedback('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coa-modal-title"
    >
      <div className="bg-white border border-[#E2E2DC] rounded-[24px] w-full max-w-5xl shadow-xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#EFEFEA]">
          <div>
            <h3 id="coa-modal-title" className="text-base font-bold text-[#111214]">
              Bagan Akun &amp; Saldo Awal (Chart of Accounts)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola daftar akun SAK EMKM dan saldo awal periode yang otomatis terhubung ke Buku
              Besar, Neraca Saldo, Arus Kas, dan Neraca.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F0] rounded-full">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('kelola');
                  setError('');
                  setFeedback('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'kelola'
                    ? 'bg-[#111214] text-white'
                    : 'text-slate-600 hover:text-[#111214]'
                }`}
              >
                Daftar &amp; Kelola Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('saldo-awal');
                  setOpeningDrafts(buildOpeningDrafts(accounts));
                  setError('');
                  setFeedback('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'saldo-awal'
                    ? 'bg-[#111214] text-white'
                    : 'text-slate-600 hover:text-[#111214]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                Input Saldo Awal
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 text-slate-500 hover:text-[#111214] rounded-lg hover:bg-[#F4F4F0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {/* Opening Balance Equilibrium Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  Total Saldo Awal Debit
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#111214] mt-0.5">
                  {formatIDR(openingTotals.debit)}
                </div>
              </div>
              <span className="text-[11px] font-mono font-semibold text-slate-500">DEBIT</span>
            </div>

            <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  Total Saldo Awal Kredit
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#111214] mt-0.5">
                  {formatIDR(openingTotals.credit)}
                </div>
              </div>
              <span className="text-[11px] font-mono font-semibold text-slate-500">KREDIT</span>
            </div>

            <div
              className={`border rounded-2xl px-4 py-3 flex items-center justify-between gap-2 ${
                openingTotals.filledCount === 0
                  ? 'bg-[#F7F7F4] border-[#E7E7E1]'
                  : openingTotals.isBalanced
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-600">
                  Status Keseimbangan ({openingTotals.filledCount} akun terisi)
                </div>
                {openingTotals.filledCount === 0 ? (
                  <div className="text-xs font-semibold text-slate-600 mt-0.5">
                    Belum ada saldo awal
                  </div>
                ) : openingTotals.isBalanced ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Seimbang (Debit = Kredit)
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 mt-0.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Selisih {formatIDR(openingTotals.absDiff)} (
                      {openingTotals.diff > 0 ? 'Kredit kurang' : 'Debit kurang'})
                    </span>
                  </div>
                )}
              </div>

              {canEdit && !openingTotals.isBalanced && modalAccountExists && (
                <button
                  type="button"
                  disabled={savingBulk}
                  onClick={handleAutoBalanceToCapital}
                  title="Otomatis menyesuaikan selisih saldo awal ke akun 301 Modal Pemilik"
                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#111214] hover:bg-neutral-800 text-white rounded-full whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  Seimbangkan ke 301
                </button>
              )}
            </div>
          </div>

          {activeTab === 'kelola' ? (
            <>
              {/* Add / Edit Account Form */}
              {canEdit && (
                <form
                  onSubmit={handleSubmit}
                  className={`border rounded-2xl p-4 space-y-3 transition-colors ${
                    editingCode
                      ? 'bg-[#EEFA6F]/25 border-[#111214]'
                      : 'bg-[#F7F7F4] border-[#E7E7E1]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#111214]">
                      {editingCode ? `Ubah Akun (${editingCode})` : 'Tambah Akun Baru'}
                    </div>
                    {editingCode && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="text-xs font-semibold text-slate-600 hover:text-[#111214] underline cursor-pointer"
                      >
                        Batal Ubah
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Kode (mis. 107)"
                      className="px-3 py-2 text-xs font-mono bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama Akun"
                      className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    />
                    <select
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value as AccountCategory)}
                      aria-label="Kategori Akun"
                      className="px-3 py-2 text-xs bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={subCategory}
                      onChange={(e) => setSubCategory(e.target.value)}
                      placeholder="Sub-Kategori"
                      aria-label="Sub-Kategori"
                      className="px-3 py-2 text-xs bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    />
                    <select
                      value={normalBalance}
                      onChange={(e) =>
                        handleNormalBalanceChange(e.target.value as NormalBalance)
                      }
                      aria-label="Saldo Normal"
                      className="px-3 py-2 text-xs bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    >
                      <option value="DEBIT">Normal: DEBIT</option>
                      <option value="KREDIT">Normal: KREDIT</option>
                    </select>
                  </div>

                  {/* Row 2: Saldo Awal + Account Flags + Submit */}
                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-center">
                    <div className="sm:col-span-2 relative">
                      <span className="text-[11px] font-mono text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={openingAmount}
                        onChange={(e) => setOpeningAmount(e.target.value)}
                        placeholder="Saldo Awal (opsional)"
                        aria-label="Nominal Saldo Awal"
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono tabular-nums bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                      />
                    </div>
                    <select
                      value={openingSide}
                      onChange={(e) => setOpeningSide(e.target.value as NormalBalance)}
                      aria-label="Posisi Saldo Awal"
                      className="px-3 py-2 text-xs bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214]"
                    >
                      <option value="DEBIT">Saldo Awal: DEBIT</option>
                      <option value="KREDIT">Saldo Awal: KREDIT</option>
                    </select>

                    <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        {category === 'ASET' && (
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isCash}
                              onChange={(e) => setIsCash(e.target.checked)}
                              className="rounded border-slate-300 text-[#111214] focus:ring-[#111214]"
                            />
                            <span>Akun Kas / Bank</span>
                          </label>
                        )}
                        {!REAL_CATEGORIES.includes(category) && (
                          <span className="text-[11px] text-slate-500">
                            Akun nominal biasanya bersaldo awal Rp 0
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        {editingCode && (
                          <button
                            type="button"
                            onClick={resetForm}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] border border-[#D8D8D0] bg-white rounded-full cursor-pointer"
                          >
                            Batal
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-50 rounded-full cursor-pointer whitespace-nowrap"
                        >
                          {editingCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#EEFA6F]" />
                              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5 text-[#EEFA6F]" />
                              {saving ? 'Menyimpan...' : 'Tambah Akun'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {(error || feedback) && (
                    <div className="pt-1">
                      {error && <p className="text-xs text-rose-700 font-medium">{error}</p>}
                      {feedback && (
                        <p className="text-xs text-emerald-700 font-medium">{feedback}</p>
                      )}
                    </div>
                  )}
                </form>
              )}

              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode, nama akun, atau kategori..."
                  className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E2E2DC] rounded-full focus:outline-none focus:ring-2 focus:ring-[#111214]"
                />
              </div>

              {/* Account Table */}
              <div className="border border-[#E2E2DC] rounded-2xl max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F7F4] border-b border-[#E2E2DC] text-xs font-semibold text-slate-600 z-10">
                    <tr>
                      <th className="py-2.5 px-3.5">Kode</th>
                      <th className="py-2.5 px-3.5">Nama Akun</th>
                      <th className="py-2.5 px-3.5">Kategori</th>
                      <th className="py-2.5 px-3.5">Normal</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Saldo Awal</th>
                      {canEdit && <th className="py-2.5 px-3.5 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEA] text-sm">
                    {filtered.map((acc) => {
                      const isEditingThis = editingCode === acc.code;
                      const isConfirmingDelete = confirmDeleteCode === acc.code;
                      const usageCount = usageCountMap[acc.code] ?? 0;
                      const opening = getAccountOpeningSummary(acc);
                      const hasOpening = opening.amount > 0;

                      return (
                        <tr
                          key={acc.code}
                          className={
                            isEditingThis ? 'bg-[#EEFA6F]/25' : 'hover:bg-[#F9F9F6]'
                          }
                        >
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-xs font-semibold text-[#111214] whitespace-nowrap">
                            {acc.code}
                          </td>
                          <td className="py-2.5 px-3.5 text-xs font-medium text-[#111214]">
                            <div>
                              <span>{acc.name}</span>
                              {acc.isCash && (
                                <span className="ml-1.5 text-[11px] text-slate-500">
                                  · Kas/Bank
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">{acc.subCategory}</div>
                          </td>
                          <td className="py-2.5 px-3.5 text-xs text-slate-600 whitespace-nowrap">
                            {acc.category}
                          </td>
                          <td className="py-2.5 px-3.5 text-xs font-mono text-slate-700 whitespace-nowrap">
                            {acc.normalBalance}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            {hasOpening ? (
                              <span className="font-semibold text-[#111214]">
                                {formatIDR(opening.amount)}{' '}
                                <span
                                  className={`text-[11px] font-bold ${
                                    opening.side === 'DEBIT'
                                      ? 'text-teal-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  ({opening.side === 'DEBIT' ? 'D' : 'K'})
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          {canEdit && (
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={deletingCode === acc.code}
                                    onClick={() => handleConfirmDelete(acc)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                                  >
                                    {deletingCode === acc.code ? 'Menghapus...' : 'Yakin Hapus'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCode(null)}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-[#F4F4F0] hover:bg-[#EAEAE4] rounded-full transition-colors cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(acc)}
                                    aria-label={`Edit akun ${acc.code} ${acc.name}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111214] bg-[#F4F4F0] hover:bg-[#EEFA6F] rounded-full transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDelete(acc)}
                                    aria-label={`Hapus akun ${acc.code} ${acc.name}`}
                                    title={
                                      usageCount > 0
                                        ? `Dipakai pada ${usageCount} jurnal`
                                        : hasOpening
                                        ? 'Memiliki saldo awal periode'
                                        : `Hapus akun ${acc.code}`
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                                      usageCount > 0 || hasOpening
                                        ? 'text-slate-400 bg-[#F7F7F4] hover:text-rose-700'
                                        : 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                                    }`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Hapus
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* Bulk Opening Balance Editor Tab */
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F0] rounded-full w-fit">
                  <button
                    type="button"
                    onClick={() => setOpeningFilter('RIIL')}
                    className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      openingFilter === 'RIIL'
                        ? 'bg-[#111214] text-white'
                        : 'text-slate-600 hover:text-[#111214]'
                    }`}
                  >
                    Akun Neraca / Riil (Disarankan)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpeningFilter('SEMUA')}
                    className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      openingFilter === 'SEMUA'
                        ? 'bg-[#111214] text-white'
                        : 'text-slate-600 hover:text-[#111214]'
                    }`}
                  >
                    Semua Akun ({accounts.length})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari akun saldo awal..."
                    className="w-full pl-9 pr-3.5 py-1.5 text-xs bg-white border border-[#E2E2DC] rounded-full focus:outline-none focus:ring-2 focus:ring-[#111214]"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Isi saldo awal periode pada akun Neraca (Aset, Liabilitas, Ekuitas) sesuai posisi
                penutupan periode sebelumnya. Saldo awal otomatis menjadi baris awal di Buku Besar,
                masuk ke Neraca Saldo &amp; Neraca Lajur, serta memperbarui Saldo Kas Awal di Arus
                Kas dan Modal Awal di Laporan Perubahan Ekuitas.
              </p>

              {(error || feedback) && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                    error
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : openingTotals.isBalanced
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {error || feedback}
                </div>
              )}

              <div className="border border-[#E2E2DC] rounded-2xl max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F7F4] border-b border-[#E2E2DC] text-xs font-semibold text-slate-600 z-10">
                    <tr>
                      <th className="py-2.5 px-3.5">Kode</th>
                      <th className="py-2.5 px-3.5">Nama Akun</th>
                      <th className="py-2.5 px-3.5">Kategori</th>
                      <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Posisi</th>
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        Nominal Saldo Awal (Rp)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEA] text-xs">
                    {filtered.map((acc) => {
                      const draft = openingDrafts[acc.code] ?? {
                        amount: '',
                        side: acc.normalBalance,
                      };
                      const parsedAmt = parseAmountInput(draft.amount);

                      return (
                        <tr
                          key={acc.code}
                          className={
                            parsedAmt > 0 ? 'bg-[#EEFA6F]/15 hover:bg-[#EEFA6F]/25' : 'hover:bg-[#F9F9F6]'
                          }
                        >
                          <td className="py-2 px-3.5 font-mono tabular-nums font-semibold text-[#111214] whitespace-nowrap">
                            {acc.code}
                          </td>
                          <td className="py-2 px-3.5">
                            <div className="font-semibold text-[#111214]">
                              {acc.name}
                              {acc.isCash && (
                                <span className="ml-1.5 font-normal text-[11px] text-slate-500">
                                  · Kas/Bank
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {acc.subCategory} · Normal {acc.normalBalance}
                            </div>
                          </td>
                          <td className="py-2 px-3.5 text-slate-600 whitespace-nowrap">
                            {acc.category}
                          </td>
                          <td className="py-2 px-3.5 text-center whitespace-nowrap">
                            <div className="inline-flex items-center p-0.5 bg-[#F4F4F0] border border-[#E2E2DC] rounded-lg">
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  handleDraftChange(
                                    acc.code,
                                    { side: 'DEBIT' },
                                    acc.normalBalance
                                  )
                                }
                                className={`px-2 py-1 text-[11px] font-mono font-bold rounded-md transition-colors cursor-pointer disabled:cursor-default ${
                                  draft.side === 'DEBIT'
                                    ? 'bg-[#111214] text-white'
                                    : 'text-slate-500 hover:text-[#111214]'
                                }`}
                              >
                                D
                              </button>
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  handleDraftChange(
                                    acc.code,
                                    { side: 'KREDIT' },
                                    acc.normalBalance
                                  )
                                }
                                className={`px-2 py-1 text-[11px] font-mono font-bold rounded-md transition-colors cursor-pointer disabled:cursor-default ${
                                  draft.side === 'KREDIT'
                                    ? 'bg-[#111214] text-white'
                                    : 'text-slate-500 hover:text-[#111214]'
                                }`}
                              >
                                K
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-3.5 text-right whitespace-nowrap">
                            <input
                              type="number"
                              min={0}
                              step={1000}
                              disabled={!canEdit}
                              value={draft.amount}
                              onChange={(e) =>
                                handleDraftChange(
                                  acc.code,
                                  { amount: e.target.value },
                                  acc.normalBalance
                                )
                              }
                              placeholder="0"
                              aria-label={`Saldo awal ${acc.code} ${acc.name}`}
                              className="w-40 text-right px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D8D8D0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] disabled:bg-[#F7F7F4] disabled:text-slate-500"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={!hasUnsavedBulkChanges || savingBulk}
                    onClick={handleResetOpeningDrafts}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] bg-white border border-[#D8D8D0] rounded-full disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Batalkan Perubahan
                  </button>

                  <button
                    type="button"
                    disabled={!hasUnsavedBulkChanges || savingBulk}
                    onClick={handleSaveAllOpeningBalances}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-40 rounded-full cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-[#EEFA6F]" />
                    {savingBulk ? 'Menyimpan Saldo Awal...' : 'Simpan Semua Saldo Awal'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
