import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { AccountCategory, GeneralLedgerAccount } from '../types/accounting';
import { downloadCSV, formatDateID, formatIDR } from '../utils/accountingEngine';

interface LedgerViewProps {
  ledger: GeneralLedgerAccount[];
  companyName: string;
}

const CATEGORIES: { value: 'ALL' | AccountCategory; label: string }[] = [
  { value: 'ALL', label: 'Semua Akun' },
  { value: 'ASET', label: 'Aset' },
  { value: 'LIABILITAS', label: 'Liabilitas' },
  { value: 'EKUITAS', label: 'Ekuitas' },
  { value: 'PENDAPATAN', label: 'Pendapatan' },
  { value: 'BEBAN', label: 'Beban' },
];

export const LedgerView: React.FC<LedgerViewProps> = ({ ledger, companyName }) => {
  const [category, setCategory] = useState<'ALL' | AccountCategory>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'running' | 't-account'>('running');
  const [showEmpty, setShowEmpty] = useState(false);

  const visibleAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((item) => {
      if (!showEmpty && item.rows.length === 0 && item.openingBalance === 0) {
        return false;
      }
      if (category !== 'ALL' && item.account.category !== category) {
        return false;
      }
      if (q) {
        return (
          item.account.code.toLowerCase().includes(q) ||
          item.account.name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ledger, category, search, showEmpty]);

  const handleExportCSV = () => {
    const rows: (string | number)[][] = [];
    for (const item of visibleAccounts) {
      if (item.openingBalance !== 0) {
        const openD = item.account.openingDebit ?? 0;
        const openC = item.account.openingCredit ?? 0;
        const openNet = openD - openC;
        rows.push([
          item.account.code,
          item.account.name,
          '',
          'Saldo Awal',
          openD,
          openC,
          openNet > 0 ? openNet : 0,
          openNet < 0 ? Math.abs(openNet) : 0,
        ]);
      }
      for (const r of item.rows) {
        rows.push([
          item.account.code,
          item.account.name,
          r.date,
          `${r.ref} — ${r.description}`,
          r.debit,
          r.credit,
          item.account.normalBalance === 'DEBIT' ? (r.balance >= 0 ? r.balance : 0) : r.balance < 0 ? Math.abs(r.balance) : 0,
          item.account.normalBalance === 'KREDIT' ? (r.balance >= 0 ? r.balance : 0) : r.balance < 0 ? Math.abs(r.balance) : 0,
        ]);
      }
    }
    downloadCSV(
      `buku-besar-${companyName.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Kode Akun', 'Nama Akun', 'Tanggal', 'Keterangan', 'Mutasi Debit', 'Mutasi Kredit', 'Saldo Debit', 'Saldo Kredit'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-700">Tahap 02</span>
              <span aria-hidden="true">·</span>
              <span>Posting &amp; Penggolongan Akun</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Buku Besar (General Ledger)
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Seluruh mutasi dari Jurnal Umum dan Jurnal Penyesuaian dikelompokkan per kode akun
              untuk menghitung saldo akhir masing-masing rekening.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('running')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'running'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bentuk 4 Kolom
              </button>
              <button
                type="button"
                onClick={() => setViewMode('t-account')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 't-account'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bentuk Akun T
              </button>
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={visibleAccounts.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>

        {/* Category Tabs + Search */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategory(cat.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={showEmpty}
                onChange={(e) => setShowEmpty(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Tampilkan akun bersaldo nol
            </label>
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari akun..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Ledger Accounts */}
      {visibleAccounts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            Belum ada mutasi akun yang ditampilkan.
          </p>
          <p className="text-xs text-slate-500">
            Catat transaksi pada Jurnal Umum atau centang &ldquo;Tampilkan akun bersaldo nol&rdquo; untuk melihat seluruh daftar akun.
          </p>
        </div>
      ) : viewMode === 'running' ? (
        <div className="space-y-4">
          {visibleAccounts.map((item) => {
            const { account } = item;
            return (
              <div
                key={account.code}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className="font-mono font-bold text-teal-800">{account.code}</span>
                    <span className="font-bold text-slate-900">{account.name}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs text-slate-500">{account.subCategory}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs text-slate-500">
                      Saldo Normal: {account.normalBalance}
                    </span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700">
                    Saldo Akhir:{' '}
                    <strong className="text-slate-900">
                      {item.endingDebit > 0
                        ? `${formatIDR(item.endingDebit)} (D)`
                        : item.endingCredit > 0
                        ? `${formatIDR(item.endingCredit)} (K)`
                        : 'Rp 0'}
                    </strong>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-4 whitespace-nowrap">Tanggal</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Ref</th>
                        <th className="py-2.5 px-4">Keterangan</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Debit</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Kredit</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Saldo Berjalan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {item.openingBalance !== 0 && (
                        <tr className="bg-slate-50/50 text-slate-600">
                          <td className="py-2 px-4 font-mono text-xs">—</td>
                          <td className="py-2 px-4 font-mono text-xs">AWAL</td>
                          <td className="py-2 px-4 text-xs font-medium">Saldo Awal Periode</td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">
                            {account.openingDebit ? formatIDR(account.openingDebit) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">
                            {account.openingCredit ? formatIDR(account.openingCredit) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-800">
                            {formatIDR(item.openingBalance)}
                          </td>
                        </tr>
                      )}
                      {item.rows.map((r, idx) => (
                        <tr key={`${r.entryId}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {formatDateID(r.date)}
                          </td>
                          <td className="py-2 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {r.ref}
                          </td>
                          <td className="py-2 px-4 text-slate-800">
                            {r.description}
                            {r.type === 'PENYESUAIAN' && (
                              <span className="ml-2 text-xs text-amber-700 font-medium">
                                · Penyesuaian
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {r.debit > 0 ? formatIDR(r.debit) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {r.credit > 0 ? formatIDR(r.credit) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {formatIDR(r.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleAccounts.map((item) => {
            const debitRows = item.rows.filter((r) => r.debit > 0);
            const creditRows = item.rows.filter((r) => r.credit > 0);
            return (
              <div
                key={item.account.code}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-teal-700 mr-2">
                      {item.account.code}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{item.account.name}</span>
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    {item.account.normalBalance}
                  </span>
                </div>

                <div className="grid grid-cols-2 divide-x divide-slate-300 text-xs">
                  <div className="pr-3 space-y-1.5">
                    <div className="font-semibold text-slate-500 pb-1 border-b border-slate-100">
                      Debit
                    </div>
                    {(item.account.openingDebit ?? 0) > 0 && (
                      <div className="flex justify-between gap-2 text-slate-600">
                        <span>Saldo Awal</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(item.account.openingDebit ?? 0)}
                        </span>
                      </div>
                    )}
                    {debitRows.map((r, i) => (
                      <div key={i} className="flex justify-between gap-2">
                        <span className="font-mono text-slate-500">{r.ref}</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatIDR(r.debit)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pl-3 space-y-1.5">
                    <div className="font-semibold text-slate-500 pb-1 border-b border-slate-100">
                      Kredit
                    </div>
                    {(item.account.openingCredit ?? 0) > 0 && (
                      <div className="flex justify-between gap-2 text-slate-600">
                        <span>Saldo Awal</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(item.account.openingCredit ?? 0)}
                        </span>
                      </div>
                    )}
                    {creditRows.map((r, i) => (
                      <div key={i} className="flex justify-between gap-2">
                        <span className="font-mono text-slate-500">{r.ref}</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatIDR(r.credit)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600">Saldo Akhir</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {item.endingDebit > 0
                      ? `${formatIDR(item.endingDebit)} (Debit)`
                      : item.endingCredit > 0
                      ? `${formatIDR(item.endingCredit)} (Kredit)`
                      : 'Rp 0'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
