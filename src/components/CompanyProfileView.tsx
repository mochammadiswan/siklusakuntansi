import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Globe,
  Landmark,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Save,
  UserCheck,
  X,
} from 'lucide-react';
import { CompanyProfile } from '../types/accounting';
import { formatDateID } from '../utils/accountingEngine';

interface CompanyProfileViewProps {
  profile: CompanyProfile;
  canEdit: boolean;
  onSaveProfile: (nextProfile: CompanyProfile) => Promise<void>;
}

const LEGAL_ENTITIES = [
  'PT',
  'CV',
  'UD',
  'Perorangan',
  'Firma',
  'Koperasi',
  'Yayasan',
  'Lainnya',
];

const ACCOUNTING_STANDARDS = [
  'SAK EMKM',
  'SAK EP',
  'SAK Umum',
  'SAK Syariah',
];

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatFullCompanyTitle(profile: CompanyProfile): string {
  const name = profile.companyName.trim();
  const entity = profile.legalEntity.trim();
  if (!name) return 'Nama Perusahaan';
  if (
    entity &&
    entity !== 'Perorangan' &&
    entity !== 'Lainnya' &&
    !name.toUpperCase().startsWith(`${entity.toUpperCase()} `) &&
    !name.toUpperCase().startsWith(`${entity.toUpperCase()}.`)
  ) {
    return `${entity} ${name}`;
  }
  return name;
}

