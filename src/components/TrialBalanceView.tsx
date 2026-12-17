import React from 'react';
import { AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import { WorksheetRow, WorksheetTotals } from '../types/accounting';
import { downloadCSV, formatIDR } from '../utils/accountingEngine';

interface TrialBalanceViewProps {
  rows: WorksheetRow[];
  totals: WorksheetTotals;
  companyName: string;
  periodLabel: string;
}

export const TrialBalanceView: React.FC<TrialBalanceViewProps> = ({
  rows,
  totals,
  companyName,
  periodLabel,
}) => {
  const activeRows = rows.filter((r) => r.nsDebit > 0 || r.nsKredit > 0);
  const isBalanced = Math.abs(totals.nsDebit - totals.nsKredit) < 0.01;

  const handleExportCSV = () => {
    downloadCSV(
      `neraca-saldo-${companyName.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Kode Akun', 'Nama Akun', 'Kategori', 'Debit', 'Kredit'],
      [
        ...activeRows.map((r) => [
          r.account.code,
          r.account.name,
          r.account.category,
          r.nsDebit,
          r.nsKredit,
        ]),
        ['', 'TOTAL', '', totals.nsDebit, totals.nsKredit],
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">Tahap 03</span>
              <span aria-hidden="true">·</span>
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>Periode {periodLabel}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Neraca Saldo Sebelum Penyesuaian
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Rekapitulasi saldo akhir seluruh akun dari Buku Besar sebelum pencatatan jurnal penyesuaian
              untuk membuktikan kesamaan sisi Debit dan Kredit.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isBalanced ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Neraca Seimbang
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                <AlertTriangle className="w-4 h-4" />
                Selisih {formatIDR(Math.abs(totals.nsDebit - totals.nsKredit))}
              </span>
            )}
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={activeRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {activeRows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Belum ada saldo akun dari Jurnal Umum untuk disusun ke dalam Neraca Saldo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Kode Akun</th>
                  <th className="py-3 px-4">Nama Akun</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Debit</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeRows.map((row) => (
                  <tr key={row.account.code} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-semibold text-teal-800 whitespace-nowrap">
                      {row.account.code}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {row.account.name}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {row.account.subCategory}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {row.nsDebit > 0 ? formatIDR(row.nsDebit) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {row.nsKredit > 0 ? formatIDR(row.nsKredit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                  <td colSpan={3} className="py-3.5 px-4">
                    Total Neraca Saldo
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatIDR(totals.nsDebit)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatIDR(totals.nsKredit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
