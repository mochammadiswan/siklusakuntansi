import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { Account, JournalEntry, JournalLine, JournalType } from '../types/accounting';
import { QuickTransactionTemplate } from '../data/presets';
import { formatIDR, getNextRefNumber } from '../utils/accountingEngine';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  existingEntries: JournalEntry[];
  initialType: JournalType;
  editingEntry: JournalEntry | null;
  template: QuickTransactionTemplate | null;
  defaultDate: string;
  onSave: (entry: JournalEntry) => Promise<void> | void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  accounts,
  existingEntries,
  initialType,
  editingEntry,
  template,
  defaultDate,
  onSave,
}) => {
  const [type, setType] = useState<JournalType>(initialType);
  const [date, setDate] = useState(defaultDate);
  const [ref, setRef] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [error, setError] = useState('');

  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingEntry) {
      setType(editingEntry.type);
      setDate(editingEntry.date);
      setRef(editingEntry.ref);
      setDescription(editingEntry.description);
      setLines(editingEntry.lines.map((l) => ({ ...l })));
    } else if (template) {
      setType(initialType);
      setDate(initialType === 'PENYESUAIAN' ? defaultDate : new Date().toISOString().slice(0, 10));
      setRef(getNextRefNumber(existingEntries, initialType));
      setDescription(template.description);
      setLines([
        {
          id: `l-${Date.now()}-1`,
          accountCode: template.debitCode,
          debit: template.defaultAmount,
          credit: 0,
        },
        {
          id: `l-${Date.now()}-2`,
          accountCode: template.creditCode,
          debit: 0,
          credit: template.defaultAmount,
        },
      ]);
    } else {
      setType(initialType);
      setDate(defaultDate);
      setRef(getNextRefNumber(existingEntries, initialType));
      setDescription('');
      setLines([
        { id: `l-${Date.now()}-1`, accountCode: '101', debit: 0, credit: 0 },
        { id: `l-${Date.now()}-2`, accountCode: '401', debit: 0, credit: 0 },
      ]);
    }
  }, [isOpen, editingEntry, template, initialType, existingEntries, defaultDate]);

  if (!isOpen) return null;

  const totalDebit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const diff = totalDebit - totalCredit;
  const isBalanced = Math.abs(diff) < 0.01 && totalDebit > 0;

  const handleTypeChange = (nextType: JournalType) => {
    setType(nextType);
    if (!editingEntry) {
      setRef(getNextRefNumber(existingEntries, nextType));
    }
  };

  const handleLineChange = (
    id: string,
    field: 'accountCode' | 'debit' | 'credit',
    value: string
  ) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (field === 'accountCode') return { ...l, accountCode: value };
        const numeric = Math.max(0, Number(value) || 0);
        if (field === 'debit') {
          return { ...l, debit: numeric, credit: numeric > 0 ? 0 : l.credit };
        }
        return { ...l, credit: numeric, debit: numeric > 0 ? 0 : l.debit };
      })
    );
  };

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `l-${Date.now()}-${prev.length + 1}`,
        accountCode: sortedAccounts[0]?.code ?? '101',
        debit: 0,
        credit: 0,
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Mohon isi keterangan transaksi terlebih dahulu.');
      return;
    }
    const activeLines = lines.filter((l) => l.debit > 0 || l.credit > 0);
    if (activeLines.length < 2) {
      setError('Minimal harus ada 2 baris akun (Debit dan Kredit).');
      return;
    }
    if (!isBalanced) {
      setError('Total Debit dan Total Kredit harus seimbang (selisih = Rp 0).');
      return;
    }

    try {
      await onSave({
        id: editingEntry?.id ?? `entry-${Date.now()}`,
        date,
        ref: ref.trim() || getNextRefNumber(existingEntries, type),
        description: description.trim(),
        type,
        lines: activeLines,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan entri jurnal ke Firebase.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 id="transaction-modal-title" className="text-base font-bold text-slate-900">
              {editingEntry ? `Ubah Entri ${editingEntry.ref}` : 'Catat Entri Jurnal Baru'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pastikan jumlah Debit sama dengan jumlah Kredit sebelum memposting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Type Switch + Date + Ref */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Jenis Jurnal
              </label>
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleTypeChange('UMUM')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    type === 'UMUM' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Jurnal Umum
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('PENYESUAIAN')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    type === 'PENYESUAIAN'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Penyesuaian
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Nomor Bukti
              </label>
              <input
                type="text"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Uraian / Keterangan Transaksi
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Penerimaan pembayaran jasa konsultasi secara tunai"
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          {/* Lines Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Akun</th>
                  <th className="py-2.5 px-3 w-40 text-right">Debit (Rp)</th>
                  <th className="py-2.5 px-3 w-40 text-right">Kredit (Rp)</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lines.map((line) => (
                  <tr key={line.id}>
                    <td className="p-2">
                      <select
                        value={line.accountCode}
                        onChange={(e) => handleLineChange(line.id, 'accountCode', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        {sortedAccounts.map((acc) => (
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
                        value={line.debit || ''}
                        placeholder="0"
                        onChange={(e) => handleLineChange(line.id, 'debit', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={line.credit || ''}
                        placeholder="0"
                        onChange={(e) => handleLineChange(line.id, 'credit', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveLine(line.id)}
                        disabled={lines.length <= 2}
                        aria-label="Hapus baris"
                        className="p-1 text-slate-400 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 text-xs font-semibold">
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={handleAddLine}
                      className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Baris Akun
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatIDR(totalDebit)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatIDR(totalCredit)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Balance Indicator + Error */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs">
              {isBalanced ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Jurnal seimbang dan siap diposting ke Buku Besar
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  {totalDebit === 0 && totalCredit === 0
                    ? 'Masukkan nominal Debit dan Kredit'
                    : `Selisih Debit/Kredit: ${formatIDR(Math.abs(diff))}`}
                </span>
              )}
              {error && <p className="mt-1 text-rose-700 font-medium">{error}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!isBalanced}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {editingEntry ? 'Simpan Perubahan' : 'Posting ke Jurnal'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
