import React from 'react';
import { Download } from 'lucide-react';
import { WorksheetRow, WorksheetTotals } from '../types/accounting';
import { downloadCSV, formatNumber } from '../utils/accountingEngine';

interface WorksheetViewProps {
  rows: WorksheetRow[];
  totals: WorksheetTotals;
  companyName: string;
  periodLabel: string;
}

export const WorksheetView: React.FC<WorksheetViewProps> = ({
  rows,
  totals,
  companyName,
  periodLabel,
}) => {
  const netIncome = totals.netIncome;
  const isProfit = netIncome >= 0;
  const absProfit = Math.abs(netIncome);

  const lrFinalD = totals.lrDebit + (isProfit ? absProfit : 0);
  const lrFinalK = totals.lrKredit + (!isProfit ? absProfit : 0);
  const neracaFinalD = totals.neracaDebit + (!isProfit ? absProfit : 0);
  const neracaFinalK = totals.neracaKredit + (isProfit ? absProfit : 0);

  const handleExportCSV = () => {
    downloadCSV(
      `neraca-lajur-${companyName.toLowerCase().replace(/\s+/g, '-')}.csv`,
      [
        'Kode',
        'Nama Akun',
        'NS Debit',
        'NS Kredit',
        'Penyesuaian Debit',
        'Penyesuaian Kredit',
        'NSSD Debit',
        'NSSD Kredit',
        'Laba Rugi Debit',
        'Laba Rugi Kredit',
        'Neraca Debit',
        'Neraca Kredit',
      ],
      [
        ...rows.map((r) => [
          r.account.code,
          r.account.name,
          r.nsDebit,
          r.nsKredit,
          r.adjDebit,
          r.adjKredit,
          r.nssdDebit,
          r.nssdKredit,
          r.lrDebit,
          r.lrKredit,
          r.neracaDebit,
          r.neracaKredit,
        ]),
        [
          '',
          isProfit ? 'Laba Bersih' : 'Rugi Bersih',
          '',
          '',
          '',
          '',
          '',
          '',
          isProfit ? absProfit : 0,
          !isProfit ? absProfit : 0,
          !isProfit ? absProfit : 0,
          isProfit ? absProfit : 0,
        ],
        [
          '',
          'TOTAL AKHIR',
          totals.nsDebit,
          totals.nsKredit,
          totals.adjDebit,
          totals.adjKredit,
          totals.nssdDebit,
          totals.nssdKredit,
          lrFinalD,
          lrFinalK,
          neracaFinalD,
          neracaFinalK,
        ],
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">Tahap 05</span>
              <span aria-hidden="true">·</span>
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>Periode {periodLabel}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Neraca Lajur / Kertas Kerja (10 Kolom)
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Kertas kerja akuntansi yang menggabungkan Neraca Saldo dan Jurnal Penyesuaian menjadi
              Neraca Saldo Disesuaikan (NSSD), lalu memisahkan akun nominal (Laba Rugi) dan akun
              riil (Posisi Keuangan). Angka dalam Rupiah penuh.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Belum ada data transaksi untuk disusun ke dalam Neraca Lajur.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700 font-semibold">
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                    Kode
                  </th>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">
                    Nama Akun
                  </th>
                  <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200">
                    Neraca Saldo
                  </th>
                  <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200">
                    Penyesuaian
                  </th>
                  <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200">
                    NSSD
                  </th>
                  <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200">
                    Laba Rugi
                  </th>
                  <th colSpan={2} className="py-2 px-2 text-center">
                    Posisi Keuangan
                  </th>
                </tr>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 px-2.5 text-right">Debit</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Kredit</th>
                  <th className="py-2 px-2.5 text-right">Debit</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Kredit</th>
                  <th className="py-2 px-2.5 text-right">Debit</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Kredit</th>
                  <th className="py-2 px-2.5 text-right">Debit</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Kredit</th>
                  <th className="py-2 px-2.5 text-right">Debit</th>
                  <th className="py-2 px-2.5 text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r) => (
                  <tr key={r.account.code} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-mono tabular-nums font-semibold text-teal-800 border-r border-slate-100 whitespace-nowrap">
                      {r.account.code}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      {r.account.name}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(r.nsDebit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200 whitespace-nowrap">
                      {formatNumber(r.nsKredit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                      {formatNumber(r.adjDebit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-800 border-r border-slate-200 whitespace-nowrap">
                      {formatNumber(r.adjKredit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatNumber(r.nssdDebit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      {formatNumber(r.nssdKredit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(r.lrDebit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200 whitespace-nowrap">
                      {formatNumber(r.lrKredit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(r.neracaDebit)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(r.neracaKredit)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {/* Subtotals */}
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-800">
                  <td colSpan={2} className="py-2.5 px-3 border-r border-slate-200">
                    Jumlah
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.nsDebit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap">
                    {formatNumber(totals.nsKredit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.adjDebit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap">
                    {formatNumber(totals.adjKredit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.nssdDebit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap">
                    {formatNumber(totals.nssdKredit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.lrDebit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap">
                    {formatNumber(totals.lrKredit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.neracaDebit, false)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(totals.neracaKredit, false)}
                  </td>
                </tr>
                {/* Net Income / Loss Balancing Row */}
                <tr className="border-t border-slate-200 bg-teal-50/60 font-semibold">
                  <td colSpan={2} className="py-2.5 px-3 border-r border-slate-200 text-teal-900">
                    {isProfit ? 'Laba Bersih Periode Berjalan' : 'Rugi Bersih Periode Berjalan'}
                  </td>
                  <td colSpan={6} className="border-r border-slate-200" />
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-teal-800 whitespace-nowrap">
                    {isProfit ? formatNumber(absProfit, false) : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-rose-700 border-r border-slate-200 whitespace-nowrap">
                    {!isProfit ? formatNumber(absProfit, false) : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                    {!isProfit ? formatNumber(absProfit, false) : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-teal-800 whitespace-nowrap">
                    {isProfit ? formatNumber(absProfit, false) : '—'}
                  </td>
                </tr>
                {/* Final Balanced Totals */}
                <tr className="border-t-2 border-slate-400 bg-slate-100 font-bold text-slate-900">
                  <td colSpan={8} className="py-3 px-3 border-r border-slate-200">
                    Total Akhir Seimbang (Laba Rugi &amp; Posisi Keuangan)
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(lrFinalD, false)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap">
                    {formatNumber(lrFinalK, false)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(neracaFinalD, false)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatNumber(neracaFinalK, false)}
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
