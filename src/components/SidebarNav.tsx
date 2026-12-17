import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Calculator,
  CalendarRange,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Scale,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  Account,
  CompanyPeriod,
  ComputedCycle,
  CycleStageId,
  DateRangeSettings,
  UserProfile,
  UserRole,
} from '../types/accounting';
import { formatDateID, summarizeCashEntry } from '../utils/accountingEngine';

interface SidebarNavProps {
  activeStage: CycleStageId;
  onSelectStage: (stage: CycleStageId) => void;
  period: CompanyPeriod;
  computed: ComputedCycle;
  userProfile: UserProfile;
  effectiveRole: UserRole;
  cloudPeriods: CompanyPeriod[];
  activeCloudPeriodId: string | null;
  onSelectCloudPeriod: (id: string) => void;
  dateRange: DateRangeSettings;
  onOpenDateRange: () => void;
  onOpenCOA: () => void;
  onOpenRoleModal: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ROLE_NAME: Record<UserRole, string> = {
  admin: 'Kepala Akuntansi',
  akuntan: 'Staf Akuntansi',
  manajer: 'Manajer / Auditor',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'SA';
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeStage,
  onSelectStage,
  period,
  computed,
  userProfile,
  effectiveRole,
  cloudPeriods,
  activeCloudPeriodId,
  onSelectCloudPeriod,
  dateRange,
  onOpenDateRange,
  onOpenCOA,
  onOpenRoleModal,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const accountMap: Record<string, Account> = {};
  for (const acc of period.accounts) accountMap[acc.code] = acc;

  let cashInCount = 0;
  let cashOutCount = 0;
  for (const entry of period.entries) {
    const summary = summarizeCashEntry(entry, accountMap);
    if (summary?.direction === 'MASUK') cashInCount += 1;
    else if (summary?.direction === 'KELUAR') cashOutCount += 1;
  }

  const generalCount = period.entries.filter((e) => e.type === 'UMUM').length;
  const adjustCount = period.entries.filter((e) => e.type === 'PENYESUAIAN').length;
  const ledgerCount = computed.worksheetRows.length;
  const closingCount = computed.closingEntries.length;

  const cashItems: {
    id: CycleStageId;
    label: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'kas-masuk',
      label: 'Penerimaan (Kas Masuk)',
      count: cashInCount,
      icon: <ArrowDownLeft className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'kas-keluar',
      label: 'Pembayaran (Kas Keluar)',
      count: cashOutCount,
      icon: <ArrowUpRight className="w-4 h-4 shrink-0" />,
    },
  ];

