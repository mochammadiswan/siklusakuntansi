import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Account, JournalEntry, JournalType } from '../types/accounting';
import {
  QUICK_ADJUSTMENT_TEMPLATES,
  QUICK_GENERAL_TEMPLATES,
  QuickTransactionTemplate,
} from '../data/presets';
import { downloadCSV, formatDateID, formatIDR } from '../utils/accountingEngine';

interface JournalViewProps {
  type: JournalType;
  accounts: Account[];
  entries: JournalEntry[];
  companyName: string;
  canEdit: boolean;
  onAddNew: (type: JournalType, template?: QuickTransactionTemplate) => void;
  onEditEntry: (entry: JournalEntry) => void;
  onDeleteEntry: (id: string) => void;
}

export const JournalView: React.FC<JournalViewProps> = ({
  type,
  accounts,
  entries,
  companyName,
  canEdit,
  onAddNew,
  onEditEntry,
  onDeleteEntry,
}) => {
  const [search, setSearch] = useState('');

  const accountMap = useMemo(() => {
    const map: Record<string, Account> = {};
    for (const acc of accounts) map[acc.code] = acc;
    return map;
  }, [accounts]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => e.type === type)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.ref.localeCompare(b.ref);
      })
      .filter((e) => {
        if (!q) return true;
        if (
          e.ref.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.date.includes(q)
        ) {
          return true;
        }
        return e.lines.some((l) => {
          const acc = accountMap[l.accountCode];
          return (
            l.accountCode.toLowerCase().includes(q) ||
            (acc?.name.toLowerCase().includes(q) ?? false)
          );
        });
      });
  }, [entries, type, search, accountMap]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const entry of filteredEntries) {
      for (const l of entry.lines) {
        debit += l.debit;
        credit += l.credit;
      }
    }
    return { debit, credit, balanced: Math.abs(debit - credit) < 0.01 };
  }, [filteredEntries]);

  const templates =
    type === 'UMUM' ? QUICK_GENERAL_TEMPLATES : QUICK_ADJUSTMENT_TEMPLATES;

  const isAdjustment = type === 'PENYESUAIAN';

  const handleExportCSV = () => {
    const rows: (string | number)[][] = [];
    for (const entry of filteredEntries) {
      for (const line of entry.lines) {
        const acc = accountMap[line.accountCode];
        rows.push([
          entry.date,
          entry.ref,
          entry.description,
          line.accountCode,
          acc?.name ?? line.accountCode,
          line.debit,
          line.credit,
        ]);
      }
    }
    downloadCSV(
      `${isAdjustment ? 'jurnal-penyesuaian' : 'jurnal-umum'}-${companyName
        .toLowerCase()
        .replace(/\s+/g, '-')}.csv`,
      ['Tanggal', 'No. Bukti', 'Keterangan', 'Kode Akun', 'Nama Akun', 'Debit', 'Kredit'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">
                {isAdjustment ? 'Tahap 04' : 'Tahap 01'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isAdjustment ? 'Penyesuaian Akhir Periode' : 'Pencatatan Transaksi Harian'}</span>
              {!canEdit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Mode Hanya Baca</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {isAdjustment ? 'Jurnal Penyesuaian (Adjusting Entries)' : 'Jurnal Umum (General Journal)'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              {isAdjustment
                ? 'Catat penyesuaian akrual dan deferal di akhir periode agar pendapatan dan beban diakui sesuai prinsip akuntansi akrual.'
                : 'Catat setiap bukti transaksi bisnis secara berpasangan (Debit dan Kredit seimbang). Perubahan langsung memperbarui Buku Besar hingga Laporan Keuangan.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onAddNew(type)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAdjustment ? 'Tambah Penyesuaian' : 'Tambah Jurnal Umum'}
              </button>
            )}
          </div>
        </div>

        {/* Quick Templates Bar */}
        {canEdit && (
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Templat Cepat:
              </span>
              {templates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => onAddNew(type, tpl)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filter & Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. bukti, keterangan, atau akun..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span>
            Entri: <strong className="font-mono tabular-nums text-slate-900">{filteredEntries.length}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>
            Total Debit: <strong className="font-mono tabular-nums text-slate-900">{formatIDR(totals.debit)}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {totals.balanced ? 'Seimbang' : 'Selisih'}
          </span>
        </div>
      </div>

      {/* Journal Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredEntries.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              {search
                ? 'Tidak ada entri jurnal yang cocok dengan pencarian.'
                : isAdjustment
                ? 'Belum ada jurnal penyesuaian pada periode ini.'
                : 'Belum ada transaksi tercatat pada periode ini.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isAdjustment
                ? 'Gunakan tombol "Tambah Penyesuaian" atau pilih salah satu templat penyesuaian di atas untuk mencatat penyusutan, perlengkapan, atau akrual.'
                : 'Klik "Tambah Jurnal Umum" atau pilih templat cepat di atas untuk mencatat transaksi pertama Anda.'}
            </p>
            {!search && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onAddNew(type)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Entri Pertama
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                  <th className="py-3 px-4 whitespace-nowrap">No. Bukti</th>
                  <th className="py-3 px-4">Akun &amp; Keterangan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ref</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Debit</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Kredit</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredEntries.map((entry) => (
                  <React.Fragment key={entry.id}>
                    {entry.lines.map((line, idx) => {
                      const acc = accountMap[line.accountCode];
                      const isCreditLine = line.credit > 0 && line.debit === 0;
                      return (
                        <tr
                          key={line.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            idx === 0 ? 'border-t border-slate-200' : 'border-t border-slate-100'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap align-top">
                            {idx === 0 ? formatDateID(entry.date) : ''}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                            {idx === 0 ? entry.ref : ''}
                          </td>
                          <td className="py-2.5 px-4 align-top">
                            <div className={isCreditLine ? 'pl-6 text-slate-700' : 'font-medium text-slate-900'}>
                              {acc?.name ?? line.accountCode}
                            </div>
                            {idx === entry.lines.length - 1 && (
                              <div className="mt-1 text-xs text-slate-500">
                                ({entry.description})
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap align-top">
                            {line.accountCode}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap align-top">
                            {line.debit > 0 ? formatIDR(line.debit) : '—'}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap align-top">
                            {line.credit > 0 ? formatIDR(line.credit) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap align-top">
                            {idx === 0 && canEdit && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditEntry(entry)}
                                  aria-label={`Ubah ${entry.ref}`}
                                  className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEntry(entry.id)}
                                  aria-label={`Hapus ${entry.ref}`}
                                  className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-sm">
                  <td colSpan={4} className="py-3 px-4 text-slate-900">
                    Total {isAdjustment ? 'Jurnal Penyesuaian' : 'Jurnal Umum'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatIDR(totals.debit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatIDR(totals.credit)}
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