export const CompanyProfileView: React.FC<CompanyProfileViewProps> = ({
  profile,
  canEdit,
  onSaveProfile,
}) => {
  const [isEditing, setIsEditing] = useState<boolean>(
    () => canEdit && !profile.isSavedToCloud
  );
  const [draft, setDraft] = useState<CompanyProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(profile);
    if (!canEdit) {
      setIsEditing(false);
    }
  }, [profile, canEdit]);

  const activeData = isEditing ? draft : profile;

  const updateField = <K extends keyof CompanyProfile>(
    key: K,
    value: CompanyProfile[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setError('');
  };

  const handleStartEdit = () => {
    if (!canEdit) return;
    setDraft(profile);
    setError('');
    setSavedNotice(false);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setDraft(profile);
    setError('');
    setIsEditing(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');

    if (!draft.companyName.trim()) {
      setError('Nama perusahaan wajib diisi.');
      return;
    }
    if (!draft.businessType.trim()) {
      setError('Bidang / jenis usaha wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        ...draft,
        companyName: draft.companyName.trim(),
        businessType: draft.businessType.trim(),
      });
      setIsEditing(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 5000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan profil perusahaan ke Firebase.'
      );
    } finally {
      setSaving(false);
    }
  };

  const addressLine = [
    activeData.address,
    activeData.city,
    activeData.province,
    activeData.postalCode,
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  const contactLine = [
    activeData.phone ? `Telp: ${activeData.phone}` : '',
    activeData.email ? `Email: ${activeData.email}` : '',
    activeData.website ? activeData.website : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const inputClass =
    'w-full px-3.5 py-2.5 text-xs bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white transition-colors';

  const renderFieldValue = (val: string, placeholder = 'Belum diisi') =>
    val.trim() ? (
      <span className="text-xs font-semibold text-[#111214] break-words">{val}</span>
    ) : (
      <span className="text-xs text-slate-400 italic">{placeholder}</span>
    );

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#111214] text-[#EEFA6F] flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#111214]">Identitas Entitas</span>
                <span aria-hidden="true">·</span>
                {profile.isSavedToCloud ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Tersimpan di Firebase
                  </span>
                ) : (
                  <span className="font-medium text-amber-700">
                    Belum disimpan ke Firebase
                  </span>
                )}
                {!canEdit && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-600">Mode Hanya Baca</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-[#111214] mt-0.5 truncate">
                {formatFullCompanyTitle(activeData)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola profil lengkap perusahaan untuk kop resmi laporan keuangan, tanda tangan
                otorisasi, identitas pajak, dan rekening pembukuan.
              </p>
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isEditing ? (
                <>
                  {profile.isSavedToCloud && (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] bg-white border border-[#E2E2DC] rounded-full cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Batal
                    </button>
                  )}
                  <button
                    type="submit"
                    form="company-profile-form"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#111214] bg-[#EEFA6F] hover:bg-[#e5f354] border border-[#D4E34D] disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Profil Perusahaan'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 rounded-full transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#EEFA6F]" />
                  Edit Profil Perusahaan
                </button>
              )}
            </div>
          )}
        </div>

        {savedNotice && (
          <div className="mt-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Profil perusahaan berhasil disimpan ke Firebase dan langsung diterapkan ke seluruh laporan keuangan.
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
      </section>

      {/* Main Grid: Form / Details (Left 8 cols) + Letterhead Preview (Right 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <form
          id="company-profile-form"
          onSubmit={handleSubmit}
          className="xl:col-span-8 space-y-4"
        >
          {/* Section 1: Identitas & Legalitas */}
          <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#EFEFEA]">
              <FileCheck2 className="w-4 h-4 text-[#111214]" />
              <h3 className="text-sm font-bold text-[#111214]">
                1. Identitas &amp; Legalitas Perusahaan
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Nama Perusahaan / Entitas *
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    placeholder="Contoh: PT Kreasi Nusantara Mandiri"
                    maxLength={120}
                    required
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.companyName)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Bentuk Badan Usaha
                </label>
                {isEditing ? (
                  <select
                    value={draft.legalEntity}
                    onChange={(e) => updateField('legalEntity', e.target.value)}
                    className={inputClass}
                  >
                    {LEGAL_ENTITIES.map((ent) => (
                      <option key={ent} value={ent}>
                        {ent}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="py-1">{renderFieldValue(profile.legalEntity)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Bidang / Jenis Usaha *
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.businessType}
                    onChange={(e) => updateField('businessType', e.target.value)}
                    placeholder="Contoh: Jasa Konsultasi & Teknologi / Perdagangan Umum"
                    maxLength={120}
                    required
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.businessType)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  NPWP Perusahaan
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.npwp}
                    onChange={(e) => updateField('npwp', e.target.value)}
                    placeholder="Contoh: 01.234.567.8-901.000"
                    maxLength={32}
                    className={`${inputClass} font-mono`}
                  />
                ) : (
                  <div className="py-1 font-mono">{renderFieldValue(profile.npwp)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  NIB / Nomor Izin Usaha (SIUP)
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.nib}
                    onChange={(e) => updateField('nib', e.target.value)}
                    placeholder="Contoh: 1234000567890"
                    maxLength={40}
                    className={`${inputClass} font-mono`}
                  />
                ) : (
                  <div className="py-1 font-mono">{renderFieldValue(profile.nib)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Tanggal Pendirian
                </label>
                {isEditing ? (
                  <input
                    type="date"
                    value={draft.establishedDate}
                    onChange={(e) => updateField('establishedDate', e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                ) : (
                  <div className="py-1 font-mono">
                    {renderFieldValue(
                      profile.establishedDate ? formatDateID(profile.establishedDate) : ''
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 2: Alamat & Kontak */}
          <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#EFEFEA]">
              <MapPin className="w-4 h-4 text-[#111214]" />
              <h3 className="text-sm font-bold text-[#111214]">
                2. Alamat Kantor &amp; Kontak Resmi
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Alamat Lengkap Kantor
                </label>
                {isEditing ? (
                  <textarea
                    rows={2}
                    value={draft.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Jalan, Nomor Gedung, RT/RW, Kelurahan, Kecamatan"
                    maxLength={300}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.address)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Kota / Kabupaten
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="Contoh: Jakarta Selatan"
                    maxLength={80}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.city)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Provinsi
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.province}
                    onChange={(e) => updateField('province', e.target.value)}
                    placeholder="Contoh: DKI Jakarta"
                    maxLength={80}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.province)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Kode Pos
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.postalCode}
                    onChange={(e) => updateField('postalCode', e.target.value)}
                    placeholder="Contoh: 12190"
                    maxLength={16}
                    className={`${inputClass} font-mono`}
                  />
                ) : (
                  <div className="py-1 font-mono">{renderFieldValue(profile.postalCode)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Telepon / WhatsApp
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="Contoh: (021) 555-0192 / 0812-xxxx-xxxx"
                    maxLength={32}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.phone)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Email Resmi Perusahaan
                </label>
                {isEditing ? (
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="Contoh: finance@perusahaan.co.id"
                    maxLength={120}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.email)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Website
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    placeholder="Contoh: www.perusahaan.co.id"
                    maxLength={120}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.website)}</div>
                )}
              </div>
            </div>
          </section>

          {/* Section 3: Pejabat & Penandatangan Laporan */}
          <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#EFEFEA]">
              <UserCheck className="w-4 h-4 text-[#111214]" />
              <h3 className="text-sm font-bold text-[#111214]">
                3. Penanggung Jawab &amp; Tanda Tangan Laporan
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Nama Pimpinan / Pemilik Usaha
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.directorName}
                    onChange={(e) => updateField('directorName', e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    maxLength={100}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.directorName)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Jabatan Pimpinan
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.directorTitle}
                    onChange={(e) => updateField('directorTitle', e.target.value)}
                    placeholder="Contoh: Direktur Utama / Pemilik"
                    maxLength={80}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.directorTitle)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Nama Penyusun Laporan (Akuntan)
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.accountantName}
                    onChange={(e) => updateField('accountantName', e.target.value)}
                    placeholder="Contoh: Siti Rahmawati, S.E."
                    maxLength={100}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.accountantName)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Jabatan Penyusun
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.accountantTitle}
                    onChange={(e) => updateField('accountantTitle', e.target.value)}
                    placeholder="Contoh: Kepala Bagian Akuntansi"
                    maxLength={80}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.accountantTitle)}</div>
                )}
              </div>
            </div>
          </section>

          {/* Section 4: Pengaturan Pembukuan & Rekening Utama */}
          <section className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#EFEFEA]">
              <Landmark className="w-4 h-4 text-[#111214]" />
              <h3 className="text-sm font-bold text-[#111214]">
                4. Standar Pembukuan &amp; Rekening Bank Utama
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Standar Akuntansi
                </label>
                {isEditing ? (
                  <select
                    value={draft.accountingStandard}
                    onChange={(e) => updateField('accountingStandard', e.target.value)}
                    className={inputClass}
                  >
                    {ACCOUNTING_STANDARDS.map((std) => (
                      <option key={std} value={std}>
                        {std}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="py-1">{renderFieldValue(profile.accountingStandard)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Mata Uang Pelaporan
                </label>
                {isEditing ? (
                  <select
                    value={draft.currency}
                    onChange={(e) => updateField('currency', e.target.value)}
                    className={inputClass}
                  >
                    <option value="IDR (Rupiah)">IDR (Rupiah)</option>
                    <option value="USD (Dolar AS)">USD (Dolar AS)</option>
                  </select>
                ) : (
                  <div className="py-1">{renderFieldValue(profile.currency)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Awal Tahun Buku
                </label>
                {isEditing ? (
                  <select
                    value={draft.fiscalYearStart}
                    onChange={(e) => updateField('fiscalYearStart', e.target.value)}
                    className={inputClass}
                  >
                    {MONTHS_ID.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="py-1">{renderFieldValue(profile.fiscalYearStart)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Nama Bank Utama
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.bankName}
                    onChange={(e) => updateField('bankName', e.target.value)}
                    placeholder="Contoh: Bank Mandiri / BCA"
                    maxLength={80}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.bankName)}</div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Nomor Rekening
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.bankAccountNumber}
                    onChange={(e) => updateField('bankAccountNumber', e.target.value)}
                    placeholder="Contoh: 123-00-0987654-3"
                    maxLength={50}
                    className={`${inputClass} font-mono`}
                  />
                ) : (
                  <div className="py-1 font-mono">
                    {renderFieldValue(profile.bankAccountNumber)}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Atas Nama Rekening
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={draft.bankAccountHolder}
                    onChange={(e) => updateField('bankAccountHolder', e.target.value)}
                    placeholder="Contoh: PT Kreasi Nusantara Mandiri"
                    maxLength={100}
                    className={inputClass}
                  />
                ) : (
                  <div className="py-1">{renderFieldValue(profile.bankAccountHolder)}</div>
                )}
              </div>
            </div>

            {isEditing && canEdit && (
              <div className="pt-4 border-t border-[#EFEFEA] flex flex-wrap items-center justify-end gap-2">
                {profile.isSavedToCloud && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#111214] border border-[#E2E2DC] rounded-full cursor-pointer"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#EEFA6F]" />
                  {saving ? 'Menyimpan ke Firebase...' : 'Simpan Profil Perusahaan'}
                </button>
              </div>
            )}
          </section>
        </form>

        {/* Right Sticky Column: Live Letterhead & Quick Info Preview */}
        <aside className="xl:col-span-4 space-y-4">
          <div className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111214]">
                Pratinjau Kop Laporan Keuangan
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-[#EEFA6F] text-[#111214] text-[10px] font-bold">
                {activeData.accountingStandard || 'SAK EMKM'}
              </span>
            </div>

            <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-4 space-y-4">
              <div className="text-center pb-3 border-b-2 border-[#111214] space-y-1">
                <p className="text-[11px] font-medium text-slate-500">
                  {activeData.businessType || 'Bidang Usaha'}
                </p>
                <h4 className="text-sm font-bold text-[#111214]">
                  {formatFullCompanyTitle(activeData)}
                </h4>
                {addressLine && (
                  <p className="text-[11px] text-slate-600 leading-relaxed">{addressLine}</p>
                )}
                {contactLine && (
                  <p className="text-[10px] text-slate-500">{contactLine}</p>
                )}
                {activeData.npwp && (
                  <p className="text-[10px] font-mono text-slate-600">
                    NPWP: {activeData.npwp}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 text-center text-[11px]">
                <div className="space-y-6">
                  <div className="text-slate-500">
                    Disusun oleh,
                    <div className="font-semibold text-[#111214]">
                      {activeData.accountantTitle || 'Kepala Akuntansi'}
                    </div>
                  </div>
                  <div className="border-t border-slate-300 pt-1 font-bold text-[#111214] truncate">
                    {activeData.accountantName || '(Nama Penyusun)'}
                  </div>
                </div>
                <div className="space-y-6">
                  <div className="text-slate-500">
                    Disetujui oleh,
                    <div className="font-semibold text-[#111214]">
                      {activeData.directorTitle || 'Direktur Utama'}
                    </div>
                  </div>
                  <div className="border-t border-slate-300 pt-1 font-bold text-[#111214] truncate">
                    {activeData.directorName || '(Nama Pimpinan)'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E2DC] rounded-[24px] p-5 space-y-3">
            <h3 className="text-xs font-bold text-[#111214]">Ringkasan Kontak &amp; Bank</h3>
            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="truncate">{activeData.phone || 'Belum ada nomor telepon'}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="truncate">{activeData.email || 'Belum ada email resmi'}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Globe className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="truncate">{activeData.website || 'Belum ada website'}</span>
              </div>
              <div className="flex items-start gap-2.5 pt-2 border-t border-[#EFEFEA]">
                <CreditCard className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#111214] truncate">
                    {activeData.bankName || 'Rekening utama belum diisi'}
                  </div>
                  {activeData.bankAccountNumber && (
                    <div className="font-mono text-[11px] text-slate-500">
                      {activeData.bankAccountNumber}
                      {activeData.bankAccountHolder ? ` · ${activeData.bankAccountHolder}` : ''}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
