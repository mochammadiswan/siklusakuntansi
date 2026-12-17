import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Pencil,
  Plus,
} from 'lucide-react';
import {
  CompanyPeriod,
  CompanyProfile,
  ComputedCycle,
  CycleStageId,
  JournalType,
  UserRole,
} from '../types/accounting';
import { QUICK_GENERAL_TEMPLATES, QuickTransactionTemplate } from '../data/presets';
import { formatDateID, formatIDR } from '../utils/accountingEngine';

interface CycleOverviewProps {
  period: CompanyPeriod;
  companyProfile: CompanyProfile;
  computed: ComputedCycle;
  effectiveRole: UserRole;
  isCloudPeriod: boolean;
  savingCloud: boolean;
  dateRangeLabel: string;
  onOpenDateRange: () => void;
  onOpenCompanyProfile: () => void;
  onSavePresetToCloud: () => void;
  onSelectStage: (stage: CycleStageId) => void;
  onOpenNewTransaction: (type: JournalType, template?: QuickTransactionTemplate) => void;
  onOpenRoleModal: () => void;
}

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(0)} Rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

type PipelineFilter = 'semua' | 'pencatatan' | 'pelaporan';

export const CycleOverview: React.FC<CycleOverviewProps> = ({
  period,
  companyProfile,
  computed,
  effectiveRole,
  isCloudPeriod,
  savingCloud,
  dateRangeLabel,
  onOpenDateRange,
  onOpenCompanyProfile,
  onSavePresetToCloud,
  onSelectStage,
  onOpenNewTransaction,
  onOpenRoleModal,
}) => {
  const [pipelineFilter, setPipelineFilter] = useState<PipelineFilter>('semua');

  const canWrite =
    (effectiveRole === 'admin' || effectiveRole === 'akuntan') &&
    period.status !== 'ditutup';
  const isAdmin = effectiveRole === 'admin';

  const generalCount = period.entries.filter((e) => e.type === 'UMUM').length;
  const adjustCount = period.entries.filter((e) => e.type === 'PENYESUAIAN').length;
  const activeAccountsCount = computed.worksheetRows.length;

  const { incomeStatement, equityStatement, balanceSheet, cashFlow } = computed.statements;
  const { totalAssets, totalLiabilities, totalEquity, isBalanced } = computed.equation;

  const profitMargin =
    incomeStatement.totalRevenue > 0
      ? ((incomeStatement.netIncome / incomeStatement.totalRevenue) * 100).toFixed(1)
      : '0.0';

  const pipelineStages: {
    id: CycleStageId;
    group: 'pencatatan' | 'pelaporan';
    badge: string;
    rightMeta: string;
    barHeight: string;
    value: string;
    unit: string;
    isFirst?: boolean;
    isFinal?: boolean;
  }[] = [
    {
      id: 'jurnal-umum',
      group: 'pencatatan',
      badge: 'Jurnal Umum',
      rightMeta: 'Tahap 01',
      barHeight: 'h-16',
      value: String(generalCount),
      unit: 'entri',
      isFirst: true,
    },
    {
      id: 'buku-besar',
      group: 'pencatatan',
      badge: 'Buku Besar',
      rightMeta: 'Tahap 02',
      barHeight: 'h-14',
      value: String(activeAccountsCount),
      unit: 'akun',
    },
    {
      id: 'neraca-saldo',
      group: 'pencatatan',
      badge: 'Neraca Saldo',
      rightMeta: 'Tahap 03',
      barHeight: 'h-12',
      value: formatCompactRp(computed.worksheetTotals.nsDebit),
      unit: 'saldo',
    },
    {
      id: 'penyesuaian',
      group: 'pelaporan',
      badge: 'Penyesuaian',
      rightMeta: 'Tahap 04',
      barHeight: 'h-10',
      value: String(adjustCount),
      unit: 'entri',
    },
    {
      id: 'neraca-lajur',
      group: 'pelaporan',
      badge: 'Neraca Lajur',
      rightMeta: 'Tahap 05',
      barHeight: 'h-7',
      value: String(computed.worksheetRows.length),
      unit: 'baris',
    },
    {
      id: 'laporan-keuangan',
      group: 'pelaporan',
      badge: 'Laporan Keuangan',
      rightMeta: `${profitMargin}% margin`,
      barHeight: 'h-3.5',
      value: formatCompactRp(incomeStatement.netIncome),
      unit: incomeStatement.netIncome >= 0 ? 'laba' : 'rugi',
      isFinal: true,
    },
  ];

  const visiblePipeline = pipelineStages.filter((s) =>
    pipelineFilter === 'semua' ? true : s.group === pipelineFilter
  );

  const recentEntries = [...period.entries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  const quickTemplates = QUICK_GENERAL_TEMPLATES.slice(0, 3);

  return (
    <div className="space-y-4">
      {/* Row 1: 7-Column Compact KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
          <span className="text-xs font-medium text-slate-500">Jurnal Umum</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214]">
              {generalCount}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">entri</span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
          <span className="text-xs font-medium text-slate-500">Penyesuaian</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214]">
              {adjustCount}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">akhir</span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
          <span className="text-xs font-medium text-slate-500">Akun Aktif</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214]">
              {activeAccountsCount}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">dari {period.accounts.length}</span>
          </div>
        </div>

        <div
          className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]"
          title={formatIDR(totalAssets)}
        >
          <span className="text-xs font-medium text-slate-500">Total Aset</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214] whitespace-nowrap">
              {formatCompactRp(totalAssets)}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">harta</span>
          </div>
        </div>

        <div
          className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]"
          title={formatIDR(totalLiabilities)}
        >
          <span className="text-xs font-medium text-slate-500">Liabilitas</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214] whitespace-nowrap">
              {formatCompactRp(totalLiabilities)}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">utang</span>
          </div>
        </div>

        <div
          className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]"
          title={formatIDR(totalEquity)}
        >
          <span className="text-xs font-medium text-slate-500">Ekuitas Akhir</span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214] whitespace-nowrap">
              {formatCompactRp(totalEquity)}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">modal</span>
          </div>
        </div>

        <div
          className="col-span-2 sm:col-span-1 bg-[#EEFA6F] border border-[#DCE85C] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]"
          title={formatIDR(incomeStatement.netIncome)}
        >
          <span className="text-xs font-semibold text-[#111214]">
            {incomeStatement.netIncome >= 0 ? 'Laba Bersih' : 'Rugi Bersih'}
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#111214] whitespace-nowrap">
              {formatCompactRp(incomeStatement.netIncome)}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono text-[#111214] whitespace-nowrap">
              <ArrowUpRight className="w-3 h-3" />
              {profitMargin}%
            </span>
          </div>
        </div>
      </section>

      {/* Row 2: Full-Width Accounting Cycle Pipeline Container */}
      <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111214]">
              Alur Siklus Akuntansi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jurnal Umum hingga penyusunan Laporan Keuangan · {period.companyName} · {dateRangeLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDateRange}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F4F4F0] hover:bg-[#EEFA6F] text-[#111214] rounded-full transition-colors whitespace-nowrap cursor-pointer"
              title="Ubah rentang tanggal data & laporan"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>{dateRangeLabel}</span>
            </button>

            <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F0] rounded-full">
              {(
                [
                  { id: 'semua', label: 'Semua Tahap' },
                  { id: 'pencatatan', label: 'Pencatatan' },
                  { id: 'pelaporan', label: 'Pelaporan' },
                ] as { id: PipelineFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPipelineFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                    pipelineFilter === tab.id
                      ? 'bg-[#111214] text-white'
                      : 'text-slate-600 hover:text-[#111214]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenCompanyProfile}
              aria-label="Kelola profil perusahaan"
              title="Kelola profil perusahaan"
              className="w-8 h-8 rounded-full border border-[#E2E2DC] hover:bg-[#F4F4F0] flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Horizontal 6-Stage Pipeline Grid */}
        <div
          className={`grid gap-3 ${
            visiblePipeline.length <= 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6'
          }`}
        >
          {visiblePipeline.map((stage) => (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectStage(stage.id)}
              className="group text-left bg-[#F4F4F0] hover:bg-[#EFEFE9] border border-transparent hover:border-[#D4D4CC] rounded-2xl p-3.5 flex flex-col justify-between min-h-[168px] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold truncate ${
                    stage.isFinal
                      ? 'bg-[#111214] text-white'
                      : stage.isFirst
                      ? 'bg-[#EEFA6F] text-[#111214]'
                      : 'bg-white text-[#111214]'
                  }`}
                >
                  {stage.badge}
                </span>
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-0.5 whitespace-nowrap shrink-0">
                  {stage.rightMeta}
                  <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>

              <div className="my-3 flex items-end h-16 w-full">
                {stage.isFinal ? (
                  <div className={`w-full ${stage.barHeight} rounded-md bg-[#EEFA6F]`} />
                ) : (
                  <div
                    className={`w-full ${stage.barHeight} rounded-xl border border-[#D4D4CC] bg-white bg-hatch-pattern`}
                  />
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#111214] tracking-tight">
                  {stage.value}
                </span>
                <span className="text-xs text-slate-500">{stage.unit}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Row 3: 3-Column Bento Bottom Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Column 1: Transaksi Terbaru */}
        <div className="lg:col-span-4 bg-white border border-[#E2E2DC] rounded-[24px] p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-[#111214]">Transaksi Terbaru</h3>
              <button
                type="button"
                onClick={() => onSelectStage('jurnal-umum')}
                className="text-xs font-medium text-slate-500 hover:text-[#111214] inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                Semua jurnal
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Belum ada transaksi tercatat pada periode ini.
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFEA]">
                {recentEntries.map((entry) => {
                  const total = entry.lines.reduce((s, l) => s + l.debit, 0);
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() =>
                        onSelectStage(entry.type === 'PENYESUAIAN' ? 'penyesuaian' : 'jurnal-umum')
                      }
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F9F9F6] rounded-lg px-1 -mx-1 transition-colors cursor-pointer"
                    >
                      <div className="w-16 shrink-0">
                        <div className="text-xs font-bold font-mono tabular-nums text-[#111214]">
                          {entry.ref}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDateID(entry.date)}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#111214] truncate">
                          {entry.description}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {entry.type === 'PENYESUAIAN' ? 'Penyesuaian' : 'Jurnal Umum'} ·{' '}
                          {entry.lines.length} baris
                        </div>
                      </div>
                      <div className="text-xs font-mono tabular-nums font-semibold text-[#111214] whitespace-nowrap shrink-0">
                        {formatCompactRp(total)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#F4F4F0] rounded-2xl p-3.5 space-y-2.5">
            <div className="text-[11px] font-medium text-slate-500">
              {canWrite ? 'Catat cepat hari ini' : 'Akses pencatatan dibatasi'}
            </div>
            {canWrite ? (
              <div className="flex flex-wrap gap-1.5">
                {quickTemplates.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => onOpenNewTransaction('UMUM', tpl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-[#EEFA6F] text-[#111214] border border-dashed border-[#CECEC6] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    {tpl.label.replace('Setoran ', '').replace(' Tunai', '')}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Level Manajer / Auditor hanya dapat meninjau jurnal dan mencetak laporan.
              </p>
            )}
          </div>
        </div>

        {/* Column 2: Ringkasan 4 Laporan Keuangan */}
        <div className="lg:col-span-4 bg-white border border-[#E2E2DC] rounded-[24px] p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-[#111214]">
                  Ringkasan Laporan Keuangan
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Otomatis diperbarui dari Neraca Lajur
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#EEFA6F] text-[#111214] text-[11px] font-bold whitespace-nowrap">
                4 laporan
              </span>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  code: 'LR',
                  title: 'Laporan Laba Rugi',
                  sub: `Pendapatan ${formatCompactRp(incomeStatement.totalRevenue)} · Beban ${formatCompactRp(incomeStatement.totalExpense)}`,
                  value: formatIDR(incomeStatement.netIncome),
                },
                {
                  code: 'PE',
                  title: 'Perubahan Ekuitas',
                  sub: `Modal akhir per ${formatDateID(period.endDate)}`,
                  value: formatIDR(equityStatement.endingCapital),
                },
                {
                  code: 'PK',
                  title: 'Posisi Keuangan (Neraca)',
                  sub: `Total Aset = Liabilitas + Ekuitas`,
                  value: formatIDR(balanceSheet.totalAssets),
                },
                {
                  code: 'AK',
                  title: 'Laporan Arus Kas',
                  sub: `Saldo kas & bank akhir periode`,
                  value: formatIDR(cashFlow.endingCash),
                },
              ].map((rep) => (
                <div
                  key={rep.code}
                  className="p-3 rounded-2xl bg-[#F7F7F4] border border-[#E7E7E1] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-white border border-[#E2E2DC] text-[11px] font-bold font-mono text-[#111214] flex items-center justify-center shrink-0">
                      {rep.code}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111214] truncate">
                        {rep.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {rep.sub} · <span className="font-mono text-[#111214]">{rep.value}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectStage('laporan-keuangan')}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-white hover:bg-[#111214] hover:text-white border border-[#DCDCD5] rounded-full transition-colors shrink-0 cursor-pointer"
                  >
                    Buka
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 3: 3 Stacked Control & Audit Cards */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          {/* Card 1: Persamaan Dasar Akuntansi */}
          <div className="bg-white border border-[#E2E2DC] rounded-[20px] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111214]">
                Persamaan Dasar Akuntansi
              </span>
              {isBalanced ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Seimbang
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Selisih
                </span>
              )}
            </div>
            <div className="flex items-center justify-between text-xs pt-1 border-t border-[#EFEFEA]">
              <span className="text-slate-600">Total Aset</span>
              <span className="font-mono tabular-nums font-semibold text-[#111214]">
                {formatIDR(totalAssets)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Liabilitas + Ekuitas</span>
              <span className="font-mono tabular-nums font-semibold text-[#111214]">
                {formatIDR(totalLiabilities + totalEquity)}
              </span>
            </div>
          </div>

          {/* Card 2: Profil Perusahaan & Sinkronisasi Firebase */}
          <div className="bg-white border border-[#E2E2DC] rounded-[20px] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111214]">
                <Building2 className="w-3.5 h-3.5" />
                Profil Perusahaan
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                {companyProfile.isSavedToCloud ? 'Firebase Aktif' : 'Belum Lengkap'}
              </span>
            </div>

            <div className="space-y-1 pt-0.5">
              <div className="text-xs font-semibold text-[#111214] truncate">
                {companyProfile.companyName || period.companyName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {companyProfile.businessType || period.businessType}
              </div>
              {(companyProfile.npwp || companyProfile.city) && (
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  {[companyProfile.city, companyProfile.npwp ? `NPWP ${companyProfile.npwp}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                onClick={onOpenCompanyProfile}
                className="w-full py-2 px-3 text-xs font-semibold text-[#111214] bg-[#F4F4F0] hover:bg-[#EEFA6F] rounded-xl transition-colors cursor-pointer"
              >
                {canWrite ? 'Kelola & Edit Profil Perusahaan' : 'Lihat Profil Perusahaan'}
              </button>
              {!isCloudPeriod && isAdmin && (
                <button
                  type="button"
                  onClick={onSavePresetToCloud}
                  disabled={savingCloud}
                  className="w-full py-2 px-3 text-xs font-semibold text-[#111214] bg-[#EEFA6F] hover:bg-[#e5f354] rounded-xl transition-colors cursor-pointer"
                >
                  {savingCloud ? 'Menyimpan ke Cloud...' : 'Aktifkan Penyimpanan Periode Cloud'}
                </button>
              )}
            </div>
          </div>

          {/* Card 3: Penutupan & Level Akses */}
          <div className="bg-white border border-[#E2E2DC] rounded-[20px] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111214]">
                Penutupan &amp; Hak Akses
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {computed.closingEntries.length} entri penutup
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onSelectStage('penutup')}
                className="flex-1 py-2 px-3 text-xs font-semibold bg-[#F4F4F0] hover:bg-[#EAEAE4] text-[#111214] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Jurnal Penutup
              </button>
              <button
                type="button"
                onClick={onOpenRoleModal}
                className="flex-1 py-2 px-3 text-xs font-semibold bg-[#111214] hover:bg-neutral-800 text-white rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Atur Level
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
