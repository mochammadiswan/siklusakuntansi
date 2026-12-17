import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  CalendarRange,
  ChevronRight,
  Menu,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { auth } from './firebase';
import {
  Account,
  CompanyPeriod,
  CompanyProfile,
  CycleStageId,
  DateRangeSettings,
  JournalEntry,
  JournalType,
  UserProfile,
  UserRole,
} from './types/accounting';
import { PRESET_PERIODS, QuickTransactionTemplate } from './data/presets';
import { computeAccountingCycle, formatDateID, formatIDR } from './utils/accountingEngine';
import {
  checkNeedsAdminSetup,
  closePeriodFirebase,
  createDefaultCompanyProfile,
  createPeriodFirebase,
  createUserByAdminFirebase,
  deleteEntryFirebase,
  deleteUserFirebase,
  fetchCompanyProfileFirebase,
  fetchCurrentUserProfile,
  fetchPeriodsFirebase,
  fetchUsersFirebase,
  loginWithUsernameFirebase,
  logoutFirebase,
  registerAccountFirebase,
  saveCompanyProfileFirebase,
  setupFirstAdminFirebase,
  updatePeriodFirebase,
  updateUserRoleFirebase,
  upsertEntryFirebase,
} from './services/firestoreAccounting';
import { SidebarNav } from './components/SidebarNav';
import { CycleOverview } from './components/CycleOverview';
import { JournalView } from './components/JournalView';
import { LedgerView } from './components/LedgerView';
import { TrialBalanceView } from './components/TrialBalanceView';
import { WorksheetView } from './components/WorksheetView';
import { FinancialStatementsView } from './components/FinancialStatementsView';
import { ClosingView } from './components/ClosingView';
import { CompanyProfileView } from './components/CompanyProfileView';
import { TransactionModal } from './components/TransactionModal';
import { CashBookView, CashQuickPreset } from './components/CashBookView';
import { CashTransactionModal } from './components/CashTransactionModal';
import { ChartOfAccountsModal } from './components/ChartOfAccountsModal';
import { DateRangeSettingsModal } from './components/DateRangeSettingsModal';
import { LoginGate } from './components/LoginGate';
import { RoleAccessModal } from './components/RoleAccessModal';

const DEFAULT_DATE_RANGE: DateRangeSettings = {
  enabled: true,
  startDate: '2025-01-01',
  endDate: '2026-12-31',
};

function readSavedDateRange(uid?: string): DateRangeSettings {
  if (typeof window === 'undefined') return DEFAULT_DATE_RANGE;
  try {
    const raw = window.localStorage.getItem(
      uid ? `sa_date_range_${uid}` : 'sa_date_range_default'
    );
    if (!raw) return DEFAULT_DATE_RANGE;
    const parsed = JSON.parse(raw) as Partial<DateRangeSettings>;
    if (
      typeof parsed.enabled === 'boolean' &&
      typeof parsed.startDate === 'string' &&
      typeof parsed.endDate === 'string'
    ) {
      return {
        enabled: parsed.enabled,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
      };
    }
    return DEFAULT_DATE_RANGE;
  } catch {
    return DEFAULT_DATE_RANGE;
  }
}

