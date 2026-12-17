import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, withSecondaryAuth } from '../firebase';
import { PRESET_PERIODS } from '../data/presets';
import {
  Account,
  CompanyPeriod,
  CompanyProfile,
  JournalEntry,
  UserProfile,
  UserRole,
} from '../types/accounting';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
}

export function usernameToEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  return `${normalizeUsername(trimmed)}@siklus-akuntansi.app`;
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Login Email/Password belum diaktifkan di Firebase Console. Buka Firebase Console → Authentication → Sign-in method, lalu aktifkan Email/Password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Username atau kata sandi tidak cocok.';
    case 'auth/email-already-in-use':
      return 'Username tersebut sudah terdaftar.';
    case 'auth/weak-password':
      return 'Kata sandi minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format username hanya boleh berisi huruf, angka, titik, garis bawah, atau strip.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat lalu coba lagi.';
    default:
      return error instanceof Error ? error.message : 'Gagal memproses autentikasi Firebase.';
  }
}

export async function checkNeedsAdminSetup(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'system', 'bootstrap'));
    return !snap.exists();
  } catch {
    return false;
  }
}

export async function fetchCurrentUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      username: String(data.username || ''),
      displayName: String(data.displayName || 'Pengguna'),
      role: (data.role as UserRole) || 'manajer',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setupFirstAdminFirebase(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<UserProfile> {
  const username = normalizeUsername(payload.username);
  if (username.length < 3 || username.length > 32) {
    throw new Error('Username minimal 3 dan maksimal 32 karakter (huruf/angka).');
  }
  if (payload.password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }
  const email = usernameToEmail(username);
  const displayName = payload.displayName.trim().slice(0, 100) || 'Kepala Akuntansi';

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, payload.password);
    uid = cred.user.uid;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'admins', uid), {
    uid,
    grantedBy: uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'system', 'bootstrap'), {
    claimed: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid), {
    uid,
    username,
    displayName,
    role: 'admin',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'private', 'contact'), {
    uid,
    email,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    if (auth.currentUser?.uid === uid) {
      await auth.currentUser.delete().catch(() => {});
    }
    handleFirestoreError(error, OperationType.WRITE, 'system/bootstrap');
  }

  try {
    const existingPeriods = await getDocs(query(collection(db, 'periods'), limit(1)));
    if (existingPeriods.empty && PRESET_PERIODS[0]) {
      await createPeriodFirebase(PRESET_PERIODS[0], uid, displayName);
    }
  } catch {
    // Non-fatal if preset seeding skipped
  }

  return { uid, username, displayName, role: 'admin' };
}

export async function loginWithUsernameFirebase(payload: {
  username: string;
  password: string;
}): Promise<UserProfile> {
  const email = usernameToEmail(payload.username);
  let uid = '';
  try {
    const cred = await signInWithEmailAndPassword(auth, email, payload.password);
    uid = cred.user.uid;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const profile = await fetchCurrentUserProfile(uid);
  if (!profile) {
    await signOut(auth);
    throw new Error('Profil pengguna tidak ditemukan atau telah dinonaktifkan oleh Admin.');
  }
  return profile;
}

export async function registerAccountFirebase(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<UserProfile> {
  const username = normalizeUsername(payload.username);
  if (username.length < 3 || username.length > 32) {
    throw new Error('Username minimal 3 dan maksimal 32 karakter (huruf/angka).');
  }
  if (payload.password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }
  const email = usernameToEmail(username);
  const displayName = payload.displayName.trim().slice(0, 100) || username;

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, payload.password);
    uid = cred.user.uid;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    username,
    displayName,
    role: 'manajer',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'private', 'contact'), {
    uid,
    email,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }

  return { uid, username, displayName, role: 'manajer' };
}

