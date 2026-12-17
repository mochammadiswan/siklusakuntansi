import React, { useState } from 'react';
import { CalendarRange, CheckCircle2, Download, Printer } from 'lucide-react';
import { CompanyProfile, FinancialStatementsData } from '../types/accounting';
import { downloadCSV, formatDateID, formatIDR } from '../utils/accountingEngine';

interface FinancialStatementsViewProps {
  statements: FinancialStatementsData;
  companyName: string;
  businessType: string;
  periodLabel: string;
  startDate?: string;
  endDate: string;
  rangeLabel?: string;
  companyProfile?: CompanyProfile;
  onOpenDateRange?: () => void;
}

type ReportTab = 'semua' | 'laba-rugi' | 'ekuitas' | 'neraca' | 'arus-kas';

export const FinancialStatementsView: React.FC<FinancialStatementsViewProps> = ({
  statements,
  companyName,
  businessType,
  periodLabel,
  startDate,
  endDate,
  rangeLabel,
  companyProfile,
  onOpenDateRange,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('semua');

  const letterheadAddress = companyProfile
    ? [
        companyProfile.address,
        companyProfile.city,
        companyProfile.province,
        companyProfile.postalCode,
      ]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ')
    : '';

  const letterheadMeta = companyProfile
    ? [
        companyProfile.phone ? `Telp: ${companyProfile.phone}` : '',
        companyProfile.email ? `Email: ${companyProfile.email}` : '',
        companyProfile.npwp ? `NPWP: ${companyProfile.npwp}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const accountingStd = companyProfile?.accountingStandard || 'SAK EMKM';
  const hasSignatories = Boolean(
    companyProfile?.directorName?.trim() || companyProfile?.accountantName?.trim()
  );

  const renderLetterheadSub = () => (
    <>
      {letterheadAddress && (
        <p className="text-[11px] text-slate-500 mt-0.5">{letterheadAddress}</p>
      )}
      {letterheadMeta && (
        <p className="text-[11px] text-slate-400 mt-0.5">{letterheadMeta}</p>
      )}
    </>
  );

  const renderSignatureFooter = () => {
    if (!hasSignatories || !companyProfile) return null;
    const cityDate = companyProfile.city?.trim()
      ? `${companyProfile.city.trim()}, ${formatDateID(endDate)}`
      : formatDateID(endDate);
    return (
      <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs">
        <div className="space-y-12">
          <div className="text-slate-600">
            <div>Disusun oleh,</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {companyProfile.accountantTitle || 'Kepala Akuntansi'}
            </div>
          </div>
          <div className="font-bold text-slate-900 underline underline-offset-4">
            {companyProfile.accountantName || '____________________'}
          </div>
        </div>
        <div className="space-y-12">
          <div className="text-slate-600">
            <div>{cityDate}</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {companyProfile.directorTitle || 'Direktur Utama'}
            </div>
          </div>
          <div className="font-bold text-slate-900 underline underline-offset-4">
            {companyProfile.directorName || '____________________'}
          </div>
        </div>
      </div>
    );
  };

  const { incomeStatement, equityStatement, balanceSheet, cashFlow } = statements;
  const isBalanced =
    Math.abs(balanceSheet.totalAssets - balanceSheet.totalLiabilitiesAndEquity) < 1;

  const profitMargin =
    incomeStatement.totalRevenue > 0
      ? ((incomeStatement.netIncome / incomeStatement.totalRevenue) * 100).toFixed(1)
      : '0.0';

  const handlePrint = () => {
    window.print();
  };

  const handleExportAllCSV = () => {
    const rows: (string | number)[][] = [
      ['LAPORAN LABA RUGI', '', ''],
      ['Pendapatan', '', ''],
      ...incomeStatement.revenues.map((r) => [r.code, r.name, r.amount]),
      ['', 'Total Pendapatan', incomeStatement.totalRevenue],
      ['Beban', '', ''],
      ...incomeStatement.expenses.map((e) => [e.code, e.name, e.amount]),
      ['', 'Total Beban', incomeStatement.totalExpense],
      ['', 'Laba / (Rugi) Bersih', incomeStatement.netIncome],
      ['', '', ''],
      ['LAPORAN PERUBAHAN EKUITAS', '', ''],
      ['', 'Modal Awal', equityStatement.beginningCapital],
      ['', 'Penambahan Modal Disetor', equityStatement.capitalAdditions],
      ['', 'Laba / (Rugi) Bersih', equityStatement.netIncome],
      ['', 'Prive Pemilik', -equityStatement.drawings],
      ['', 'Modal Akhir', equityStatement.endingCapital],
      ['', '', ''],
      ['LAPORAN POSISI KEUANGAN (NERACA)', '', ''],
      ['Aset Lancar', '', ''],
      ...balanceSheet.currentAssets.map((a) => [a.code, a.name, a.amount]),
      ['Aset Tetap', '', ''],
      ...balanceSheet.fixedAssets.map((a) => [a.code, a.name, a.amount]),
      ['', 'Total Aset', balanceSheet.totalAssets],
      ['Liabilitas', '', ''],
      ...balanceSheet.liabilities.map((l) => [l.code, l.name, l.amount]),
      ['Ekuitas', '', ''],
      ...balanceSheet.equityAccountsDetail.map((eq) => [eq.code, eq.name, eq.amount]),
      ['', 'Total Liabilitas & Ekuitas', balanceSheet.totalLiabilitiesAndEquity],
    ];
    downloadCSV(
      `laporan-keuangan-${companyName.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Kode', 'Pos Laporan', 'Jumlah (Rp)'],
      rows
    );
  };

  const showIncome = activeTab === 'semua' || activeTab === 'laba-rugi';
  const showEquity = activeTab === 'semua' || activeTab === 'ekuitas';
  const showBalance = activeTab === 'semua' || activeTab === 'neraca';
  const showCashFlow = activeTab === 'semua' || activeTab === 'arus-kas';

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">Tahap 06</span>
              <span aria-hidden="true">·</span>
              <span>Hasil Akhir Siklus Akuntansi</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isBalanced ? 'Neraca Seimbang' : 'Cek Selisih'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Laporan Keuangan Resmi ({accountingStd})
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Empat laporan keuangan utama yang disusun otomatis dari Neraca Lajur: Laba Rugi,
              Perubahan Ekuitas, Laporan Posisi Keuangan (Neraca), dan Laporan Arus Kas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenDateRange && (
              <button
                type="button"
                onClick={onOpenDateRange}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-[#F7F7F4] border border-slate-300 hover:bg-[#EEFA6F] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5" />
                {rangeLabel || periodLabel}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportAllCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'semua', label: 'Semua Laporan (4)' },
                { id: 'laba-rugi', label: '1. Laba Rugi' },
                { id: 'ekuitas', label: '2. Perubahan Ekuitas' },
                { id: 'neraca', label: '3. Posisi Keuangan' },
                { id: 'arus-kas', label: '4. Arus Kas' },
              ] as { id: ReportTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500">
            Margin Laba Bersih:{' '}
            <strong className="font-mono tabular-nums text-slate-900">{profitMargin}%</strong>
          </div>
        </div>
      </div>

      {/* Formal Financial Report Sheets */}
      <div className="space-y-8 print-only-sheet">
        {/* 1. LAPORAN LABA RUGI */}
        {showIncome && (
          <article className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 max-w-4xl mx-auto">
            <header className="text-center pb-5 border-b-2 border-slate-900">
              <p className="text-xs font-medium text-slate-500">{businessType}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{companyName}</h3>
              {renderLetterheadSub()}
              <p className="text-base font-bold text-teal-800 mt-1.5">LAPORAN LABA RUGI</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {startDate
                  ? `Untuk Periode ${formatDateID(startDate)} s.d. ${formatDateID(endDate)}`
                  : `Untuk Periode yang Berakhir ${formatDateID(endDate)} (${periodLabel})`}
              </p>
            </header>

            <div className="mt-6 space-y-6 text-sm">
              {/* Pendapatan */}
              <div>
                <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-200">
                  Pendapatan Usaha
                </h4>
                <div className="divide-y divide-slate-100">
                  {incomeStatement.revenues.length === 0 ? (
                    <div className="py-2.5 text-slate-400 text-xs">Tidak ada pendapatan tercatat</div>
                  ) : (
                    incomeStatement.revenues.map((item) => (
                      <div key={item.code} className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-slate-700">
                          <span className="font-mono text-xs text-slate-400 mr-2">{item.code}</span>
                          {item.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2.5 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                  <span>Total Pendapatan</span>
                  <span className="font-mono tabular-nums">
                    {formatIDR(incomeStatement.totalRevenue)}
                  </span>
                </div>
              </div>

              {/* Beban */}
              <div>
                <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-200">
                  Beban-Beban Usaha
                </h4>
                <div className="divide-y divide-slate-100">
                  {incomeStatement.expenses.length === 0 ? (
                    <div className="py-2.5 text-slate-400 text-xs">Tidak ada beban tercatat</div>
                  ) : (
                    incomeStatement.expenses.map((item) => (
                      <div key={item.code} className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-slate-700">
                          <span className="font-mono text-xs text-slate-400 mr-2">{item.code}</span>
                          {item.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2.5 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                  <span>Total Beban</span>
                  <span className="font-mono tabular-nums">
                    ({formatIDR(incomeStatement.totalExpense)})
                  </span>
                </div>
              </div>

              {/* Net Income */}
              <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between text-base font-bold">
                <span className="text-slate-900">
                  {incomeStatement.netIncome >= 0 ? 'LABA BERSIH PERIODE BERJALAN' : 'RUGI BERSIH PERIODE BERJALAN'}
                </span>
                <span
                  className={`font-mono tabular-nums underline decoration-double underline-offset-4 ${
                    incomeStatement.netIncome >= 0 ? 'text-teal-800' : 'text-rose-700'
                  }`}
                >
                  {formatIDR(incomeStatement.netIncome)}
                </span>
              </div>
            </div>
            {renderSignatureFooter()}
          </article>
        )}

        {/* 2. LAPORAN PERUBAHAN EKUITAS */}
        {showEquity && (
          <article className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 max-w-4xl mx-auto">
            <header className="text-center pb-5 border-b-2 border-slate-900">
              <p className="text-xs font-medium text-slate-500">{businessType}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{companyName}</h3>
              {renderLetterheadSub()}
              <p className="text-base font-bold text-teal-800 mt-1.5">LAPORAN PERUBAHAN EKUITAS</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {startDate
                  ? `Untuk Periode ${formatDateID(startDate)} s.d. ${formatDateID(endDate)}`
                  : `Untuk Periode yang Berakhir ${formatDateID(endDate)} (${periodLabel})`}
              </p>
            </header>

            <div className="mt-6 divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-700">Modal Awal Periode</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatIDR(equityStatement.beginningCapital)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-700">Setoran / Penambahan Modal Selama Periode</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatIDR(equityStatement.capitalAdditions)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-700">
                  {equityStatement.netIncome >= 0
                    ? 'Ditambah: Laba Bersih dari Laporan Laba Rugi'
                    : 'Dikurangi: Rugi Bersih dari Laporan Laba Rugi'}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    equityStatement.netIncome >= 0 ? 'text-teal-800' : 'text-rose-700'
                  }`}
                >
                  {formatIDR(equityStatement.netIncome)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-700">Dikurangi: Pengambilan Pribadi (Prive)</span>
                <span className="font-mono tabular-nums text-rose-700">
                  {equityStatement.drawings > 0
                    ? `(${formatIDR(equityStatement.drawings)})`
                    : 'Rp 0'}
                </span>
              </div>
              <div className="pt-4 mt-2 border-t-2 border-slate-900 flex items-center justify-between text-base font-bold text-slate-900">
                <span>MODAL AKHIR PEMILIK ({formatDateID(endDate)})</span>
                <span className="font-mono tabular-nums underline decoration-double underline-offset-4">
                  {formatIDR(equityStatement.endingCapital)}
                </span>
              </div>
            </div>
            {renderSignatureFooter()}
          </article>
        )}

        {/* 3. LAPORAN POSISI KEUANGAN (NERACA) */}
        {showBalance && (
          <article className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 max-w-4xl mx-auto">
            <header className="text-center pb-5 border-b-2 border-slate-900">
              <p className="text-xs font-medium text-slate-500">{businessType}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{companyName}</h3>
              {renderLetterheadSub()}
              <p className="text-base font-bold text-teal-800 mt-1.5">
                LAPORAN POSISI KEUANGAN (NERACA)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Per Tanggal {formatDateID(endDate)}
              </p>
            </header>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
              {/* Sisi Kiri: ASET */}
              <div className="space-y-5 flex flex-col justify-between">
                <div className="space-y-5">
                  <div>
                    <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-300">
                      ASET LANCAR
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {balanceSheet.currentAssets.map((a) => (
                        <div key={a.code} className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700">
                            <span className="font-mono text-xs text-slate-400 mr-1.5">{a.code}</span>
                            {a.name}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {formatIDR(a.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                      <span>Jumlah Aset Lancar</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(balanceSheet.totalCurrentAssets)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-300">
                      ASET TETAP
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {balanceSheet.fixedAssets.length === 0 ? (
                        <div className="py-2 text-xs text-slate-400">Tidak ada aset tetap</div>
                      ) : (
                        balanceSheet.fixedAssets.map((a) => (
                          <div key={a.code} className="py-2 flex items-center justify-between gap-2">
                            <span className="text-slate-700">
                              <span className="font-mono text-xs text-slate-400 mr-1.5">{a.code}</span>
                              {a.name}
                            </span>
                            <span
                              className={`font-mono tabular-nums whitespace-nowrap ${
                                a.amount < 0 ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              {formatIDR(a.amount)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                      <span>Nilai Buku Aset Tetap</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(balanceSheet.totalFixedAssetsNet)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between text-base font-bold text-slate-900">
                  <span>TOTAL ASET</span>
                  <span className="font-mono tabular-nums underline decoration-double underline-offset-4">
                    {formatIDR(balanceSheet.totalAssets)}
                  </span>
                </div>
              </div>

              {/* Sisi Kanan: LIABILITAS & EKUITAS */}
              <div className="space-y-5 flex flex-col justify-between">
                <div className="space-y-5">
                  <div>
                    <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-300">
                      LIABILITAS (KEWAJIBAN)
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {balanceSheet.liabilities.length === 0 ? (
                        <div className="py-2 text-xs text-slate-400">Tidak ada kewajiban tercatat</div>
                      ) : (
                        balanceSheet.liabilities.map((l) => (
                          <div key={l.code} className="py-2 flex items-center justify-between gap-2">
                            <span className="text-slate-700">
                              <span className="font-mono text-xs text-slate-400 mr-1.5">{l.code}</span>
                              {l.name}
                            </span>
                            <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {formatIDR(l.amount)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                      <span>Jumlah Liabilitas</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(balanceSheet.totalLiabilities)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-300">
                      EKUITAS
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {balanceSheet.equityAccountsDetail.map((eq) => (
                        <div key={eq.code} className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700">
                            <span className="font-mono text-xs text-slate-400 mr-1.5">{eq.code}</span>
                            {eq.name}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {formatIDR(eq.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                      <span>Jumlah Ekuitas</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(balanceSheet.endingEquity)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between text-base font-bold text-slate-900">
                  <span>TOTAL LIABILITAS &amp; EKUITAS</span>
                  <span className="font-mono tabular-nums underline decoration-double underline-offset-4">
                    {formatIDR(balanceSheet.totalLiabilitiesAndEquity)}
                  </span>
                </div>
              </div>
            </div>
            {renderSignatureFooter()}
          </article>
        )}

        {/* 4. LAPORAN ARUS KAS */}
        {showCashFlow && (
          <article className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 max-w-4xl mx-auto">
            <header className="text-center pb-5 border-b-2 border-slate-900">
              <p className="text-xs font-medium text-slate-500">{businessType}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{companyName}</h3>
              {renderLetterheadSub()}
              <p className="text-base font-bold text-teal-800 mt-1.5">
                LAPORAN ARUS KAS (METODE LANGSUNG)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {startDate
                  ? `Untuk Periode ${formatDateID(startDate)} s.d. ${formatDateID(endDate)}`
                  : `Untuk Periode yang Berakhir ${formatDateID(endDate)} (${periodLabel})`}
              </p>
            </header>

            <div className="mt-6 space-y-5 text-sm">
              {/* Aktivitas Operasi */}
              <div>
                <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-200">
                  Arus Kas dari Aktivitas Operasi
                </h4>
                <div className="divide-y divide-slate-100">
                  {cashFlow.operatingItems.length === 0 ? (
                    <div className="py-2 text-xs text-slate-400">Tidak ada arus kas operasi</div>
                  ) : (
                    cashFlow.operatingItems.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between gap-4">
                        <span className="text-slate-700 truncate">{item.description}</span>
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap ${
                            item.amount < 0 ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                  <span>Arus Kas Bersih Aktivitas Operasi</span>
                  <span className="font-mono tabular-nums">{formatIDR(cashFlow.netOperating)}</span>
                </div>
              </div>

              {/* Aktivitas Investasi */}
              <div>
                <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-200">
                  Arus Kas dari Aktivitas Investasi
                </h4>
                <div className="divide-y divide-slate-100">
                  {cashFlow.investingItems.length === 0 ? (
                    <div className="py-2 text-xs text-slate-400">Tidak ada arus kas investasi</div>
                  ) : (
                    cashFlow.investingItems.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between gap-4">
                        <span className="text-slate-700 truncate">{item.description}</span>
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap ${
                            item.amount < 0 ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                  <span>Arus Kas Bersih Aktivitas Investasi</span>
                  <span className="font-mono tabular-nums">{formatIDR(cashFlow.netInvesting)}</span>
                </div>
              </div>

              {/* Aktivitas Pendanaan */}
              <div>
                <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-200">
                  Arus Kas dari Aktivitas Pendanaan
                </h4>
                <div className="divide-y divide-slate-100">
                  {cashFlow.financingItems.length === 0 ? (
                    <div className="py-2 text-xs text-slate-400">Tidak ada arus kas pendanaan</div>
                  ) : (
                    cashFlow.financingItems.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between gap-4">
                        <span className="text-slate-700 truncate">{item.description}</span>
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap ${
                            item.amount < 0 ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-semibold text-slate-900">
                  <span>Arus Kas Bersih Aktivitas Pendanaan</span>
                  <span className="font-mono tabular-nums">{formatIDR(cashFlow.netFinancing)}</span>
                </div>
              </div>

              {/* Reconcile Kas */}
              <div className="pt-3 border-t border-slate-300 space-y-2">
                <div className="flex items-center justify-between text-slate-700">
                  <span>Kenaikan / (Penurunan) Bersih Kas &amp; Bank</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatIDR(cashFlow.netCashChange)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-700">
                  <span>Saldo Kas &amp; Bank Awal Periode</span>
                  <span className="font-mono tabular-nums">{formatIDR(cashFlow.beginningCash)}</span>
                </div>
                <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between text-base font-bold text-slate-900">
                  <span>SALDO KAS &amp; BANK AKHIR PERIODE</span>
                  <span className="font-mono tabular-nums underline decoration-double underline-offset-4">
                    {formatIDR(cashFlow.endingCash)}
                  </span>
                </div>
              </div>
            </div>
            {renderSignatureFooter()}
          </article>
        )}
      </div>
    </div>
  );
};
