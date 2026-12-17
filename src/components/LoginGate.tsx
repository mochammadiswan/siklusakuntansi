import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';

interface LoginGateProps {
  needsAdminSetup: boolean;
  loadingStatus: boolean;
  onLogin: (username: string, password: string) => Promise<void>;
  onSetupAdmin: (
    username: string,
    displayName: string,
    password: string
  ) => Promise<void>;
  onRegister: (
    username: string,
    displayName: string,
    password: string
  ) => Promise<void>;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  needsAdminSetup,
  loadingStatus,
  onLogin,
  onSetupAdmin,
  onRegister,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(needsAdminSetup ? 'admin' : '');
  const [displayName, setDisplayName] = useState(
    needsAdminSetup ? 'Kepala Akuntansi' : ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (needsAdminSetup) {
      setUsername((prev) => prev || 'admin');
      setDisplayName((prev) => prev || 'Kepala Akuntansi');
    }
  }, [needsAdminSetup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Username dan kata sandi wajib diisi.');
      return;
    }

    if ((needsAdminSetup || mode === 'register') && password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      if (needsAdminSetup) {
        await onSetupAdmin(username, displayName || 'Kepala Akuntansi', password);
      } else if (mode === 'register') {
        await onRegister(username, displayName || username, password);
      } else {
        await onLogin(username, password);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses autentikasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAEAE4] text-[#111214] flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-[1200px] w-full mx-auto bg-white border border-[#E2E2DC] rounded-2xl px-6 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[#111214] text-[#EEFA6F] flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
            SA
          </div>
          <span className="text-base font-bold tracking-tight text-[#111214] whitespace-nowrap shrink-0">
            Siklus Akuntansi
          </span>
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap hidden sm:inline">
          Sistem Siklus Akuntansi &amp; Laporan Keuangan
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="max-w-[1040px] w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Username & Password Form */}
          <section className="lg:col-span-5 bg-white border border-[#E2E2DC] rounded-[24px] p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="inline-block px-2.5 py-1 rounded-md bg-[#EEFA6F] text-[#111214] text-xs font-semibold">
                {needsAdminSetup
                  ? 'Aktivasi Akun Admin Pertama'
                  : mode === 'register'
                  ? 'Pendaftaran Akun Baru'
                  : 'Masuk Ruang Kerja'}
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-[#111214] text-balance">
                {needsAdminSetup
                  ? 'Buat Akun Kepala Akuntansi (Admin)'
                  : mode === 'register'
                  ? 'Daftar dengan Username & Kata Sandi'
                  : 'Login dengan Username & Kata Sandi'}
              </h1>

              {!needsAdminSetup && (
                <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F0] rounded-full w-full">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-[#111214] text-white'
                        : 'text-slate-600 hover:text-[#111214]'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-[#111214] text-white'
                        : 'text-slate-600 hover:text-[#111214]'
                    }`}
                  >
                    Daftar Akun Baru
                  </button>
                </div>
              )}
            </div>

            {loadingStatus ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Memeriksa status autentikasi server...
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="contoh: admin atau budi_akuntan"
                      autoComplete="username"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                    />
                  </div>
                </div>

                {(needsAdminSetup || mode === 'register') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="contoh: Sari Wulandari"
                      required
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      autoComplete={
                        needsAdminSetup || mode === 'register'
                          ? 'new-password'
                          : 'current-password'
                      }
                      required
                      minLength={6}
                      className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {(needsAdminSetup || mode === 'register') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Konfirmasi Kata Sandi
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F7F7F4] border border-[#DFDFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#111214] focus:bg-white"
                    />
                  </div>
                )}

                {error && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 leading-relaxed">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-between px-5 py-3 text-sm font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'Memproses...'
                      : needsAdminSetup
                      ? 'Simpan & Masuk sebagai Admin'
                      : mode === 'register'
                      ? 'Daftar & Masuk'
                      : 'Masuk'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#EEFA6F]" />
                </button>
              </form>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              {needsAdminSetup
                ? 'Langkah pertama ini hanya muncul satu kali untuk mengamankan akun Admin utama. Setelah itu Admin dapat membuat akun Staf Akuntansi dan Manajer.'
                : mode === 'register'
                ? 'Akun baru yang mendaftar mandiri mulai pada level Manajer / Auditor hingga Admin menaikkan level aksesnya.'
                : 'Gunakan username & kata sandi yang dibuat oleh Admin atau daftarkan akun baru.'}
            </p>
          </section>

          {/* Right: 3 Role Levels Breakdown */}
          <section className="lg:col-span-7 bg-white border border-[#E2E2DC] rounded-[24px] p-7 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-[#111214]">
                Tingkatan Hak Akses Pengguna
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Setiap akun memiliki level akses berbeda sesuai peran dalam siklus akuntansi.
              </p>

              <div className="mt-5 space-y-3">
                <div className="p-4 rounded-2xl bg-[#F7F7F4] border border-[#E7E7E1] flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-full bg-[#111214] text-[#EEFA6F] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#111214]">
                      Level 1 · Kepala Akuntansi (Admin)
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Membuat akun pengguna baru, mengatur level tiap pengguna, mengelola periode
                      akuntansi, mengubah Bagan Akun, mencatat jurnal, dan tutup buku akhir periode.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F7F7F4] border border-[#E7E7E1] flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-full bg-white border border-[#E2E2DC] text-[#111214] flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#111214]">
                      Level 2 · Staf Akuntansi (Akuntan)
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Mencatat, mengubah, dan menghapus Jurnal Umum serta Jurnal Penyesuaian pada
                      periode aktif, serta mengelola akun pada Bagan Akun dan Profil Perusahaan.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F7F7F4] border border-[#E7E7E1] flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-full bg-white border border-[#E2E2DC] text-[#111214] flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#111214]">
                      Level 3 · Manajer / Auditor
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Mode hanya baca: meninjau Buku Besar, Neraca Saldo, Neraca Lajur, serta
                      mencetak dan mengekspor keempat Laporan Keuangan resmi.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto px-2 py-2 flex items-center justify-between text-xs text-slate-500">
        <span>Siklus Akuntansi · Pembukuan Berpasangan (SAK EMKM)</span>
        <span>Login Username &amp; Kata Sandi</span>
      </footer>
    </div>
  );
};
