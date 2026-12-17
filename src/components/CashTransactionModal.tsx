import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Account, JournalEntry, JournalLine } from '../types/accounting';
import {
  formatIDR,
  getNextCashRefNumber,
  summarizeCashEntry,
} from '../utils/accountingEngine';
import { CashQuickPreset } from './CashBookView';

interface CounterpartDraft {
  id: string;
  accountCode: string;
  amount: number;
}

interface CashTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  existingEntries: JournalEntry[];
  initialMode: 'MASUK' | 'KELUAR';
  editingEntry: JournalEntry | null;
  preset: CashQuickPreset | null;
  defaultDate: string;
  onSave: (entry: JournalEntry) => Promise<void> | void;
}

export const CashTransactionModal: React.FC<CashTransactionModalProps> = ({
  isOpen,
  onClose,
  accounts,
  existingEntries,
  initialMode,
  editingEntry,
  preset,
  defaultDate,
  onSave,
}) => {
  const [mode, setMode] = useState<'MASUK' | 'KELUAR'>(initialMode);
  const [date, setDate] = useState(defaultDate);
  const [ref, setRef] = useState('');
  const [cashAccountCode, setCashAccountCode] = useState('');
  const [description, setDescription] = useState('');
  const [counterparts, setCounterparts] = useState<CounterpartDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const accountMap = useMemo(() => {
    const map: Record<string, Account> = {};
    for (const acc of accounts) map[acc.code] = acc;
    return map;
  }, [accounts]);

  const cashAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.isCash)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const nonCashAccounts = useMemo(() => {
    const others = accounts
      .filter((a) => !a.isCash)
      .sort((a, b) => a.code.localeCompare(b.code));
    if (mode === 'MASUK') {
      // Put Pendapatan, Piutang, Ekuitas near top for Kas Masuk ergonomics
      const priority = (a: Account) => {
        if (a.category === 'PENDAPATAN') return 0;
        if (a.code === '103') return 1;
        if (a.category === 'EKUITAS') return 2;
        if (a.category === 'LIABILITAS') return 3;
        return 4;
      };
      return [...others].sort(
        (a, b) => priority(a) - priority(b) || a.code.localeCompare(b.code)
      );
    }
    const priority = (a: Account) => {
      if (a.category === 'BEBAN') return 0;
      if (a.category === 'LIABILITAS') return 1;
      if (a.category === 'ASET') return 2;
      if (a.category === 'EKUITAS') return 3;
      return 4;
    };
    return [...others].sort(
      (a, b) => priority(a) - priority(b) || a.code.localeCompare(b.code)
    );
  }, [accounts, mode]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    const defaultCash = cashAccounts[0]?.code ?? '101';
    const defaultCounterpartIn =
      accounts.find((a) => a.code === '401')?.code ?? nonCashAccounts[0]?.code ?? '';
    const defaultCounterpartOut =
      accounts.find((a) => a.code === '501')?.code ?? nonCashAccounts[0]?.code ?? '';

    if (editingEntry) {
      const summary = summarizeCashEntry(editingEntry, accountMap);
      const nextMode = summary?.direction ?? initialMode;
      setMode(nextMode);
      setDate(editingEntry.date);
      setRef(editingEntry.ref);
      setDescription(editingEntry.description);
      setCashAccountCode(summary?.cashAccountCodes[0] ?? defaultCash);
      if (summary && summary.counterpartLines.length > 0) {
        setCounterparts(
          summary.counterpartLines.map((cl, idx) => ({
            id: `cp-${Date.now()}-${idx}`,
            accountCode: cl.accountCode,
            amount: cl.amount,
          }))
        );
      } else {
        setCounterparts([
          {
            id: `cp-${Date.now()}-0`,
            accountCode: nextMode === 'MASUK' ? defaultCounterpartIn : defaultCounterpartOut,
            amount: summary?.amount ?? 0,
          },
        ]);
      }
    } else if (preset) {
      setMode(initialMode);
      setDate(defaultDate);
      setRef(getNextCashRefNumber(existingEntries, initialMode));
      setCashAccountCode(defaultCash);
      setDescription(preset.description);
      setCounterparts([
        {
          id: `cp-${Date.now()}-0`,
          accountCode: preset.counterpartCode,
          amount: preset.defaultAmount,
        },
      ]);
    } else {
      setMode(initialMode);
      setDate(defaultDate);
      setRef(getNextCashRefNumber(existingEntries, initialMode));
      setCashAccountCode(defaultCash);
      setDescription('');
      setCounterparts([
        {
          id: `cp-${Date.now()}-0`,
          accountCode: initialMode === 'MASUK' ? defaultCounterpartIn : defaultCounterpartOut,
          amount: 0,
        },
      ]);
    }
  }, [
    isOpen,
    editingEntry,
    preset,
    initialMode,
    existingEntries,
    defaultDate,
    cashAccounts,
    accounts,
    accountMap,
  ]);

  if (!isOpen) return null;

  const isReceipt = mode === 'MASUK';
  const totalAmount = counterparts.reduce((sum, cp) => sum + (Number(cp.amount) || 0), 0);

  const handleSwitchMode = (nextMode: 'MASUK' | 'KELUAR') => {
    setMode(nextMode);
    if (!editingEntry) {
      setRef(getNextCashRefNumber(existingEntries, nextMode));
    }
    const fallbackCode =
      nextMode === 'MASUK'
        ? accounts.find((a) => a.code === '401')?.code ?? nonCashAccounts[0]?.code ?? ''
        : accounts.find((a) => a.code === '501')?.code ?? nonCashAccounts[0]?.code ?? '';
    setCounterparts((prev) =>
      prev.length === 1 && prev[0].amount === 0
        ? [{ ...prev[0], accountCode: fallbackCode }]
        : prev
    );
  };

  const handleUpdateCounterpart = (
    id: string,
    field: 'accountCode' | 'amount',
    value: string
  ) => {
    setCounterparts((prev) =>
      prev.map((cp) => {
        if (cp.id !== id) return cp;
        if (field === 'accountCode') return { ...cp, accountCode: value };
        return { ...cp, amount: Math.max(0, Number(value) || 0) };
      })
    );
  };

  const handleAddCounterpart = () => {
    setCounterparts((prev) => [
      ...prev,
      {
        id: `cp-${Date.now()}-${prev.length + 1}`,
        accountCode: nonCashAccounts[0]?.code ?? '',
        amount: 0,
      },
    ]);
  };

  const handleRemoveCounterpart = (id: string) => {
    if (counterparts.length <= 1) return;
    setCounterparts((prev) => prev.filter((cp) => cp.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!cashAccountCode) {
      setError('Pilih akun Kas atau Bank terlebih dahulu.');
      return;
    }
    if (!description.trim()) {
      setError('Mohon isi uraian transaksi terlebih dahulu.');
      return;
    }
    const validLines = counterparts.filter((cp) => cp.accountCode && cp.amount > 0);
    if (validLines.length === 0 || totalAmount <= 0) {
      setError('Masukkan nominal transaksi lebih dari Rp 0.');
      return;
    }

    const lines: JournalLine[] = isReceipt
      ? [
          {
            id: `l-${Date.now()}-cash`,
            accountCode: cashAccountCode,
            debit: totalAmount,
            credit: 0,
          },
          ...validLines.map((cp, idx) => ({
            id: `l-${Date.now()}-${idx}`,
            accountCode: cp.accountCode,
            debit: 0,
            credit: cp.amount,
          })),
        ]
      : [
          ...validLines.map((cp, idx) => ({
            id: `l-${Date.now()}-${idx}`,
            accountCode: cp.accountCode,
            debit: cp.amount,
            credit: 0,
          })),
          {
            id: `l-${Date.now()}-cash`,
            accountCode: cashAccountCode,
            debit: 0,
            credit: totalAmount,
          },
        ];

    setSubmitting(true);
    try {
      await onSave({
        id: editingEntry?.id ?? `entry-${Date.now()}`,
        date,
        ref: ref.trim() || getNextCashRefNumber(existingEntries, mode),
        description: description.trim(),
        type: 'UMUM',
        lines,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi kas.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCashName = accountMap[cashAccountCode]?.name ?? cashAccountCode;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cash-modal-title"
    >
      <div className="bg-white border border-[#E2E2DC] rounded-[24px] w-full max-w-2xl shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EFEFEA]">
          <div>
            <h3 id="cash-modal-title" className="text-base font-bold text-[#111214]">
              {editingEntry
                ? `Ubah Bukti ${editingEntry.ref}`
                : isReceipt
                ? 'Catat Penerimaan (Kas Masuk)'
                : 'Catat Pembayaran (Kas Keluar)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Otomatis membentuk ayat Jurnal Umum berpasangan dan memperbarui Arus Kas.
            </p>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Direction Switcher + Date + Ref */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jenis Transaksi Kas
              </label>
              <div className="grid grid-cols-2 p-1 bg-[#F4F4F0] rounded-full">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('MASUK')}
                  className={`py-1.5 text-xs font-semibold rounded-full transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                    isReceipt ? 'bg-[#111214] text-white' : 'text-slate-600'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('KELUAR')}
                  className={`py-1.5 text-xs font-semibold rounded-full transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                    !isReceipt ? 'bg-[#111214] text-white' : 'text-slate-600'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. Bukti
              </label>
              <input
                type="text"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
              />
            </div>
          </div>

          {/* Cash Account + Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isReceipt ? 'Masuk ke Akun Kas / Bank (Debit)' : 'Keluar dari Akun Kas / Bank (Kredit)'}
              </label>
              <select
                value={cashAccountCode}
                onChange={(e) => setCashAccountCode(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
              >
                {cashAccounts.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.code} — {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isReceipt ? 'Diterima dari / Keterangan' : 'Dibayarkan untuk / Keterangan'}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isReceipt
                    ? 'Contoh: Pelunasan invoice jasa desain PT Sinar'
                    : 'Contoh: Pembayaran sewa kantor bulan Desember'
                }
                required
                className="w-full px-3 py-2 text-xs bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
              />
            </div>
          </div>

          {/* Counterpart Lines */}
          <div className="border border-[#E2E2DC] rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F7F4] border-b border-[#E2E2DC] text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">
                    {isReceipt ? 'Sumber Penerimaan (Kredit)' : 'Keperluan / Akun Beban & Aset (Debit)'}
                  </th>
                  <th className="py-2.5 px-3 w-44 text-right">Nominal (Rp)</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA]">
                {counterparts.map((cp) => (
                  <tr key={cp.id}>
                    <td className="p-2">
                      <select
                        value={cp.accountCode}
                        onChange={(e) =>
                          handleUpdateCounterpart(cp.id, 'accountCode', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                      >
                        {nonCashAccounts.map((acc) => (
                          <option key={acc.code} value={acc.code}>
                            {acc.code} — {acc.name} ({acc.category})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={cp.amount || ''}
                        placeholder="0"
                        onChange={(e) =>
                          handleUpdateCounterpart(cp.id, 'amount', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-right bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveCounterpart(cp.id)}
                        disabled={counterparts.length <= 1}
                        aria-label="Hapus rincian"
                        className="p-1 text-slate-400 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F7F7F4] border-t border-[#E2E2DC] text-xs font-semibold">
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={handleAddCounterpart}
                      className="inline-flex items-center gap-1 text-[#111214] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Rincian Akun
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#111214]">
                    {formatIDR(totalAmount)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Automatic Journal Preview */}
          <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>Pratinjau Posting Jurnal Otomatis</span>
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Seimbang
              </span>
            </div>
            <div className="text-xs space-y-1 pt-1">
              {isReceipt ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#111214]">
                      (D) {cashAccountCode} {selectedCashName}
                    </span>
                    <span className="font-mono tabular-nums text-[#111214]">
                      {formatIDR(totalAmount)}
                    </span>
                  </div>
                  {counterparts.map((cp) => (
                    <div key={cp.id} className="flex items-center justify-between pl-4 text-slate-600">
                      <span>
                        (K) {cp.accountCode} {accountMap[cp.accountCode]?.name ?? ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(cp.amount || 0)}
                      </span>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  {counterparts.map((cp) => (
                    <div key={cp.id} className="flex items-center justify-between">
                      <span className="font-semibold text-[#111214]">
                        (D) {cp.accountCode} {accountMap[cp.accountCode]?.name ?? ''}
                      </span>
                      <span className="font-mono tabular-nums text-[#111214]">
                        {formatIDR(cp.amount || 0)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pl-4 text-slate-600">
                    <span>
                      (K) {cashAccountCode} {selectedCashName}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(totalAmount)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] border border-[#E2E2DC] rounded-full cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || totalAmount <= 0}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-40 rounded-full cursor-pointer"
            >
              {submitting
                ? 'Menyimpan...'
                : editingEntry
                ? 'Simpan Perubahan'
                : isReceipt
                ? 'Simpan Kas Masuk'
                : 'Simpan Kas Keluar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
