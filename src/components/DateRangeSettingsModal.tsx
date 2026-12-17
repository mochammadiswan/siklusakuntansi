import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, CheckCircle2, Filter, RotateCcw, X } from 'lucide-react';
import { DateRangeSettings, JournalEntry } from '../types/accounting';
import { formatDateID } from '../utils/accountingEngine';

interface DateRangeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DateRangeSettings;
  entries: JournalEntry[];
  periodStartDate: string;
  periodEndDate: string;
  canSyncPeriodDates: boolean;
  isCloudPeriod: boolean;
  onApply: (
    nextSettings: DateRangeSettings,
    syncPeriodToCloud: boolean
  ) => Promise<void> | void;
}

const RANGE_PRESETS: {
  id: string;
  label: string;
  sub: string;
  startDate: string;
  endDate: string;
}[] = [
  {
    id: 'since-2025',
    label: 'Mulai 1 Jan 2025',
    sub: '1 Jan 2025 – 31 Des 2026',
    startDate: '2025-01-01',
    endDate: '2026-12-31',
  },
  {
    id: 'fy-2025',
    label: 'Tahun 2025',
    sub: '1 Jan 2025 – 31 Des 2025',
    startDate: '2025-01-01',
    endDate: '2025-12-31',
  },
  {
    id: 'fy-2026',
    label: 'Tahun 2026',
    sub: '1 Jan 2026 – 31 Des 2026',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
  },
  {
    id: 'dec-2026',
    label: 'Desember 2026',
    sub: '1 Des 2026 – 31 Des 2026',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
  },
];

export const DateRangeSettingsModal: React.FC<DateRangeSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  entries,
  periodStartDate,
  periodEndDate,
  canSyncPeriodDates,
  isCloudPeriod,
  onApply,
}) => {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [startDate, setStartDate] = useState(settings.startDate);
  const [endDate, setEndDate] = useState(settings.endDate);
  const [syncPeriodDates, setSyncPeriodDates] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setEnabled(settings.enabled);
    setStartDate(settings.startDate || '2025-01-01');
    setEndDate(settings.endDate || '2026-12-31');
    setSyncPeriodDates(false);
    setError('');
  }, [isOpen, settings]);

  const matchedCount = useMemo(() => {
    if (!enabled) return entries.length;
    return entries.filter((e) => {
      if (startDate && e.date < startDate) return false;
      if (endDate && e.date > endDate) return false;
      return true;
    }).length;
  }, [entries, enabled, startDate, endDate]);

  if (!isOpen) return null;

  const handlePresetClick = (s: string, e: string) => {
    setEnabled(true);
    setStartDate(s);
    setEndDate(e);
    setError('');
  };

  const handleResetDefault = () => {
    setEnabled(true);
    setStartDate('2025-01-01');
    setEndDate('2026-12-31');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (enabled && startDate && endDate && startDate > endDate) {
      setError('Tanggal mulai harus lebih awal atau sama dengan tanggal akhir.');
      return;
    }

    setSaving(true);
    try {
      await onApply(
        {
          enabled,
          startDate: startDate || '2025-01-01',
          endDate: endDate || '2026-12-31',
        },
        enabled && canSyncPeriodDates && syncPeriodDates
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan rentang tanggal.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="date-range-modal-title"
    >
      <div className="bg-white border border-[#E2E2DC] rounded-[24px] w-full max-w-xl shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EFEFEA]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#111214] text-[#EEFA6F] flex items-center justify-center shrink-0">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <h3 id="date-range-modal-title" className="text-base font-bold text-[#111214]">
                Pengaturan Rentang Tanggal Data &amp; Laporan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur periode tanggal untuk Kas, Jurnal, Buku Besar, Neraca, dan Laporan Keuangan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-500 hover:text-[#111214] rounded-lg hover:bg-[#F4F4F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 p-1 bg-[#F4F4F0] rounded-full">
            <button
              type="button"
              onClick={() => setEnabled(true)}
              className={`py-2 px-3 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                enabled ? 'bg-[#111214] text-white' : 'text-slate-600 hover:text-[#111214]'
              }`}
            >
              Filter Rentang Tanggal
            </button>
            <button
              type="button"
              onClick={() => setEnabled(false)}
              className={`py-2 px-3 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                !enabled ? 'bg-[#111214] text-white' : 'text-slate-600 hover:text-[#111214]'
              }`}
            >
              Tampilkan Semua Data Periode
            </button>
          </div>

          {enabled ? (
            <>
              {/* Quick Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Pilihan Rentang Cepat
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDefault}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#111214] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset ke 1 Jan 2025
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RANGE_PRESETS.map((preset) => {
                    const isSelected =
                      startDate === preset.startDate && endDate === preset.endDate;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetClick(preset.startDate, preset.endDate)}
                        className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#EEFA6F] border-[#C9D844] text-[#111214]'
                            : 'bg-[#F7F7F4] border-[#E7E7E1] hover:bg-[#EFEFEA] text-[#111214]'
                        }`}
                      >
                        <div className="text-xs font-bold">{preset.label}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                          {preset.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-4 text-xs text-slate-600 leading-relaxed">
              Mode <strong className="text-[#111214]">Semua Data Periode</strong> menampilkan
              seluruh transaksi yang tercatat tanpa batasan tanggal (rentang periode aktif saat ini:{' '}
              <span className="font-mono text-[#111214]">
                {formatDateID(periodStartDate)} – {formatDateID(periodEndDate)}
              </span>
              ).
            </div>
          )}

          {/* Impact Summary */}
          <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-700">
              <Filter className="w-4 h-4 text-[#111214] shrink-0" />
              <span>
                Menampilkan{' '}
                <strong className="font-mono text-[#111214]">{matchedCount}</strong> dari{' '}
                <strong className="font-mono text-[#111214]">{entries.length}</strong> transaksi
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {enabled
                ? `${formatDateID(startDate)} – ${formatDateID(endDate)}`
                : 'Semua Tanggal'}
            </span>
          </div>

          {/* Optional Cloud Period Date Sync */}
          {enabled && canSyncPeriodDates && (
            <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-[#E2E2DC] bg-white cursor-pointer hover:bg-[#F9F9F6]">
              <input
                type="checkbox"
                checked={syncPeriodDates}
                onChange={(e) => setSyncPeriodDates(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#111214] focus:ring-[#111214]"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="block text-[#111214]">
                  {isCloudPeriod
                    ? 'Simpan juga sebagai Tanggal Awal & Akhir Periode di Firebase'
                    : 'Perbarui juga Tanggal Awal & Akhir Periode aktif'}
                </strong>
                Menyelaraskan metadata tanggal periode ({formatDateID(startDate)} –{' '}
                {formatDateID(endDate)}) pada dokumen periode akuntansi.
              </span>
            </label>
          )}

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] border border-[#E2E2DC] rounded-full cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-40 rounded-full cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Terapkan Pengaturan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
