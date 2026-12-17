import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Account,
  GeneralLedgerAccount,
  JournalEntry,
} from '../types/accounting';
import {
  downloadCSV,
  formatDateID,
  formatIDR,
  summarizeCashEntry,
} from '../utils/accountingEngine';

export interface CashQuickPreset {
  label: string;
  counterpartCode: string;
  description: string;
  defaultAmount: number;
}

const CASH_IN_PRESETS: CashQuickPreset[] = [
  {
    label: 'Pendapatan Jasa Tunai',
    counterpartCode: '401',
    description: 'Penerimaan pendapatan jasa secara tunai',
    defaultAmount: 5000000,
  },
  {
    label: 'Pelunasan Piutang',
    counterpartCode: '103',
    description: 'Penerimaan pelunasan piutang usaha pelanggan',
    defaultAmount: 3000000,
  },
  {
    label: 'Penjualan Tunai',
    counterpartCode: '402',
    description: 'Penerimaan penjualan barang dagang tunai',
    defaultAmount: 4500000,
  },
  {
    label: 'Setoran Modal',
    counterpartCode: '301',
    description: 'Setoran tambahan modal pemilik ke kas/bank',
    defaultAmount: 10000000,
  },
];

const CASH_OUT_PRESETS: CashQuickPreset[] = [
  {
    label: 'Bayar Gaji Karyawan',
    counterpartCode: '501',
    description: 'Pembayaran gaji karyawan periode berjalan',
    defaultAmount: 4500000,
  },
  {
    label: 'Bayar Sewa Tempat',
    counterpartCode: '502',
    description: 'Pembayaran sewa tempat operasional',
    defaultAmount: 3000000,
  },
  {
    label: 'Bayar Utang Usaha',
    counterpartCode: '201',
    description: 'Pembayaran pelunasan utang kepada pemasok',
    defaultAmount: 2500000,
  },
  {
    label: 'Beli Perlengkapan',
    counterpartCode: '104',
    description: 'Pembelian perlengkapan kantor secara tunai',
    defaultAmount: 850000,
  },
  {
    label: 'Listrik, Air & Internet',
    counterpartCode: '504',
    description: 'Pembayaran tagihan listrik, air, dan internet',
    defaultAmount: 750000,
  },
];

interface CashBookViewProps {
  mode: 'MASUK' | 'KELUAR';
  accounts: Account[];
  entries: JournalEntry[];
  ledger: GeneralLedgerAccount[];
  companyName: string;
  periodLabel: string;
  canEdit: boolean;
  onAddCashTransaction: (mode: 'MASUK' | 'KELUAR', preset?: CashQuickPreset) => void;
  onEditCashTransaction: (entry: JournalEntry, mode: 'MASUK' | 'KELUAR') => void;
  onDeleteEntry: (id: string) => void;
}

