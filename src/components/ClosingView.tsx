import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { ClosingEntryGenerated, PostClosingRow } from '../types/accounting';
import { formatIDR } from '../utils/accountingEngine';

interface ClosingViewProps {
  closingEntries: ClosingEntryGenerated[];
  postClosingRows: PostClosingRow[];
  postClosingTotals: { debit: number; credit: number };
  companyName: string;
  periodLabel: string;
  canCloseBook: boolean;
  onStartNextPeriod: (nextLabel: string) => void;
}

export const ClosingView: React.FC<ClosingViewProps> = ({
  closingEntries,
  postClosingRows,
  postClosingTotals,
  companyName,
  periodLabel,
  canCloseBook,
  onStartNextPeriod,
}) => {
  const [nextPeriodName, setNextPeriodName] = useState('Januari 2027');
  const [closedNotice, setClosedNotice] = useState(false);

  const handleCloseBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCloseBook || !nextPeriodName.trim()) return;
    onStartNextPeriod(nextPeriodName.trim());
    setClosedNotice(true);
    setTimeout(() => setClosedNotice(false), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">Tahap 07</span>
              <span aria-hidden="true">·</span>
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>Periode {periodLabel}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Jurnal Penutup &amp; Neraca Saldo Setelah Penutupan
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Menutup saldo akun nominal (Pendapatan, Beban, dan Prive) ke Modal Pemilik agar saldo
              akun sementara kembali nol untuk memulai periode akuntansi berikutnya.
            </p>
          </div>
        </div>
      </div>

      {/* Jurnal Penutup */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Jurnal Penutup Otomatis (Closing Entries)
          </h3>
        </div>

        {closingEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada akun pendapatan, beban, atau prive yang perlu ditutup.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {closingEntries.map((ce) => (
              <div key={ce.ref} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-teal-700 mr-2">
                      {ce.ref}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{ce.title}</span>
                  </div>
                  <span className="text-xs text-slate-500">{ce.description}</span>
                </div>

                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-1.5 pr-4">Kode</th>
                      <th className="py-1.5 pr-4">Akun</th>
                      <th className="py-1.5 px-4 text-right">Debit</th>
                      <th className="py-1.5 pl-4 text-right">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ce.lines.map((l, idx) => (
                      <tr key={`${ce.ref}-${idx}`}>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-500 w-20">
                          {l.accountCode}
                        </td>
                        <td className={`py-2 pr-4 ${l.credit > 0 ? 'pl-6 text-slate-700' : 'font-medium text-slate-900'}`}>
                          {l.accountName}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 w-44">
                          {l.debit > 0 ? formatIDR(l.debit) : '—'}
                        </td>
                        <td className="py-2 pl-4 text-right font-mono tabular-nums text-slate-900 w-44">
                          {l.credit > 0 ? formatIDR(l.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Neraca Saldo Setelah Penutupan */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Neraca Saldo Setelah Penutupan (Akun Riil)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hanya memuat akun permanen (Aset, Liabilitas, dan Modal Akhir) sebagai saldo awal periode baru.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            Seimbang
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Nama Akun</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4 text-right">Debit</th>
                <th className="py-3 px-4 text-right">Kredit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {postClosingRows.map((row) => (
                <tr key={row.account.code} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-semibold text-teal-800">
                    {row.account.code}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.account.name}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-500">{row.account.subCategory}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.debit > 0 ? formatIDR(row.debit) : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.credit > 0 ? formatIDR(row.credit) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                <td colSpan={3} className="py-3.5 px-4">
                  Total Neraca Saldo Setelah Penutupan
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                  {formatIDR(postClosingTotals.debit)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                  {formatIDR(postClosingTotals.credit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Carry Forward to Next Period */}
      <form
        onSubmit={handleCloseBook}
        className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Lock className="w-4 h-4 text-teal-700" />
            Tutup Buku &amp; Lanjutkan ke Periode Berikutnya
          </div>
          <p className="text-xs text-slate-600">
            {canCloseBook
              ? 'Saldo Neraca Saldo Setelah Penutupan akan otomatis menjadi Saldo Awal pada periode baru.'
              : 'Hanya pengguna level Kepala Akuntansi (Admin) yang berwenang menutup buku periode.'}
          </p>
          {closedNotice && (
            <p className="text-xs font-semibold text-emerald-700">
              Buku periode sebelumnya berhasil ditutup. Saldo awal periode baru siap digunakan.
            </p>
          )}
        </div>

        {canCloseBook && (
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={nextPeriodName}
              onChange={(e) => setNextPeriodName(e.target.value)}
              placeholder="Label Periode Baru"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-44 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={postClosingRows.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Tutup Buku
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
