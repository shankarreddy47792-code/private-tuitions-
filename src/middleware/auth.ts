import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const ADMIN_EMAIL = 'shankarreddy47792@gmail.com';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  country: string | null;
  city: string | null;
  ageGroup: string | null;
  photoUrl: string | null;
  role: string;
  referralCode: string;
  referredByUserId: number | null;
  walletBalanceInr: number;
  totalEarnedInr: number;
  studentCategory: string | null;
  studentFeePaid: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserRecord;
}

export function generateReferralCode(seedName: string): string {
  const clean = seedName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'USER';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PT-${clean}${rand}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  exp: number;
}

export function signJwt(payload: Omit<JwtPayload, 'exp'>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const fullPayload: JwtPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const body = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as JwtPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function resolveEffectiveRole(email: string, storedRole?: string): string {
  if (email.trim().toLowerCase() === ADMIN_EMAIL) {
    return 'admin';
  }
  if (storedRole === 'trainer' || storedRole === 'student') {
    return storedRole;
  }
  return 'student';
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  photoUrl?: string | null;
  referredByCode?: string;
}): Promise<AuthUserRecord> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail.length > 0) {
    const existing = existingByEmail[0];
    const effectiveRole = resolveEffectiveRole(normalizedEmail, existing.role);
    const [updated] = await db
      .update(users)
      .set({
        uid: params.uid,
        role: effectiveRole,
        photoUrl: existing.photoUrl || params.photoUrl || null,
      })
      .where(eq(users.id, existing.id))
      .returning();
    return sanitizeUser(updated);
  }

  let referredByUserId: number | null = null;
  if (params.referredByCode) {
    const refRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.referralCode, params.referredByCode.trim().toUpperCase()))
      .limit(1);
    if (refRows.length > 0) {
      referredByUserId = refRows[0].id;
    }
  }

  const displayName = params.name?.trim() || normalizedEmail.split('@')[0];
  const role = resolveEffectiveRole(normalizedEmail, 'student');
  const referralCode = generateReferralCode(displayName);

  const [created] = await db
    .insert(users)
    .values({
      uid: params.uid,
      email: normalizedEmail,
      name: displayName,
      photoUrl: params.photoUrl || null,
      role,
      referralCode,
      referredByUserId,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        role,
      },
    })
    .returning();

  return sanitizeUser(created);
}

export function sanitizeUser(row: typeof users.$inferSelect): AuthUserRecord {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    phone: row.phone,
    country: row.country,
    city: row.city,
    ageGroup: row.ageGroup,
    photoUrl: row.photoUrl,
    role: resolveEffectiveRole(row.email, row.role),
    referralCode: row.referralCode,
    referredByUserId: row.referredByUserId,
    walletBalanceInr: row.walletBalanceInr,
    totalEarnedInr: row.totalEarnedInr,
    studentCategory: row.studentCategory,
    studentFeePaid: row.studentFeePaid,
  };
}

async function authenticateBearer(authHeader?: string): Promise<AuthUserRecord | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const localPayload = verifyJwt(token);
  if (localPayload) {
    const rows = await db.select().from(users).where(eq(users.uid, localPayload.sub)).limit(1);
    if (rows.length === 0) return null;
    return sanitizeUser(rows[0]);
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) return null;
    return await upsertFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name || decoded.email.split('@')[0],
      photoUrl: decoded.picture || null,
    });
  } catch {
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    const user = await authenticateBearer(req.headers.authorization);
    if (user) {
      req.authUser = user;
    }
  } catch {
    // ignore optional auth failure
  }
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await authenticateBearer(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth verification failed:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await authenticateBearer(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (user.email.toLowerCase() !== ADMIN_EMAIL || user.role !== 'admin') {
      return res.status(403).json({
        error: `Admin access restricted exclusively to ${ADMIN_EMAIL}.`,
      });
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Admin verification failed:', err);
    return res.status(403).json({ error: 'Admin verification failed.' });
  }
};