export const CashBookView: React.FC<CashBookViewProps> = ({
  mode,
  accounts,
  entries,
  ledger,
  companyName,
  periodLabel,
  canEdit,
  onAddCashTransaction,
  onEditCashTransaction,
  onDeleteEntry,
}) => {
  const [search, setSearch] = useState('');
  const [cashAccountFilter, setCashAccountFilter] = useState<string>('SEMUA');

  const isReceipt = mode === 'MASUK';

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

  const cashBalances = useMemo(() => {
    const byCode: Record<string, number> = {};
    let total = 0;
    for (const item of ledger) {
      if (item.account.isCash) {
        byCode[item.account.code] = item.endingSigned;
        total += item.endingSigned;
      }
    }
    return { byCode, total };
  }, [ledger]);

  const cashRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .map((entry) => {
        const summary = summarizeCashEntry(entry, accountMap);
        if (!summary || summary.direction !== mode) return null;
        return { entry, summary };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter(({ summary }) => {
        if (cashAccountFilter === 'SEMUA') return true;
        return summary.cashAccountCodes.includes(cashAccountFilter);
      })
      .filter(({ entry, summary }) => {
        if (!q) return true;
        if (
          entry.ref.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          entry.date.includes(q)
        ) {
          return true;
        }
        return (
          summary.cashAccountCodes.some((c) => {
            const name = accountMap[c]?.name.toLowerCase() ?? '';
            return c.toLowerCase().includes(q) || name.includes(q);
          }) ||
          summary.counterpartLines.some((cl) => {
            const name = accountMap[cl.accountCode]?.name.toLowerCase() ?? '';
            return cl.accountCode.toLowerCase().includes(q) || name.includes(q);
          })
        );
      })
      .sort((a, b) => {
        if (a.entry.date !== b.entry.date) {
          return b.entry.date.localeCompare(a.entry.date);
        }
        return b.entry.ref.localeCompare(a.entry.ref);
      });
  }, [entries, accountMap, mode, cashAccountFilter, search]);

  const totalModeAmount = useMemo(
    () => cashRows.reduce((sum, item) => sum + item.summary.amount, 0),
    [cashRows]
  );

  const presets = (isReceipt ? CASH_IN_PRESETS : CASH_OUT_PRESETS).filter((p) =>
    Boolean(accountMap[p.counterpartCode])
  );

  const handleExportCSV = () => {
    const rows = cashRows.map(({ entry, summary }) => {
      const cashNames = summary.cashAccountCodes
        .map((c) => `${c} ${accountMap[c]?.name ?? ''}`.trim())
        .join(' & ');
      const counterpartNames = summary.counterpartLines
        .map((cl) => `${cl.accountCode} ${accountMap[cl.accountCode]?.name ?? ''}`.trim())
        .join(' & ');

      return [
        entry.date,
        entry.ref,
        cashNames,
        counterpartNames || '-',
        entry.description,
        summary.amount,
      ];
    });

    downloadCSV(
      `${isReceipt ? 'penerimaan-kas-masuk' : 'pembayaran-kas-keluar'}-${companyName
        .toLowerCase()
        .replace(/\s+/g, '-')}.csv`,
      [
        'Tanggal',
        'No. Bukti',
        isReceipt ? 'Masuk ke Akun' : 'Keluar dari Akun',
        isReceipt ? 'Sumber Penerimaan' : 'Keperluan Pembayaran',
        'Keterangan',
        isReceipt ? 'Nominal Masuk (Rp)' : 'Nominal Keluar (Rp)',
      ],
      rows
    );
  };

  return (
    <div className="space-y-4">
      {/* Top 4-Card Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{isReceipt ? 'Total Penerimaan Kas' : 'Total Pembayaran Kas'}</span>
            {isReceipt ? (
              <ArrowDownLeft className="w-4 h-4 text-emerald-700" />
            ) : (
              <ArrowUpRight className="w-4 h-4 text-rose-700" />
            )}
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold font-mono tabular-nums text-[#111214]">
              {formatIDR(totalModeAmount)}
            </span>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">
              {cashRows.length} bukti
            </span>
          </div>
        </div>

        {cashAccounts.slice(0, 2).map((acc) => {
          const openingCash = (acc.openingDebit ?? 0) - (acc.openingCredit ?? 0);
          return (
            <div
              key={acc.code}
              className="bg-white border border-[#E2E2DC] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]"
              title={
                openingCash !== 0
                  ? `Termasuk saldo awal ${formatIDR(openingCash)}`
                  : undefined
              }
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">
                  Saldo {acc.code} · {acc.name}
                </span>
                <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold font-mono tabular-nums text-[#111214]">
                  {formatIDR(cashBalances.byCode[acc.code] ?? 0)}
                </span>
                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                  {openingCash !== 0 ? `awal ${formatIDR(openingCash)}` : 'posisi akhir'}
                </span>
              </div>
            </div>
          );
        })}

        <div className="bg-[#EEFA6F] border border-[#DCE85C] rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
          <span className="text-xs font-semibold text-[#111214]">
            Total Kas &amp; Bank Saat Ini
          </span>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold font-mono tabular-nums text-[#111214]">
              {formatIDR(cashBalances.total)}
            </span>
            <span className="text-[11px] font-semibold text-[#111214]/75 whitespace-nowrap">
              {cashAccounts.length} akun
            </span>
          </div>
        </div>
      </section>

      {/* Main Header & Quick Templates */}
      <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#111214]">
                {isReceipt ? 'Penerimaan Kas & Bank' : 'Pembayaran Kas & Bank'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{periodLabel}</span>
              {!canEdit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Mode Hanya Baca</span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-[#111214]">
              {isReceipt
                ? 'Penerimaan (Kas Masuk)'
                : 'Pembayaran (Kas Keluar)'}
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              {isReceipt
                ? 'Catat setiap uang masuk ke Kas atau Bank. Transaksi otomatis membukukan Jurnal Umum (Debit Kas/Bank) serta memperbarui Buku Besar dan Laporan Arus Kas.'
                : 'Catat setiap pengeluaran dana dari Kas atau Bank. Transaksi otomatis membukukan Jurnal Umum (Kredit Kas/Bank) serta memperbarui Buku Besar dan Laporan Arus Kas.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={cashRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#111214] bg-white border border-[#E2E2DC] hover:bg-[#F4F4F0] disabled:opacity-40 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => onAddCashTransaction(mode)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#EEFA6F]" />
                {isReceipt ? 'Catat Kas Masuk' : 'Catat Kas Keluar'}
              </button>
            )}
          </div>
        </div>

        {/* Quick Presets */}
        {canEdit && presets.length > 0 && (
          <div className="pt-3 border-t border-[#EFEFEA] flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">
              Catat Cepat:
            </span>
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onAddCashTransaction(mode, preset)}
                className="px-3 py-1.5 text-xs font-medium text-[#111214] bg-[#F4F4F0] hover:bg-[#EEFA6F] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Search & Account Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. bukti, uraian, atau akun..."
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E2E2DC] rounded-full focus:outline-none focus:ring-2 focus:ring-[#111214]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2E2DC] rounded-full">
            <button
              type="button"
              onClick={() => setCashAccountFilter('SEMUA')}
              className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                cashAccountFilter === 'SEMUA'
                  ? 'bg-[#111214] text-white'
                  : 'text-slate-600 hover:text-[#111214]'
              }`}
            >
              Semua Kas/Bank
            </button>
            {cashAccounts.map((acc) => (
              <button
                key={acc.code}
                type="button"
                onClick={() => setCashAccountFilter(acc.code)}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  cashAccountFilter === acc.code
                    ? 'bg-[#111214] text-white'
                    : 'text-slate-600 hover:text-[#111214]'
                }`}
              >
                {acc.name}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-600 whitespace-nowrap">
          Menampilkan{' '}
          <strong className="font-mono tabular-nums text-[#111214]">
            {cashRows.length}
          </strong>{' '}
          transaksi · Total{' '}
          <strong className="font-mono tabular-nums text-[#111214]">
            {formatIDR(totalModeAmount)}
          </strong>
        </div>
      </div>

      {/* Table Container */}
      <section className="bg-white border border-[#E2E2DC] rounded-[24px] overflow-hidden">
        {cashRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-bold text-[#111214]">
              {search || cashAccountFilter !== 'SEMUA'
                ? 'Tidak ada transaksi kas yang sesuai dengan filter.'
                : isReceipt
                ? 'Belum ada penerimaan kas tercatat pada periode ini.'
                : 'Belum ada pembayaran kas tercatat pada periode ini.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isReceipt
                ? 'Gunakan tombol "Catat Kas Masuk" atau templat cepat di atas untuk mencatat setoran modal, penjualan tunai, atau pelunasan piutang.'
                : 'Gunakan tombol "Catat Kas Keluar" atau templat cepat di atas untuk mencatat pembayaran beban, pembelian tunai, atau pelunasan utang.'}
            </p>
            {canEdit && !search && cashAccountFilter === 'SEMUA' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onAddCashTransaction(mode)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 rounded-full cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#EEFA6F]" />
                  {isReceipt ? 'Catat Penerimaan Pertama' : 'Catat Pembayaran Pertama'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E2DC] bg-[#F7F7F4] text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                  <th className="py-3 px-4 whitespace-nowrap">No. Bukti</th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    {isReceipt ? 'Masuk ke Akun' : 'Keluar dari Akun'}
                  </th>
                  <th className="py-3 px-4">
                    {isReceipt ? 'Sumber Penerimaan & Keterangan' : 'Keperluan & Keterangan'}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {isReceipt ? 'Kas Masuk' : 'Kas Keluar'}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA] text-sm">
                {cashRows.map(({ entry, summary }) => {
                  const cashLabel = summary.cashAccountCodes
                    .map((c) => accountMap[c]?.name ?? c)
                    .join(', ');
                  const cashCodeLabel = summary.cashAccountCodes.join(', ');
                  const counterpartLabel = summary.counterpartLines
                    .map((cl) => `${cl.accountCode} ${accountMap[cl.accountCode]?.name ?? ''}`.trim())
                    .join(' · ');

                  return (
                    <tr key={entry.id} className="hover:bg-[#F9F9F6] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap align-top">
                        {formatDateID(entry.date)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-[#111214] whitespace-nowrap align-top">
                        {entry.ref}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <div className="text-xs font-semibold text-[#111214]">
                          {cashLabel}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Akun {cashCodeLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="text-xs font-semibold text-[#111214]">
                          {entry.description}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {counterpartLabel || 'Transaksi Jurnal Umum'}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 font-mono tabular-nums text-right font-bold whitespace-nowrap align-top ${
                          isReceipt ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isReceipt ? '+' : '-'} {formatIDR(summary.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditCashTransaction(entry, mode)}
                              aria-label={`Ubah ${entry.ref}`}
                              className="p-1.5 text-slate-500 hover:text-[#111214] hover:bg-[#EFEFEA] rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(entry.id)}
                              aria-label={`Hapus ${entry.ref}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#E2E2DC] bg-[#F7F7F4] font-bold text-sm">
                  <td colSpan={4} className="py-3 px-4 text-[#111214]">
                    Total {isReceipt ? 'Penerimaan (Kas Masuk)' : 'Pembayaran (Kas Keluar)'}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      isReceipt ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatIDR(totalModeAmount)}
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
