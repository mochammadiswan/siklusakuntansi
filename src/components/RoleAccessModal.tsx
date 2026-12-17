import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { UserProfile, UserRole } from '../types/accounting';

interface RoleAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  effectiveRole: UserRole;
  previewRole: UserRole | null;
  onSetPreviewRole: (role: UserRole | null) => void;
  onFetchUsers: () => Promise<UserProfile[]>;
  onCreateUser: (payload: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
  }) => Promise<UserProfile>;
  onUpdateUserRole: (targetUid: string, nextRole: UserRole) => Promise<void>;
  onDeleteUser: (targetUid: string) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, { title: string; desc: string }> = {
  admin: {
    title: 'Kepala Akuntansi (Admin)',
    desc: 'Akses penuh: manajemen akun pengguna, periode, profil perusahaan, jurnal, tutup buku, dan laporan.',
  },
  akuntan: {
    title: 'Staf Akuntansi',
    desc: 'Dapat mencatat & mengubah Kas Masuk/Keluar, Jurnal Umum, Penyesuaian, Profil Perusahaan, dan Bagan Akun.',
  },
  manajer: {
    title: 'Manajer / Auditor',
    desc: 'Hanya baca: dapat mengaudit seluruh siklus dan mencetak/ekspor Laporan Keuangan.',
  },
};