  const cycleItems: {
    id: CycleStageId;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'jurnal-umum',
      label: 'Jurnal Umum',
      count: generalCount,
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'buku-besar',
      label: 'Buku Besar',
      count: ledgerCount,
      icon: <Layers className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'neraca-saldo',
      label: 'Neraca Saldo',
      count: ledgerCount,
      icon: <Scale className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'penyesuaian',
      label: 'Penyesuaian',
      count: adjustCount,
      icon: <Calculator className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'neraca-lajur',
      label: 'Neraca Lajur',
      count: ledgerCount,
      icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'laporan-keuangan',
      label: 'Laporan Keuangan',
      count: 4,
      icon: <FileText className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'penutup',
      label: 'Jurnal Penutup',
      count: closingCount,
      icon: <Lock className="w-4 h-4 shrink-0" />,
    },
  ];

  const handleNav = (stage: CycleStageId) => {
    onSelectStage(stage);
    onCloseMobile();
  };

  const sidebarBody = (
    <aside className="w-[260px] bg-white border border-[#E2E2DC] rounded-[24px] p-4 flex flex-col justify-between h-full select-none">
      <div className="space-y-4 overflow-y-auto pr-0.5">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1 pt-0.5">
          <button
            type="button"
            onClick={() => handleNav('siklus')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-[#111214] text-[#EEFA6F] flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
              SA
            </div>
            <span className="text-[15px] font-bold tracking-tight text-[#111214] whitespace-nowrap">
              Siklus Akuntansi
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Company / Period Switcher Card */}
        <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-3">
          <button
            type="button"
            onClick={() => handleNav('profil-perusahaan')}
            className="w-full flex items-start gap-2.5 text-left group cursor-pointer"
            title="Buka Profil Perusahaan"
          >
            <div className="w-7 h-7 rounded-lg bg-white border border-[#E2E2DC] group-hover:bg-[#111214] group-hover:text-[#EEFA6F] flex items-center justify-center text-[#111214] shrink-0 mt-0.5 transition-colors">
              <Wallet className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#111214] truncate">
                {period.companyName}
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {period.periodLabel} · {period.accounts.length} akun
              </div>
            </div>
          </button>
          {cloudPeriods.length > 1 && (
            <select
              value={activeCloudPeriodId ?? ''}
              onChange={(e) => onSelectCloudPeriod(e.target.value)}
              aria-label="Pilih Periode"
              className="mt-2.5 w-full px-2 py-1 text-[11px] font-medium bg-white border border-[#E2E2DC] rounded-lg text-[#111214] focus:outline-none"
            >
              {cloudPeriods.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.periodLabel} ({cp.status === 'ditutup' ? 'Ditutup' : 'Aktif'})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Primary Dashboard Item */}
        <button
          type="button"
          onClick={() => handleNav('siklus')}
          className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
            activeStage === 'siklus'
              ? 'bg-[#111214] text-white'
              : 'text-slate-700 hover:bg-[#F4F4F0]'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          <span>Ringkasan Siklus</span>
        </button>

        {/* Section: Kas & Bank */}
        <div className="space-y-1">
          <div className="px-3 pt-1 pb-1 text-[11px] font-medium text-slate-400">
            Kas &amp; Bank
          </div>
          {cashItems.map((item) => {
            const isActive = activeStage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111214] text-white font-semibold'
                    : 'text-slate-700 hover:bg-[#F4F4F0]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isActive ? 'text-[#EEFA6F]' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Section 1: Siklus Akuntansi */}
        <div className="space-y-1">
          <div className="px-3 pt-1 pb-1 text-[11px] font-medium text-slate-400">
            Siklus Akuntansi
          </div>
          {cycleItems.map((item) => {
            const isActive = activeStage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111214] text-white font-semibold'
                    : 'text-slate-700 hover:bg-[#F4F4F0]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isActive ? 'text-[#EEFA6F]' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Section 2: Ruang Kerja */}
        <div className="space-y-1">
          <div className="px-3 pt-1 pb-1 text-[11px] font-medium text-slate-400">
            Ruang Kerja
          </div>
          <button
            type="button"
            onClick={() => handleNav('profil-perusahaan')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              activeStage === 'profil-perusahaan'
                ? 'bg-[#111214] text-white font-semibold'
                : 'text-slate-700 hover:bg-[#F4F4F0]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Building2 className="w-4 h-4 shrink-0" />
              <span className="truncate">Profil Perusahaan</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenCOA();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F4F4F0] rounded-full transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Bagan Akun (COA)</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">
              {period.accounts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDateRange();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F4F4F0] rounded-full transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <CalendarRange className="w-4 h-4 shrink-0" />
              <span className="truncate">Rentang Tanggal</span>
            </span>
            <span className="font-mono tabular-nums text-[10px] text-slate-500 shrink-0">
              {dateRange.enabled ? `>= ${formatDateID(dateRange.startDate).slice(0, 6)}` : 'Semua'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenRoleModal();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F4F4F0] rounded-full transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <Settings className="w-4 h-4 shrink-0" />
              <span>Level &amp; Pengguna</span>
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Chartreuse Highlight Card + User Profile Footer */}
      <div className="pt-4 space-y-3 shrink-0">
        <div className="bg-[#EEFA6F] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#111214] text-[#EEFA6F] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#111214] truncate">
                {ROLE_NAME[effectiveRole]}
              </div>
              <div className="text-[11px] text-[#111214]/75 truncate">
                {computed.equation.isBalanced ? 'Neraca seimbang' : 'Perlu cek saldo'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenRoleModal();
              onCloseMobile();
            }}
            className="w-full bg-white hover:bg-neutral-50 text-[#111214] rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
          >
            <span>
              {userProfile.role === 'admin' ? 'Ubah / Uji Level' : 'Lihat Hak Akses'}
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* User Profile Row */}
        <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenRoleModal}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-[#E2E2DC] text-[#111214] flex items-center justify-center text-xs font-bold shrink-0">
              {getInitials(userProfile.displayName)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#111214] truncate">
                {userProfile.displayName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {ROLE_NAME[effectiveRole]}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar"
            title="Keluar"
            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-white rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <div className="hidden lg:block w-[260px] shrink-0 no-print">
        <div className="sticky top-5 h-[calc(100vh-2.5rem)]">{sidebarBody}</div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 p-3 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};