const ROLE_SHORT_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  akuntan: 'Akuntan',
  manajer: 'Manajer',
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export default function App() {
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [loadingAuthStatus, setLoadingAuthStatus] = useState(true);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const authActionInFlightRef = useRef(false);

  const [cloudPeriods, setCloudPeriods] = useState<CompanyPeriod[]>([]);
  const [activeCloudPeriodId, setActiveCloudPeriodId] = useState<string | null>(null);
  const [localPreset, setLocalPreset] = useState<CompanyPeriod>(() =>
    structuredClone(PRESET_PERIODS[0])
  );
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() =>
    createDefaultCompanyProfile(
      PRESET_PERIODS[0].companyName,
      PRESET_PERIODS[0].businessType
    )
  );
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);

  const [activeStage, setActiveStage] = useState<CycleStageId>('siklus');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<JournalType>('UMUM');
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [txTemplate, setTxTemplate] = useState<QuickTransactionTemplate | null>(null);

  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [cashModalMode, setCashModalMode] = useState<'MASUK' | 'KELUAR'>('MASUK');
  const [editingCashEntry, setEditingCashEntry] = useState<JournalEntry | null>(null);
  const [cashPreset, setCashPreset] = useState<CashQuickPreset | null>(null);

  const [coaOpen, setCoaOpen] = useState(false);
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeSettings>(() => readSavedDateRange());
  const [roleModalOpen, setRoleModalOpen] = useState(false);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const needs = await checkNeedsAdminSetup();
      setNeedsAdminSetup(needs);
    } catch {
      // handled gracefully in UI
    }
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    setLoadingPeriods(true);
    try {
      const [list, savedProfile] = await Promise.all([
        fetchPeriodsFirebase(),
        fetchCompanyProfileFirebase(),
      ]);
      setCloudPeriods(list);
      const aktif = list.length > 0 ? list.find((p) => p.status === 'aktif') ?? list[0] : null;
      setActiveCloudPeriodId(aktif ? aktif.id : null);

      if (savedProfile) {
        setCompanyProfile(savedProfile);
      } else if (aktif) {
        setCompanyProfile(
          createDefaultCompanyProfile(aktif.companyName, aktif.businessType)
        );
      }
    } finally {
      setLoadingPeriods(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    refreshAuthStatus();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (authActionInFlightRef.current) return;

      if (!fbUser) {
        setUserProfile(null);
        setCloudPeriods([]);
        setActiveCloudPeriodId(null);
        setLoadingAuthStatus(false);
        return;
      }

      try {
        const profile = await fetchCurrentUserProfile(fbUser.uid);
        if (!active) return;
        if (profile) {
          setUserProfile(profile);
          setNeedsAdminSetup(false);
          await loadAuthenticatedWorkspace();
        } else {
          setUserProfile(null);
        }
      } catch {
        if (active) setUserProfile(null);
      } finally {
        if (active) setLoadingAuthStatus(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshAuthStatus, loadAuthenticatedWorkspace]);

  const handleLogin = async (username: string, password: string) => {
    authActionInFlightRef.current = true;
    try {
      const profile = await loginWithUsernameFirebase({ username, password });
      setUserProfile(profile);
      setPreviewRole(null);
      setNeedsAdminSetup(false);
      await loadAuthenticatedWorkspace();
    } finally {
      authActionInFlightRef.current = false;
    }
  };

  const handleSetupAdmin = async (
    username: string,
    displayName: string,
    password: string
  ) => {
    authActionInFlightRef.current = true;
    try {
      const profile = await setupFirstAdminFirebase({ username, displayName, password });
      setNeedsAdminSetup(false);
      setUserProfile(profile);
      setPreviewRole(null);
      await loadAuthenticatedWorkspace();
    } finally {
      authActionInFlightRef.current = false;
    }
  };

  const handleRegister = async (
    username: string,
    displayName: string,
    password: string
  ) => {
    authActionInFlightRef.current = true;
    try {
      const profile = await registerAccountFirebase({ username, displayName, password });
      setUserProfile(profile);
      setPreviewRole(null);
      await loadAuthenticatedWorkspace();
    } finally {
      authActionInFlightRef.current = false;
    }
  };

  const handleLogout = async () => {
    await logoutFirebase();
    setUserProfile(null);
    setCloudPeriods([]);
    setActiveCloudPeriodId(null);
    setPreviewRole(null);
    setGlobalSearch('');
    setTxModalOpen(false);
    setCashModalOpen(false);
    setCoaOpen(false);
    setRoleModalOpen(false);
    setActiveStage('siklus');
    await refreshAuthStatus();
  };

  useEffect(() => {
    if (userProfile?.uid) {
      setDateRange(readSavedDateRange(userProfile.uid));
    }
  }, [userProfile?.uid]);

  const effectiveRole: UserRole =
    userProfile?.role === 'admin' && previewRole
      ? previewRole
      : userProfile?.role ?? 'manajer';

  const activeCloudPeriod = useMemo(
    () => cloudPeriods.find((p) => p.id === activeCloudPeriodId) ?? null,
    [cloudPeriods, activeCloudPeriodId]
  );

  const period: CompanyPeriod = activeCloudPeriod ?? localPreset;
  const isCloudPeriod = Boolean(activeCloudPeriod);

  const effectiveCompanyName = companyProfile.companyName.trim() || period.companyName;
  const effectiveBusinessType = companyProfile.businessType.trim() || period.businessType;

  const scopedPeriod: CompanyPeriod = useMemo(() => {
    const basePeriod: CompanyPeriod = {
      ...period,
      companyName: effectiveCompanyName,
      businessType: effectiveBusinessType,
    };
    if (!dateRange.enabled) return basePeriod;
    const filteredEntries = period.entries.filter((e) => {
      if (dateRange.startDate && e.date < dateRange.startDate) return false;
      if (dateRange.endDate && e.date > dateRange.endDate) return false;
      return true;
    });
    return {
      ...basePeriod,
      startDate: dateRange.startDate || period.startDate,
      endDate: dateRange.endDate || period.endDate,
      entries: filteredEntries,
    };
  }, [period, dateRange, effectiveCompanyName, effectiveBusinessType]);

  const dateRangeLabel = dateRange.enabled
    ? `${formatDateID(dateRange.startDate)} – ${formatDateID(dateRange.endDate)}`
    : `Semua (${period.periodLabel})`;

  const canWriteEntries =
    (effectiveRole === 'admin' || effectiveRole === 'akuntan') &&
    period.status !== 'ditutup';
  const canCloseBook = effectiveRole === 'admin' && period.status !== 'ditutup';

  const computed = useMemo(() => computeAccountingCycle(scopedPeriod), [scopedPeriod]);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const matchedEntries = scopedPeriod.entries
      .filter(
        (e) =>
          e.ref.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((e) => ({
        key: `e-${e.id}`,
        title: `${e.ref} · ${e.description}`,
        subtitle: formatIDR(e.lines.reduce((s, l) => s + l.debit, 0)),
        stage: (e.type === 'PENYESUAIAN' ? 'penyesuaian' : 'jurnal-umum') as CycleStageId,
      }));

    const matchedAccounts = period.accounts
      .filter(
        (a) =>
          a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((a) => ({
        key: `a-${a.code}`,
        title: `${a.code} — ${a.name}`,
        subtitle: a.category,
        stage: 'buku-besar' as CycleStageId,
      }));

    return [...matchedEntries, ...matchedAccounts].slice(0, 6);
  }, [globalSearch, scopedPeriod, period.accounts]);

  const handleOpenNewTransaction = (
    type: JournalType,
    template?: QuickTransactionTemplate
  ) => {
    if (!canWriteEntries) return;
    setEditingEntry(null);
    setTxModalType(type);
    setTxTemplate(template ?? null);
    setTxModalOpen(true);
  };

  const handleEditEntry = (entry: JournalEntry) => {
    if (!canWriteEntries) return;
    setEditingEntry(entry);
    setTxModalType(entry.type);
    setTxTemplate(null);
    setTxModalOpen(true);
  };

  const handleOpenNewCash = (mode: 'MASUK' | 'KELUAR', preset?: CashQuickPreset) => {
    if (!canWriteEntries) return;
    setEditingCashEntry(null);
    setCashModalMode(mode);
    setCashPreset(preset ?? null);
    setCashModalOpen(true);
  };

  const handleEditCash = (entry: JournalEntry, mode: 'MASUK' | 'KELUAR') => {
    if (!canWriteEntries) return;
    setEditingCashEntry(entry);
    setCashModalMode(mode);
    setCashPreset(null);
    setCashModalOpen(true);
  };

  const handleSaveEntry = async (saved: JournalEntry) => {
    if (!userProfile || !canWriteEntries) return;

    if (activeCloudPeriod) {
      const isEdit = activeCloudPeriod.entries.some((e) => e.id === saved.id);
      const persisted = await upsertEntryFirebase(
        activeCloudPeriod.id,
        saved,
        userProfile.uid,
        userProfile.displayName,
        isEdit
      );
      setCloudPeriods((prev) =>
        prev.map((p) => {
          if (p.id !== activeCloudPeriod.id) return p;
          const nextEntries = isEdit
            ? p.entries.map((e) => (e.id === persisted.id ? persisted : e))
            : [...p.entries, persisted];
          return { ...p, entries: nextEntries };
        })
      );
    } else {
      setLocalPreset((prev) => {
        const exists = prev.entries.some((e) => e.id === saved.id);
        const nextEntries = exists
          ? prev.entries.map((e) => (e.id === saved.id ? saved : e))
          : [...prev.entries, saved];
        return { ...prev, entries: nextEntries };
      });
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!userProfile || !canWriteEntries) return;
    if (activeCloudPeriod) {
      await deleteEntryFirebase(activeCloudPeriod.id, id);
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id
            ? { ...p, entries: p.entries.filter((e) => e.id !== id) }
            : p
        )
      );
    } else {
      setLocalPreset((prev) => ({
        ...prev,
        entries: prev.entries.filter((e) => e.id !== id),
      }));
    }
  };

  const handleSavePresetToCloud = async () => {
    if (!userProfile || userProfile.role !== 'admin') return;
    setSavingCloud(true);
    try {
      const created = await createPeriodFirebase(
        {
          ...localPreset,
          companyName: effectiveCompanyName,
          businessType: effectiveBusinessType,
        },
        userProfile.uid,
        userProfile.displayName
      );
      setCloudPeriods((prev) => [created, ...prev]);
      setActiveCloudPeriodId(created.id);
    } finally {
      setSavingCloud(false);
    }
  };

  const handleSaveCompanyProfile = async (nextProfile: CompanyProfile) => {
    if (!userProfile) return;
    if (effectiveRole !== 'admin' && effectiveRole !== 'akuntan') {
      throw new Error('Hanya Admin atau Akuntan yang dapat mengubah profil perusahaan.');
    }

    const saved = await saveCompanyProfileFirebase(nextProfile, userProfile.uid);
    setCompanyProfile(saved);

    if (activeCloudPeriod && activeCloudPeriod.status !== 'ditutup') {
      await updatePeriodFirebase(activeCloudPeriod.id, {
        companyName: saved.companyName,
        businessType: saved.businessType,
      });
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id
            ? {
                ...p,
                companyName: saved.companyName,
                businessType: saved.businessType,
              }
            : p
        )
      );
    } else if (!activeCloudPeriod) {
      setLocalPreset((prev) => ({
        ...prev,
        companyName: saved.companyName,
        businessType: saved.businessType,
      }));
    }
  };

  const handleApplyDateRange = async (
    nextSettings: DateRangeSettings,
    syncPeriodToCloud: boolean
  ) => {
    setDateRange(nextSettings);
    try {
      const storageKey = userProfile?.uid
        ? `sa_date_range_${userProfile.uid}`
        : 'sa_date_range_default';
      window.localStorage.setItem(storageKey, JSON.stringify(nextSettings));
    } catch {
      // Ignore storage quota errors
    }

    if (syncPeriodToCloud && canWriteEntries) {
      if (activeCloudPeriod) {
        await updatePeriodFirebase(activeCloudPeriod.id, {
          startDate: nextSettings.startDate,
          endDate: nextSettings.endDate,
        });
        setCloudPeriods((prev) =>
          prev.map((p) =>
            p.id === activeCloudPeriod.id
              ? {
                  ...p,
                  startDate: nextSettings.startDate,
                  endDate: nextSettings.endDate,
                }
              : p
          )
        );
      } else {
        setLocalPreset((prev) => ({
          ...prev,
          startDate: nextSettings.startDate,
          endDate: nextSettings.endDate,
        }));
      }
    }
  };

  const handleAddAccount = async (account: Account) => {
    if (!userProfile || !canWriteEntries) return;
    const nextAccounts = [...period.accounts, account];
    if (activeCloudPeriod) {
      await updatePeriodFirebase(activeCloudPeriod.id, {
        accounts: nextAccounts,
      });
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id ? { ...p, accounts: nextAccounts } : p
        )
      );
    } else {
      setLocalPreset((prev) => ({ ...prev, accounts: nextAccounts }));
    }
  };

  const handleUpdateAccount = async (oldCode: string, updatedAccount: Account) => {
    if (!userProfile || !canWriteEntries) return;
    const nextAccounts = period.accounts.map((acc) =>
      acc.code === oldCode ? updatedAccount : acc
    );
    const isRenamed = oldCode !== updatedAccount.code;
    const applyRename = (entries: JournalEntry[]) =>
      isRenamed
        ? entries.map((entry) => ({
            ...entry,
            lines: entry.lines.map((line) =>
              line.accountCode === oldCode
                ? { ...line, accountCode: updatedAccount.code }
                : line
            ),
          }))
        : entries;

    if (activeCloudPeriod) {
      await updatePeriodFirebase(
        activeCloudPeriod.id,
        {
          accounts: nextAccounts,
          ...(isRenamed
            ? { renamedAccountCode: { oldCode, newCode: updatedAccount.code } }
            : {}),
        },
        activeCloudPeriod.entries
      );
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id
            ? { ...p, accounts: nextAccounts, entries: applyRename(p.entries) }
            : p
        )
      );
    } else {
      setLocalPreset((prev) => ({
        ...prev,
        accounts: nextAccounts,
        entries: applyRename(prev.entries),
      }));
    }
  };

  const handleDeleteAccount = async (code: string) => {
    if (!userProfile || !canWriteEntries) return;
    const isUsedInEntries = period.entries.some((entry) =>
      entry.lines.some((line) => line.accountCode === code)
    );
    if (isUsedInEntries) {
      throw new Error(
        `Akun ${code} masih digunakan pada transaksi jurnal dan tidak dapat dihapus.`
      );
    }
    const targetAcc = period.accounts.find((a) => a.code === code);
    if (
      targetAcc &&
      ((targetAcc.openingDebit ?? 0) !== 0 || (targetAcc.openingCredit ?? 0) !== 0)
    ) {
      throw new Error(
        `Akun ${code} memiliki saldo awal periode dan tidak dapat dihapus.`
      );
    }

    const nextAccounts = period.accounts.filter((acc) => acc.code !== code);
    if (activeCloudPeriod) {
      await updatePeriodFirebase(activeCloudPeriod.id, {
        accounts: nextAccounts,
      });
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id ? { ...p, accounts: nextAccounts } : p
        )
      );
    } else {
      setLocalPreset((prev) => ({ ...prev, accounts: nextAccounts }));
    }
  };

  const handleSaveOpeningBalances = async (updatedAccounts: Account[]) => {
    if (!userProfile || !canWriteEntries) return;
    if (activeCloudPeriod) {
      await updatePeriodFirebase(activeCloudPeriod.id, {
        accounts: updatedAccounts,
      });
      setCloudPeriods((prev) =>
        prev.map((p) =>
          p.id === activeCloudPeriod.id ? { ...p, accounts: updatedAccounts } : p
        )
      );
    } else {
      setLocalPreset((prev) => ({ ...prev, accounts: updatedAccounts }));
    }
  };

  const handleStartNextPeriod = async (nextLabel: string) => {
    if (!canCloseBook || !userProfile) return;
    const nextAccounts: Account[] = period.accounts.map((acc) => {
      const pcRow = computed.postClosingRows.find((r) => r.account.code === acc.code);
      return {
        ...acc,
        openingDebit: pcRow ? pcRow.debit : 0,
        openingCredit: pcRow ? pcRow.credit : 0,
      };
    });

    if (activeCloudPeriod) {
      const nextPeriod = await closePeriodFirebase(
        activeCloudPeriod,
        nextLabel,
        nextAccounts,
        userProfile.uid
      );
      setCloudPeriods((prev) => [
        nextPeriod,
        ...prev.map((p) =>
          p.id === activeCloudPeriod.id ? { ...p, status: 'ditutup' as const } : p
        ),
      ]);
      setActiveCloudPeriodId(nextPeriod.id);
    } else {
      setLocalPreset((prev) => ({
        ...prev,
        id: `custom-${Date.now()}`,
        periodLabel: nextLabel,
        accounts: nextAccounts,
        entries: [],
      }));
    }
    setActiveStage('siklus');
  };

  const handleFetchUsers = useCallback(async () => {
    if (!userProfile || userProfile.role !== 'admin') return [];
    return fetchUsersFirebase();
  }, [userProfile]);

  const handleCreateUser = useCallback(
    async (payload: {
      username: string;
      displayName: string;
      password: string;
      role: UserRole;
    }) => {
      if (!userProfile || userProfile.role !== 'admin') {
        throw new Error('Hanya Admin yang dapat menambahkan akun.');
      }
      return createUserByAdminFirebase(payload);
    },
    [userProfile]
  );

  const handleAdminUpdateUserRole = useCallback(
    async (targetUid: string, nextRole: UserRole) => {
      if (userProfile?.role !== 'admin') return;
      await updateUserRoleFirebase(targetUid, nextRole);
    },
    [userProfile]
  );

  const handleDeleteUser = useCallback(
    async (targetUid: string) => {
      if (userProfile?.role !== 'admin') return;
      await deleteUserFirebase(targetUid);
    },
    [userProfile]
  );

  if (!userProfile) {
    return (
      <LoginGate
        needsAdminSetup={needsAdminSetup}
        loadingStatus={loadingAuthStatus}
        onLogin={handleLogin}
        onSetupAdmin={handleSetupAdmin}
        onRegister={handleRegister}
      />
    );
  }

  const firstName = userProfile.displayName.split(' ')[0] || userProfile.displayName;

  return (
    <div className="min-h-screen bg-[#EAEAE4] text-[#111214] p-3 sm:p-5">
      <div className="max-w-[1440px] mx-auto flex gap-5 items-start">
        <SidebarNav
          activeStage={activeStage}
          onSelectStage={setActiveStage}
          period={scopedPeriod}
          computed={computed}
          userProfile={userProfile}
          effectiveRole={effectiveRole}
          cloudPeriods={cloudPeriods}
          activeCloudPeriodId={activeCloudPeriodId}
          onSelectCloudPeriod={setActiveCloudPeriodId}
          dateRange={dateRange}
          onOpenDateRange={() => setDateRangeOpen(true)}
          onOpenCOA={() => setCoaOpen(true)}
          onOpenRoleModal={() => setRoleModalOpen(true)}
          onLogout={handleLogout}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-3 pt-1 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden w-10 h-10 rounded-full bg-white border border-[#E2E2DC] flex items-center justify-center text-[#111214] shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111214] truncate">
                {getTimeGreeting()}, {firstName}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Cari jurnal atau akun..."
                  className="w-48 sm:w-60 pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E2E2DC] rounded-full focus:outline-none focus:ring-2 focus:ring-[#111214]"
                />
                {searchResults.length > 0 && (
                  <div className="absolute right-0 mt-1.5 w-72 bg-white border border-[#E2E2DC] rounded-2xl shadow-lg p-1.5 z-40">
                    {searchResults.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setActiveStage(item.stage);
                          setGlobalSearch('');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F4F4F0] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[#111214] truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDateRangeOpen(true)}
                title="Pengaturan Rentang Tanggal Data & Laporan"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#E2E2DC] hover:bg-[#EEFA6F] rounded-full text-[#111214] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5 text-[#111214]" />
                <span>{dateRangeLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setRoleModalOpen(true)}
                title="Level Akses & Manajemen Pengguna"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#E2E2DC] hover:bg-[#F4F4F0] rounded-full text-[#111214] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#111214]" />
                <span>{ROLE_SHORT_LABEL[effectiveRole]}</span>
              </button>

              {canWriteEntries ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeStage === 'kas-masuk') {
                      handleOpenNewCash('MASUK');
                    } else if (activeStage === 'kas-keluar') {
                      handleOpenNewCash('KELUAR');
                    } else {
                      handleOpenNewTransaction(
                        activeStage === 'penyesuaian' ? 'PENYESUAIAN' : 'UMUM'
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-[#EEFA6F]" />
                  <span>
                    {activeStage === 'kas-masuk'
                      ? 'Catat Kas Masuk'
                      : activeStage === 'kas-keluar'
                      ? 'Catat Kas Keluar'
                      : 'Catat Transaksi'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveStage('laporan-keuangan');
                    setTimeout(() => window.print(), 150);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#EEFA6F]" />
                  <span>Cetak Laporan</span>
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-w-0">
            {loadingPeriods ? (
              <div className="bg-white border border-[#E2E2DC] rounded-[24px] p-12 text-center text-sm text-slate-500">
                Memuat data siklus akuntansi...
              </div>
            ) : (
              <>
                {activeStage === 'siklus' && (
                  <CycleOverview
                    period={scopedPeriod}
                    companyProfile={companyProfile}
                    computed={computed}
                    effectiveRole={effectiveRole}
                    isCloudPeriod={isCloudPeriod}
                    savingCloud={savingCloud}
                    dateRangeLabel={dateRangeLabel}
                    onOpenDateRange={() => setDateRangeOpen(true)}
                    onOpenCompanyProfile={() => setActiveStage('profil-perusahaan')}
                    onSavePresetToCloud={handleSavePresetToCloud}
                    onSelectStage={setActiveStage}
                    onOpenNewTransaction={handleOpenNewTransaction}
                    onOpenRoleModal={() => setRoleModalOpen(true)}
                  />
                )}

                {activeStage === 'profil-perusahaan' && (
                  <CompanyProfileView
                    profile={companyProfile}
                    canEdit={effectiveRole === 'admin' || effectiveRole === 'akuntan'}
                    onSaveProfile={handleSaveCompanyProfile}
                  />
                )}

                {activeStage === 'kas-masuk' && (
                  <CashBookView
                    mode="MASUK"
                    accounts={scopedPeriod.accounts}
                    entries={scopedPeriod.entries}
                    ledger={computed.ledger}
                    companyName={scopedPeriod.companyName}
                    periodLabel={dateRangeLabel}
                    canEdit={canWriteEntries}
                    onAddCashTransaction={handleOpenNewCash}
                    onEditCashTransaction={handleEditCash}
                    onDeleteEntry={handleDeleteEntry}
                  />
                )}

                {activeStage === 'kas-keluar' && (
                  <CashBookView
                    mode="KELUAR"
                    accounts={scopedPeriod.accounts}
                    entries={scopedPeriod.entries}
                    ledger={computed.ledger}
                    companyName={scopedPeriod.companyName}
                    periodLabel={dateRangeLabel}
                    canEdit={canWriteEntries}
                    onAddCashTransaction={handleOpenNewCash}
                    onEditCashTransaction={handleEditCash}
                    onDeleteEntry={handleDeleteEntry}
                  />
                )}

                {activeStage === 'jurnal-umum' && (
                  <JournalView
                    type="UMUM"
                    accounts={scopedPeriod.accounts}
                    entries={scopedPeriod.entries}
                    companyName={scopedPeriod.companyName}
                    canEdit={canWriteEntries}
                    onAddNew={handleOpenNewTransaction}
                    onEditEntry={handleEditEntry}
                    onDeleteEntry={handleDeleteEntry}
                  />
                )}

                {activeStage === 'buku-besar' && (
                  <LedgerView ledger={computed.ledger} companyName={scopedPeriod.companyName} />
                )}

                {activeStage === 'neraca-saldo' && (
                  <TrialBalanceView
                    rows={computed.worksheetRows}
                    totals={computed.worksheetTotals}
                    companyName={scopedPeriod.companyName}
                    periodLabel={dateRangeLabel}
                  />
                )}

                {activeStage === 'penyesuaian' && (
                  <JournalView
                    type="PENYESUAIAN"
                    accounts={scopedPeriod.accounts}
                    entries={scopedPeriod.entries}
                    companyName={scopedPeriod.companyName}
                    canEdit={canWriteEntries}
                    onAddNew={handleOpenNewTransaction}
                    onEditEntry={handleEditEntry}
                    onDeleteEntry={handleDeleteEntry}
                  />
                )}

                {activeStage === 'neraca-lajur' && (
                  <WorksheetView
                    rows={computed.worksheetRows}
                    totals={computed.worksheetTotals}
                    companyName={scopedPeriod.companyName}
                    periodLabel={dateRangeLabel}
                  />
                )}

                {activeStage === 'laporan-keuangan' && (
                  <FinancialStatementsView
                    statements={computed.statements}
                    companyName={scopedPeriod.companyName}
                    businessType={scopedPeriod.businessType}
                    periodLabel={scopedPeriod.periodLabel}
                    startDate={dateRange.enabled ? scopedPeriod.startDate : undefined}
                    endDate={scopedPeriod.endDate}
                    rangeLabel={dateRangeLabel}
                    companyProfile={companyProfile}
                    onOpenDateRange={() => setDateRangeOpen(true)}
                  />
                )}

                {activeStage === 'penutup' && (
                  <ClosingView
                    closingEntries={computed.closingEntries}
                    postClosingRows={computed.postClosingRows}
                    postClosingTotals={computed.postClosingTotals}
                    companyName={scopedPeriod.companyName}
                    periodLabel={dateRangeLabel}
                    canCloseBook={canCloseBook}
                    onStartNextPeriod={handleStartNextPeriod}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <TransactionModal
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        accounts={period.accounts}
        existingEntries={period.entries}
        initialType={txModalType}
        editingEntry={editingEntry}
        template={txTemplate}
        defaultDate={period.endDate}
        onSave={handleSaveEntry}
      />

      <CashTransactionModal
        isOpen={cashModalOpen}
        onClose={() => setCashModalOpen(false)}
        accounts={period.accounts}
        existingEntries={period.entries}
        initialMode={cashModalMode}
        editingEntry={editingCashEntry}
        preset={cashPreset}
        defaultDate={period.endDate}
        onSave={handleSaveEntry}
      />

      <ChartOfAccountsModal
        isOpen={coaOpen}
        onClose={() => setCoaOpen(false)}
        accounts={period.accounts}
        entries={period.entries}
        canEdit={canWriteEntries}
        onAddAccount={handleAddAccount}
        onUpdateAccount={handleUpdateAccount}
        onDeleteAccount={handleDeleteAccount}
        onSaveOpeningBalances={handleSaveOpeningBalances}
      />

      <DateRangeSettingsModal
        isOpen={dateRangeOpen}
        onClose={() => setDateRangeOpen(false)}
        settings={dateRange}
        entries={period.entries}
        periodStartDate={period.startDate}
        periodEndDate={period.endDate}
        canSyncPeriodDates={canWriteEntries}
        isCloudPeriod={isCloudPeriod}
        onApply={handleApplyDateRange}
      />

      <RoleAccessModal
        isOpen={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        currentUser={userProfile}
        effectiveRole={effectiveRole}
        previewRole={previewRole}
        onSetPreviewRole={setPreviewRole}
        onFetchUsers={handleFetchUsers}
        onCreateUser={handleCreateUser}
        onUpdateUserRole={handleAdminUpdateUserRole}
        onDeleteUser={handleDeleteUser}
      />
    </div>
  );
}
