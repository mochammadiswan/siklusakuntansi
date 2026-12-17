import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { PRESET_PERIODS } from './src/data/presets.ts';
import type {
  Account,
  CompanyPeriod,
  JournalEntry,
  UserRole,
} from './src/types/accounting.ts';

interface StoredUser {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string; // format: saltHex:hashHex
  createdAt: string;
}

interface StoreData {
  users: StoredUser[];
  periods: CompanyPeriod[];
}

interface SessionPayload {
  uid: string;
  username: string;
  role: UserRole;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'accounting-store.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(candidate: string, configured: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      users: [],
      periods: PRESET_PERIODS.slice(0, 2).map((p) => ({
        ...structuredClone(p),
        status: 'aktif' as const,
      })),
    };
    writeStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoreData;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      periods: Array.isArray(parsed.periods) ? parsed.periods : [],
    };
  } catch {
    return { users: [], periods: [] };
  }
}

function writeStore(data: StoreData): void {
  ensureDataDir();
  const safePath = path.resolve(STORE_PATH);
  if (!safePath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  fs.writeFileSync(safePath, JSON.stringify(data, null, 2), 'utf8');
}

function publicUser(u: StoredUser) {
  return {
    uid: u.uid,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
  };
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!token) {
    res.status(401).json({ error: 'Sesi login diperlukan.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah kedaluwarsa atau tidak valid.' });
    return;
  }

  const store = readStore();
  let found = store.users.find((u) => u.uid === payload.uid);
  if (!found && payload.uid === 'env-admin' && getEnvAdminPasscode()) {
    found = {
      uid: 'env-admin',
      username: 'admin',
      displayName: 'Kepala Akuntansi',
      role: 'admin',
      passwordHash: '',
      createdAt: new Date().toISOString(),
    };
  }
  if (!found) {
    res.status(401).json({ error: 'Akun pengguna tidak ditemukan.' });
    return;
  }
  req.authUser = found;
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || !allowed.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Hak akses level Anda tidak diizinkan untuk aksi ini.' });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- Auth Status ---
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const store = readStore();
    const envPassConfigured = getEnvAdminPasscode().length > 0;
    const hasAdmin = store.users.some((u) => u.role === 'admin');
    res.json({
      needsAdminSetup: !envPassConfigured && !hasAdmin,
      envAdminActive: envPassConfigured,
    });
  });

  // --- One-time First-Run Admin Setup (locked once claimed or ADMIN_PASSCODE set) ---
  app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
    const envPassConfigured = getEnvAdminPasscode().length > 0;
    const store = readStore();
    const hasAdmin = store.users.some((u) => u.role === 'admin');

    if (envPassConfigured || hasAdmin) {
      res.status(409).json({
        error: 'Akun Admin sudah terdaftar. Silakan masuk melalui formulir login.',
      });
      return;
    }

    const username = normalizeUsername(String(req.body?.username || ''));
    const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 32) {
      res.status(400).json({ error: 'Username minimal 3 dan maksimal 32 karakter (huruf/angka).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const adminUser: StoredUser = {
      uid: `usr_${crypto.randomUUID()}`,
      username,
      displayName: displayName || 'Kepala Akuntansi',
      role: 'admin',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    store.users.push(adminUser);
    writeStore(store);

    const token = signToken({
      uid: adminUser.uid,
      username: adminUser.username,
      role: adminUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({ token, user: publicUser(adminUser) });
  });

  // --- Standard Username & Password Login ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const username = normalizeUsername(String(req.body?.username || ''));
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }

    const envPass = getEnvAdminPasscode();
    const store = readStore();

    // Configured ADMIN_PASSCODE overrides fallback admin login for username 'admin'
    if (envPass && username === 'admin' && verifyEnvPasscode(password, envPass)) {
      const existingAdmin = store.users.find((u) => u.username === 'admin');
      const userObj: StoredUser = existingAdmin ?? {
        uid: 'env-admin',
        username: 'admin',
        displayName: 'Kepala Akuntansi',
        role: 'admin',
        passwordHash: '',
        createdAt: new Date().toISOString(),
      };
      const token = signToken({
        uid: userObj.uid,
        username: userObj.username,
        role: 'admin',
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });
      res.json({ token, user: publicUser({ ...userObj, role: 'admin' }) });
      return;
    }

    const user = store.users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Username atau kata sandi tidak cocok.' });
      return;
    }

    const token = signToken({
      uid: user.uid,
      username: user.username,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.json({ token, user: publicUser(user) });
  });

  // --- Self-Registration (strictly lowest privilege: 'manajer') ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const username = normalizeUsername(String(req.body?.username || ''));
    const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 32) {
      res.status(400).json({ error: 'Username minimal 3 dan maksimal 32 karakter.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const store = readStore();
    if (username === 'admin' || store.users.some((u) => u.username === username)) {
      res.status(409).json({ error: 'Username tersebut sudah digunakan.' });
      return;
    }

    const newUser: StoredUser = {
      uid: `usr_${crypto.randomUUID()}`,
      username,
      displayName: displayName || username,
      role: 'manajer',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    writeStore(store);

    const token = signToken({
      uid: newUser.uid,
      username: newUser.username,
      role: newUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({ token, user: publicUser(newUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: publicUser(req.authUser!) });
  });

  // --- User & Role Management (Admin Only) ---
  app.get(
    '/api/users',
    requireAuth,
    requireRole(['admin']),
    (_req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      res.json({ users: store.users.map(publicUser) });
    }
  );

  app.post(
    '/api/users',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const username = normalizeUsername(String(req.body?.username || ''));
      const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
      const password = String(req.body?.password || '');
      const role = req.body?.role as UserRole;

      if (username.length < 3 || username.length > 32) {
        res.status(400).json({ error: 'Username minimal 3 dan maksimal 32 karakter.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
        return;
      }
      if (role !== 'admin' && role !== 'akuntan' && role !== 'manajer') {
        res.status(400).json({ error: 'Level pengguna tidak valid.' });
        return;
      }

      const store = readStore();
      if (store.users.some((u) => u.username === username)) {
        res.status(409).json({ error: 'Username sudah terdaftar.' });
        return;
      }

      const created: StoredUser = {
        uid: `usr_${crypto.randomUUID()}`,
        username,
        displayName: displayName || username,
        role,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      store.users.push(created);
      writeStore(store);

      res.status(201).json({ user: publicUser(created) });
    }
  );

  app.patch(
    '/api/users/:uid/role',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const targetUid = String(req.params.uid || '');
      const nextRole = req.body?.role as UserRole;
      if (nextRole !== 'admin' && nextRole !== 'akuntan' && nextRole !== 'manajer') {
        res.status(400).json({ error: 'Level pengguna tidak valid.' });
        return;
      }
      if (targetUid === req.authUser?.uid) {
        res.status(400).json({ error: 'Anda tidak dapat mengubah level akun sendiri.' });
        return;
      }

      const store = readStore();
      const target = store.users.find((u) => u.uid === targetUid);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      target.role = nextRole;
      writeStore(store);
      res.json({ user: publicUser(target) });
    }
  );

  app.delete(
    '/api/users/:uid',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const targetUid = String(req.params.uid || '');
      if (targetUid === req.authUser?.uid) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun sendiri.' });
        return;
      }
      const store = readStore();
      const before = store.users.length;
      store.users = store.users.filter((u) => u.uid !== targetUid);
      if (store.users.length === before) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      writeStore(store);
      res.json({ ok: true });
    }
  );

  // --- Accounting Periods & Journal Entries ---
  app.get('/api/periods', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const store = readStore();
    res.json({ periods: store.periods });
  });

  app.post(
    '/api/periods',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Partial<CompanyPeriod>;
      if (!body.companyName || !body.periodLabel || !Array.isArray(body.accounts)) {
        res.status(400).json({ error: 'Data periode tidak lengkap.' });
        return;
      }
      const store = readStore();
      const newPeriod: CompanyPeriod = {
        id: `period_${Date.now()}`,
        ownerId: req.authUser!.uid,
        status: 'aktif',
        companyName: String(body.companyName).slice(0, 120),
        businessType: String(body.businessType || 'Usaha Umum').slice(0, 120),
        periodLabel: String(body.periodLabel).slice(0, 60),
        startDate: String(body.startDate || '2026-12-01').slice(0, 10),
        endDate: String(body.endDate || '2026-12-31').slice(0, 10),
        accounts: body.accounts.slice(0, 100) as Account[],
        entries: Array.isArray(body.entries)
          ? (body.entries.slice(0, 100) as JournalEntry[])
          : [],
      };
      store.periods.unshift(newPeriod);
      writeStore(store);
      res.status(201).json({ period: newPeriod });
    }
  );

  app.patch(
    '/api/periods/:periodId',
    requireAuth,
    requireRole(['admin', 'akuntan']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      const target = store.periods.find((p) => p.id === req.params.periodId);
      if (!target) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      if (target.status === 'ditutup' && req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Periode yang sudah ditutup hanya dapat diubah oleh Admin.' });
        return;
      }
      if (typeof req.body?.companyName === 'string') {
        target.companyName = req.body.companyName.trim().slice(0, 120) || target.companyName;
      }
      if (typeof req.body?.businessType === 'string') {
        target.businessType = req.body.businessType.trim().slice(0, 120) || target.businessType;
      }
      if (typeof req.body?.periodLabel === 'string') {
        target.periodLabel = req.body.periodLabel.trim().slice(0, 60) || target.periodLabel;
      }
      const rename = req.body?.renamedAccountCode as
        | { oldCode?: string; newCode?: string }
        | undefined;
      if (
        rename &&
        typeof rename.oldCode === 'string' &&
        typeof rename.newCode === 'string' &&
        rename.oldCode !== rename.newCode
      ) {
        const oldCode = rename.oldCode.trim().slice(0, 20);
        const newCode = rename.newCode.trim().slice(0, 20);
        if (oldCode && newCode) {
          target.entries = target.entries.map((entry) => ({
            ...entry,
            lines: entry.lines.map((line) =>
              line.accountCode === oldCode ? { ...line, accountCode: newCode } : line
            ),
          }));
        }
      }
      if (Array.isArray(req.body?.accounts)) {
        const nextAccounts = (req.body.accounts as Account[]).slice(0, 100);
        const nextCodeSet = new Set(nextAccounts.map((a) => String(a.code)));
        const missingUsedCode = target.entries
          .flatMap((e) => e.lines)
          .find((l) => !nextCodeSet.has(l.accountCode));
        if (missingUsedCode) {
          res.status(400).json({
            error: `Akun ${missingUsedCode.accountCode} masih digunakan pada entri jurnal dan tidak dapat dihapus.`,
          });
          return;
        }
        target.accounts = nextAccounts;
      }
      writeStore(store);
      res.json({ period: target });
    }
  );

  app.post(
    '/api/periods/:periodId/entries',
    requireAuth,
    requireRole(['admin', 'akuntan']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      const target = store.periods.find((p) => p.id === req.params.periodId);
      if (!target) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      if (target.status === 'ditutup' && req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Periode telah ditutup buku.' });
        return;
      }

      const entry = req.body as JournalEntry;
      if (!entry?.description || !Array.isArray(entry.lines) || entry.lines.length < 2) {
        res.status(400).json({ error: 'Entri jurnal tidak valid.' });
        return;
      }
      const hasInvalidAmount = entry.lines.some((l) => {
        const d = Number(l?.debit ?? 0);
        const c = Number(l?.credit ?? 0);
        return !Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0;
      });
      if (hasInvalidAmount) {
        res.status(400).json({ error: 'Nominal Debit dan Kredit harus berupa angka positif yang valid.' });
        return;
      }
      const totalD = entry.lines.reduce((s, l) => s + Number(l.debit || 0), 0);
      const totalC = entry.lines.reduce((s, l) => s + Number(l.credit || 0), 0);
      if (Math.abs(totalD - totalC) > 0.01 || totalD <= 0) {
        res.status(400).json({ error: 'Total Debit dan Kredit harus seimbang.' });
        return;
      }

      const created: JournalEntry = {
        id: `entry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: String(entry.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        ref: String(entry.ref || 'JU').slice(0, 32),
        description: String(entry.description).trim().slice(0, 300),
        type: entry.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
        lines: entry.lines.slice(0, 20).map((l, i) => ({
          id: String(l.id || `line_${Date.now()}_${i}`),
          accountCode: String(l.accountCode || ''),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        })),
      };
      target.entries.push(created);
      writeStore(store);
      res.status(201).json({ entry: created });
    }
  );

  app.patch(
    '/api/periods/:periodId/entries/:entryId',
    requireAuth,
    requireRole(['admin', 'akuntan']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      const target = store.periods.find((p) => p.id === req.params.periodId);
      if (!target) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      if (target.status === 'ditutup' && req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Periode telah ditutup buku.' });
        return;
      }
      const idx = target.entries.findIndex((e) => e.id === req.params.entryId);
      if (idx === -1) {
        res.status(404).json({ error: 'Entri jurnal tidak ditemukan.' });
        return;
      }

      const entry = req.body as JournalEntry;
      if (!entry?.description || !Array.isArray(entry.lines) || entry.lines.length < 2) {
        res.status(400).json({ error: 'Entri jurnal tidak valid.' });
        return;
      }
      const hasInvalidAmount = entry.lines.some((l) => {
        const d = Number(l?.debit ?? 0);
        const c = Number(l?.credit ?? 0);
        return !Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0;
      });
      if (hasInvalidAmount) {
        res.status(400).json({ error: 'Nominal Debit dan Kredit harus berupa angka positif yang valid.' });
        return;
      }
      const totalD = entry.lines.reduce((s, l) => s + Number(l.debit || 0), 0);
      const totalC = entry.lines.reduce((s, l) => s + Number(l.credit || 0), 0);
      if (Math.abs(totalD - totalC) > 0.01 || totalD <= 0) {
        res.status(400).json({ error: 'Total Debit dan Kredit harus seimbang.' });
        return;
      }

      const updated: JournalEntry = {
        id: target.entries[idx].id,
        date: String(entry.date || target.entries[idx].date).slice(0, 10),
        ref: String(entry.ref || target.entries[idx].ref).slice(0, 32),
        description: String(entry.description).trim().slice(0, 300),
        type: entry.type === 'PENYESUAIAN' ? 'PENYESUAIAN' : 'UMUM',
        lines: entry.lines.slice(0, 20).map((l, i) => ({
          id: String(l.id || `line_${Date.now()}_${i}`),
          accountCode: String(l.accountCode || ''),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        })),
      };
      target.entries[idx] = updated;
      writeStore(store);
      res.json({ entry: updated });
    }
  );

  app.delete(
    '/api/periods/:periodId/entries/:entryId',
    requireAuth,
    requireRole(['admin', 'akuntan']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      const target = store.periods.find((p) => p.id === req.params.periodId);
      if (!target) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      if (target.status === 'ditutup' && req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Periode telah ditutup buku.' });
        return;
      }
      target.entries = target.entries.filter((e) => e.id !== req.params.entryId);
      writeStore(store);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/periods/:periodId/close',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      const target = store.periods.find((p) => p.id === req.params.periodId);
      if (!target) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      const nextLabel = String(req.body?.nextLabel || '').trim().slice(0, 60);
      const nextAccounts = Array.isArray(req.body?.nextAccounts)
        ? (req.body.nextAccounts.slice(0, 100) as Account[])
        : target.accounts;
      if (!nextLabel) {
        res.status(400).json({ error: 'Label periode baru wajib diisi.' });
        return;
      }

      target.status = 'ditutup';
      const nextPeriod: CompanyPeriod = {
        id: `period_${Date.now()}`,
        ownerId: req.authUser!.uid,
        status: 'aktif',
        companyName: target.companyName,
        businessType: target.businessType,
        periodLabel: nextLabel,
        startDate: target.startDate,
        endDate: target.endDate,
        accounts: nextAccounts,
        entries: [],
      };
      store.periods.unshift(nextPeriod);
      writeStore(store);
      res.status(201).json({ closedPeriodId: target.id, nextPeriod });
    }
  );

  // --- Vite Middleware (Dev) or Static Dist (Prod) ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