export async function logoutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function fetchUsersFirebase(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      where('role', 'in', ['admin', 'akuntan', 'manajer']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        username: String(data.username || ''),
        displayName: String(data.displayName || 'Pengguna'),
        role: (data.role as UserRole) || 'manajer',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserByAdminFirebase(payload: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): Promise<UserProfile> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Sesi Admin tidak aktif.');

  const username = normalizeUsername(payload.username);
  if (username.length < 3 || username.length > 32) {
    throw new Error('Username minimal 3 dan maksimal 32 karakter.');
  }
  if (payload.password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }
  const email = usernameToEmail(username);
  const displayName = payload.displayName.trim().slice(0, 100) || username;

  let newUid = '';
  try {
    newUid = await withSecondaryAuth(async (secAuth) => {
      const cred = await createUserWithEmailAndPassword(secAuth, email, payload.password);
      return cred.user.uid;
    });
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', newUid), {
    uid: newUid,
    username,
    displayName,
    role: payload.role,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', newUid, 'private', 'contact'), {
    uid: newUid,
    email,
    updatedAt: serverTimestamp(),
  });
  if (payload.role === 'admin') {
    batch.set(doc(db, 'admins', newUid), {
      uid: newUid,
      grantedBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${newUid}`);
  }

  return { uid: newUid, username, displayName, role: payload.role };
}

export async function updateUserRoleFirebase(
  targetUid: string,
  nextRole: UserRole
): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Sesi Admin tidak aktif.');

  const path = `users/${targetUid}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', targetUid), {
    role: nextRole,
    updatedAt: serverTimestamp(),
  });

  if (nextRole === 'admin') {
    batch.set(doc(db, 'admins', targetUid), {
      uid: targetUid,
      grantedBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.delete(doc(db, 'admins', targetUid));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserFirebase(targetUid: string): Promise<void> {
  const path = `users/${targetUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', targetUid, 'private', 'contact'));
  batch.delete(doc(db, 'admins', targetUid));
  batch.delete(doc(db, 'users', targetUid));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeAccounts(accounts: Account[]): Account[] {
  return accounts.slice(0, 100).map((acc) => {
    const rawOpenDebit = Number(acc.openingDebit ?? 0);
    const rawOpenCredit = Number(acc.openingCredit ?? 0);
    return {
      code: String(acc.code).slice(0, 20),
      name: String(acc.name).slice(0, 100),
      category: acc.category,
      subCategory: String(acc.subCategory || acc.category).slice(0, 80),
      normalBalance: acc.normalBalance,
      isContra: Boolean(acc.isContra),
      isCash: Boolean(acc.isCash),
      openingDebit: Number.isFinite(rawOpenDebit) && rawOpenDebit > 0 ? Math.round(rawOpenDebit) : 0,
      openingCredit: Number.isFinite(rawOpenCredit) && rawOpenCredit > 0 ? Math.round(rawOpenCredit) : 0,
    };
  });
}

export async function fetchPeriodsFirebase(): Promise<CompanyPeriod[]> {
  const path = 'periods';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['aktif', 'ditutup']),
      limit(25)
    );
    const snap = await getDocs(q);
    const periods: CompanyPeriod[] = [];

    for (const periodDoc of snap.docs) {
      const pData = periodDoc.data();
      const entriesPath = `periods/${periodDoc.id}/entries`;
      let entries: JournalEntry[] = [];
      try {
        const eq = query(
          collection(db, entriesPath),
          where('periodId', '==', periodDoc.id),
          limit(200)
        );
        const eSnap = await getDocs(eq);
        entries = eSnap.docs.map((ed) => {
          const eData = ed.data();
          return {
            id: ed.id,
            date: String(eData.date || ''),
            ref: String(eData.ref || ''),
            description: String(eData.description || ''),
            type: eData.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
            lines: Array.isArray(eData.lines) ? eData.lines : [],
          };
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, entriesPath);
      }

      periods.push({
        id: periodDoc.id,
        ownerId: String(pData.ownerId || ''),
        status: pData.status === 'ditutup' ? 'ditutup' : 'aktif',
        companyName: String(pData.companyName || ''),
        businessType: String(pData.businessType || ''),
        periodLabel: String(pData.periodLabel || ''),
        startDate: String(pData.startDate || ''),
        endDate: String(pData.endDate || ''),
        accounts: Array.isArray(pData.accounts) ? (pData.accounts as Account[]) : [],
        entries,
      });
    }

    return periods;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPeriodFirebase(
  period: CompanyPeriod,
  ownerUid: string,
  ownerName: string
): Promise<CompanyPeriod> {
  const periodId = `period_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `periods/${periodId}`;
  const cleanAccounts = sanitizeAccounts(period.accounts);

  const periodDocData = {
    ownerId: ownerUid,
    companyName: String(period.companyName).slice(0, 120),
    businessType: String(period.businessType || 'Usaha Umum').slice(0, 120),
    periodLabel: String(period.periodLabel).slice(0, 60),
    startDate: String(period.startDate || '2026-12-01').slice(0, 10),
    endDate: String(period.endDate || '2026-12-31').slice(0, 10),
    status: 'aktif' as const,
    accounts: cleanAccounts,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'periods', periodId), periodDocData);

    const createdEntries: JournalEntry[] = [];
    if (period.entries.length > 0) {
      const batch = writeBatch(db);
      for (const entry of period.entries.slice(0, 100)) {
        const entryId = `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const cleanLines = entry.lines.slice(0, 20).map((l, idx) => ({
          id: String(l.id || `line_${Date.now()}_${idx}`),
          accountCode: String(l.accountCode),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        }));
        batch.set(doc(db, 'periods', periodId, 'entries', entryId), {
          periodId,
          authorId: ownerUid,
          authorName: ownerName.slice(0, 100) || 'Admin',
          date: String(entry.date).slice(0, 10),
          ref: String(entry.ref).slice(0, 32),
          description: String(entry.description).slice(0, 300),
          type: entry.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
          lines: cleanLines,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdEntries.push({
          id: entryId,
          date: String(entry.date).slice(0, 10),
          ref: String(entry.ref).slice(0, 32),
          description: String(entry.description).slice(0, 300),
          type: entry.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
          lines: cleanLines,
        });
      }
      await batch.commit();
    }

    return {
      id: periodId,
      ownerId: ownerUid,
      status: 'aktif',
      companyName: periodDocData.companyName,
      businessType: periodDocData.businessType,
      periodLabel: periodDocData.periodLabel,
      startDate: periodDocData.startDate,
      endDate: periodDocData.endDate,
      accounts: cleanAccounts,
      entries: createdEntries,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePeriodFirebase(
  periodId: string,
  updates: {
    companyName?: string;
    businessType?: string;
    periodLabel?: string;
    startDate?: string;
    endDate?: string;
    accounts?: Account[];
    renamedAccountCode?: { oldCode: string; newCode: string };
  },
  existingEntries: JournalEntry[] = []
): Promise<void> {
  const path = `periods/${periodId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.companyName === 'string') {
    payload.companyName = updates.companyName.trim().slice(0, 120);
  }
  if (typeof updates.businessType === 'string') {
    payload.businessType = updates.businessType.trim().slice(0, 120);
  }
  if (typeof updates.periodLabel === 'string') {
    payload.periodLabel = updates.periodLabel.trim().slice(0, 60);
  }
  if (typeof updates.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.startDate)) {
    payload.startDate = updates.startDate;
  }
  if (typeof updates.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.endDate)) {
    payload.endDate = updates.endDate;
  }
  if (Array.isArray(updates.accounts)) {
    payload.accounts = sanitizeAccounts(updates.accounts);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'periods', periodId), payload);

    const rename = updates.renamedAccountCode;
    if (rename && rename.oldCode !== rename.newCode) {
      for (const entry of existingEntries) {
        const hasOld = entry.lines.some((l) => l.accountCode === rename.oldCode);
        if (!hasOld) continue;
        const nextLines = entry.lines.map((l) =>
          l.accountCode === rename.oldCode ? { ...l, accountCode: rename.newCode } : l
        );
        batch.update(doc(db, 'periods', periodId, 'entries', entry.id), {
          lines: nextLines,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertEntryFirebase(
  periodId: string,
  entry: JournalEntry,
  authorUid: string,
  authorName: string,
  isEdit: boolean
): Promise<JournalEntry> {
  const entryId = isEdit
    ? entry.id
    : `entry_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `periods/${periodId}/entries/${entryId}`;

  const cleanLines = entry.lines.slice(0, 20).map((l, idx) => ({
    id: String(l.id || `line_${Date.now()}_${idx}`),
    accountCode: String(l.accountCode),
    debit: Number(l.debit || 0),
    credit: Number(l.credit || 0),
  }));

  const normalizedEntry: JournalEntry = {
    id: entryId,
    date: String(entry.date).slice(0, 10),
    ref: String(entry.ref).slice(0, 32),
    description: String(entry.description).trim().slice(0, 300),
    type: entry.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
    lines: cleanLines,
  };

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'periods', periodId, 'entries', entryId), {
        date: normalizedEntry.date,
        ref: normalizedEntry.ref,
        description: normalizedEntry.description,
        type: normalizedEntry.type,
        lines: normalizedEntry.lines,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'periods', periodId, 'entries', entryId), {
        periodId,
        authorId: authorUid,
        authorName: authorName.slice(0, 100) || 'Akuntan',
        date: normalizedEntry.date,
        ref: normalizedEntry.ref,
        description: normalizedEntry.description,
        type: normalizedEntry.type,
        lines: normalizedEntry.lines,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalizedEntry;
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteEntryFirebase(
  periodId: string,
  entryId: string
): Promise<void> {
  const path = `periods/${periodId}/entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'periods', periodId, 'entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function closePeriodFirebase(
  currentPeriod: CompanyPeriod,
  nextLabel: string,
  nextAccounts: Account[],
  ownerUid: string
): Promise<CompanyPeriod> {
  const nextPeriodId = `period_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `periods/${currentPeriod.id}`;
  const cleanNextAccounts = sanitizeAccounts(nextAccounts);

  const nextPeriodData = {
    ownerId: ownerUid,
    companyName: currentPeriod.companyName.slice(0, 120),
    businessType: (currentPeriod.businessType || 'Usaha Umum').slice(0, 120),
    periodLabel: nextLabel.trim().slice(0, 60),
    startDate: currentPeriod.startDate.slice(0, 10),
    endDate: currentPeriod.endDate.slice(0, 10),
    status: 'aktif' as const,
    accounts: cleanNextAccounts,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'periods', currentPeriod.id), {
      status: 'ditutup',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'periods', nextPeriodId), nextPeriodData);
    await batch.commit();

    return {
      id: nextPeriodId,
      ownerId: ownerUid,
      status: 'aktif',
      companyName: nextPeriodData.companyName,
      businessType: nextPeriodData.businessType,
      periodLabel: nextPeriodData.periodLabel,
      startDate: nextPeriodData.startDate,
      endDate: nextPeriodData.endDate,
      accounts: cleanNextAccounts,
      entries: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function createDefaultCompanyProfile(
  companyName = 'Studio Kreasi Nusantara',
  businessType = 'Perusahaan Jasa Desain & Konsultasi'
): CompanyProfile {
  return {
    companyName,
    legalEntity: 'PT',
    businessType,
    npwp: '',
    nib: '',
    establishedDate: '',
    address: '',
    city: '',
    province: '',
    postalCode: '',
    phone: '',
    email: '',
    website: '',
    directorName: '',
    directorTitle: 'Direktur Utama',
    accountantName: '',
    accountantTitle: 'Kepala Akuntansi',
    accountingStandard: 'SAK EMKM',
    currency: 'IDR (Rupiah)',
    fiscalYearStart: 'Januari',
    bankName: '',
    bankAccountNumber: '',
    bankAccountHolder: '',
    isSavedToCloud: false,
  };
}

function sanitizeCompanyProfilePayload(profile: CompanyProfile, updatedBy: string) {
  const cleanDate =
    typeof profile.establishedDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(profile.establishedDate.trim())
      ? profile.establishedDate.trim()
      : '';

  return {
    companyName: String(profile.companyName || '').trim().slice(0, 120),
    legalEntity: String(profile.legalEntity || '').trim().slice(0, 40),
    businessType: String(profile.businessType || 'Usaha Umum').trim().slice(0, 120) || 'Usaha Umum',
    npwp: String(profile.npwp || '').trim().slice(0, 32),
    nib: String(profile.nib || '').trim().slice(0, 40),
    establishedDate: cleanDate,
    address: String(profile.address || '').trim().slice(0, 300),
    city: String(profile.city || '').trim().slice(0, 80),
    province: String(profile.province || '').trim().slice(0, 80),
    postalCode: String(profile.postalCode || '').trim().slice(0, 16),
    phone: String(profile.phone || '').trim().slice(0, 32),
    email: String(profile.email || '').trim().slice(0, 120),
    website: String(profile.website || '').trim().slice(0, 120),
    directorName: String(profile.directorName || '').trim().slice(0, 100),
    directorTitle: String(profile.directorTitle || '').trim().slice(0, 80),
    accountantName: String(profile.accountantName || '').trim().slice(0, 100),
    accountantTitle: String(profile.accountantTitle || '').trim().slice(0, 80),
    accountingStandard:
      String(profile.accountingStandard || 'SAK EMKM').trim().slice(0, 40) || 'SAK EMKM',
    currency: String(profile.currency || 'IDR (Rupiah)').trim().slice(0, 20) || 'IDR (Rupiah)',
    fiscalYearStart:
      String(profile.fiscalYearStart || 'Januari').trim().slice(0, 20) || 'Januari',
    bankName: String(profile.bankName || '').trim().slice(0, 80),
    bankAccountNumber: String(profile.bankAccountNumber || '').trim().slice(0, 50),
    bankAccountHolder: String(profile.bankAccountHolder || '').trim().slice(0, 100),
    updatedBy,
  };
}

export async function fetchCompanyProfileFirebase(): Promise<CompanyProfile | null> {
  const path = 'companyProfiles/default';
  try {
    const snap = await getDoc(doc(db, 'companyProfiles', 'default'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const updatedAtIso =
      data.updatedAt && typeof data.updatedAt.toDate === 'function'
        ? data.updatedAt.toDate().toISOString()
        : undefined;
    return {
      companyName: String(data.companyName || ''),
      legalEntity: String(data.legalEntity || ''),
      businessType: String(data.businessType || ''),
      npwp: String(data.npwp || ''),
      nib: String(data.nib || ''),
      establishedDate: String(data.establishedDate || ''),
      address: String(data.address || ''),
      city: String(data.city || ''),
      province: String(data.province || ''),
      postalCode: String(data.postalCode || ''),
      phone: String(data.phone || ''),
      email: String(data.email || ''),
      website: String(data.website || ''),
      directorName: String(data.directorName || ''),
      directorTitle: String(data.directorTitle || ''),
      accountantName: String(data.accountantName || ''),
      accountantTitle: String(data.accountantTitle || ''),
      accountingStandard: String(data.accountingStandard || 'SAK EMKM'),
      currency: String(data.currency || 'IDR (Rupiah)'),
      fiscalYearStart: String(data.fiscalYearStart || 'Januari'),
      bankName: String(data.bankName || ''),
      bankAccountNumber: String(data.bankAccountNumber || ''),
      bankAccountHolder: String(data.bankAccountHolder || ''),
      isSavedToCloud: true,
      updatedAtIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCompanyProfileFirebase(
  profile: CompanyProfile,
  updatedByUid: string
): Promise<CompanyProfile> {
  const path = 'companyProfiles/default';
  const sanitized = sanitizeCompanyProfilePayload(profile, updatedByUid);
  if (!sanitized.companyName) {
    throw new Error('Nama perusahaan wajib diisi.');
  }

  const ref = doc(db, 'companyProfiles', 'default');
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...sanitized,
      isSavedToCloud: true,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