export const RoleAccessModal: React.FC<RoleAccessModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  effectiveRole,
  previewRole,
  onSetPreviewRole,
  onFetchUsers,
  onCreateUser,
  onUpdateUserRole,
  onDeleteUser,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('akuntan');
  const [creating, setCreating] = useState(false);

  const isActualAdmin = currentUser.role === 'admin';

  useEffect(() => {
    if (!isOpen || !isActualAdmin) return;
    let cancelled = false;
    setLoadingUsers(true);
    setError(null);
    onFetchUsers()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat pengguna.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isActualAdmin, onFetchUsers]);

  if (!isOpen) return null;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setCreating(true);
    try {
      const created = await onCreateUser({
        username: newUsername,
        displayName: newDisplayName || newUsername,
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [...prev, created]);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setFeedback(`Akun "${created.username}" berhasil ditambahkan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah pengguna.');
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (targetUid: string, nextRole: UserRole) => {
    setSavingUid(targetUid);
    setFeedback(null);
    setError(null);
    try {
      await onUpdateUserRole(targetUid, nextRole);
      setUsers((prev) =>
        prev.map((u) => (u.uid === targetUid ? { ...u, role: nextRole } : u))
      );
      setFeedback('Level pengguna berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah level.');
    } finally {
      setSavingUid(null);
    }
  };

  const handleDeleteUser = async (targetUid: string) => {
    setSavingUid(targetUid);
    setFeedback(null);
    setError(null);
    try {
      await onDeleteUser(targetUid);
      setUsers((prev) => prev.filter((u) => u.uid !== targetUid));
      setFeedback('Akun pengguna berhasil dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
    >
      <div className="bg-white border border-[#E2E2DC] rounded-[24px] w-full max-w-3xl shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 id="role-modal-title" className="text-base font-bold text-[#111214]">
              Level Akses &amp; Manajemen Pengguna
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pengaturan akun username, kata sandi, dan level akses pada Siklus Akuntansi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-500 hover:text-[#111214] rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">Akun Aktif</div>
              <div className="text-sm font-bold text-[#111214] mt-0.5">
                {currentUser.displayName}
                <span className="font-mono font-normal text-slate-500 ml-2 text-xs">
                  @{currentUser.username}
                </span>
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-slate-500">Level Saat Ini</div>
              <div className="text-sm font-semibold text-[#111214] mt-0.5 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                {ROLE_LABELS[effectiveRole].title}
              </div>
            </div>
          </div>

          {isActualAdmin && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#111214]">
                  <Eye className="w-4 h-4" />
                  Simulasi Tampilan per Level (Khusus Admin)
                </div>
                {previewRole && (
                  <button
                    type="button"
                    onClick={() => onSetPreviewRole(null)}
                    className="text-xs font-semibold text-[#111214] underline cursor-pointer"
                  >
                    Kembalikan ke Admin
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['admin', 'akuntan', 'manajer'] as UserRole[]).map((role) => {
                  const isSelected = effectiveRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => onSetPreviewRole(role === 'admin' ? null : role)}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#111214] bg-[#EEFA6F]/50'
                          : 'border-[#E2E2DC] hover:border-slate-400 bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#111214]">
                        {ROLE_LABELS[role].title}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 leading-snug">
                        {ROLE_LABELS[role].desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isActualAdmin ? (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateUser}
                className="bg-[#F7F7F4] border border-[#E7E7E1] rounded-2xl p-4 space-y-3"
              >
                <div className="text-xs font-bold text-[#111214]">
                  Tambah Akun Pengguna Baru (Username &amp; Kata Sandi)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Username (mis. staf1)"
                    required
                    className="px-3 py-1.5 text-xs bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                  />
                  <input
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Nama Lengkap"
                    className="px-3 py-1.5 text-xs bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Kata sandi (min. 6)"
                    required
                    minLength={6}
                    className="px-3 py-1.5 text-xs bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-[#D8D8D0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111214]"
                  >
                    <option value="akuntan">Staf Akuntansi</option>
                    <option value="manajer">Manajer / Auditor</option>
                    <option value="admin">Kepala Akuntansi (Admin)</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs">
                    {error && <span className="text-rose-700 font-medium">{error}</span>}
                    {feedback && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {feedback}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#111214] hover:bg-neutral-800 disabled:opacity-50 rounded-full cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#EEFA6F]" />
                    {creating ? 'Menyimpan...' : 'Buat Akun'}
                  </button>
                </div>
              </form>

              <div className="border border-[#E2E2DC] rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                {loadingUsers ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Memuat daftar pengguna...
                  </div>
                ) : users.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Belum ada pengguna tersimpan.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="bg-[#F7F7F4] border-b border-[#E2E2DC] text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4">Nama Lengkap</th>
                        <th className="py-2.5 px-4">Username</th>
                        <th className="py-2.5 px-4 text-right">Level Akses</th>
                        <th className="py-2.5 px-3 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEFEA]">
                      {users.map((u) => {
                        const isSelf = u.uid === currentUser.uid;
                        return (
                          <tr key={u.uid}>
                            <td className="py-2.5 px-4 font-medium text-[#111214]">
                              {u.displayName}
                              {isSelf && (
                                <span className="ml-2 text-xs text-slate-500 font-normal">
                                  · Anda
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                              @{u.username}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <select
                                value={u.role}
                                disabled={isSelf || savingUid === u.uid}
                                onChange={(e) =>
                                  handleRoleChange(u.uid, e.target.value as UserRole)
                                }
                                className="px-2.5 py-1 text-xs font-medium border border-[#D8D8D0] rounded-lg bg-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#111214]"
                              >
                                <option value="admin">Kepala Akuntansi (Admin)</option>
                                <option value="akuntan">Staf Akuntansi</option>
                                <option value="manajer">Manajer / Auditor</option>
                              </select>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={savingUid === u.uid}
                                  onClick={() => handleDeleteUser(u.uid)}
                                  aria-label={`Hapus ${u.username}`}
                                  className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : (
            <div className="border border-[#E2E2DC] rounded-2xl p-4 text-xs text-slate-600 leading-relaxed">
              <strong className="text-[#111214] block mb-1">
                Kewenangan Level Anda: {ROLE_LABELS[effectiveRole].title}
              </strong>
              {ROLE_LABELS[effectiveRole].desc} Hubungi Kepala Akuntansi (Admin) apabila Anda
              memerlukan perubahan level akses.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
