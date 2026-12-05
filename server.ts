import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import Stripe from 'stripe';
import { db } from './src/db/index.ts';
import {
  bookings,
  categories,
  chatMessages,
  chatThreads,
  ebooks,
  emailLogs,
  pageViews,
  payments,
  payoutRequests,
  referralCommissions,
  trainers,
  userEbooks,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  ADMIN_EMAIL,
  type AuthRequest,
  generateReferralCode,
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  resolveEffectiveRole,
  sanitizeUser,
  signJwt,
  upsertFirebaseUser,
  verifyPassword,
} from './src/middleware/auth.ts';
import { sendTransactionalEmail } from './src/services/email.ts';
import { generateWatermarkedEbookPdf } from './src/services/pdf.ts';
import { convertFromInr, getExchangeRates, SUPPORTED_CURRENCIES } from './src/services/rates.ts';

const PORT = Number(process.env.PORT || 3000);
const STUDENT_ADVANCE_INR = 5000;
const TRAINER_JOINING_INR = 4000;

const stripeClient = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

async function finalizeSuccessfulPayment(paymentId: number) {
  return await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!payment) {
      throw new Error('Payment record not found');
    }

    const alreadySucceeded = payment.status === 'succeeded';
    if (!alreadySucceeded) {
      await tx
        .update(payments)
        .set({ status: 'succeeded' })
        .where(eq(payments.id, payment.id));
    }

    const [payer] = await tx.select().from(users).where(eq(users.id, payment.userId)).limit(1);
    if (!payer) {
      throw new Error('User record not found');
    }

    if (payment.purpose === 'student_registration') {
      await tx
        .update(users)
        .set({ studentFeePaid: true })
        .where(eq(users.id, payer.id));
    } else if (payment.purpose === 'trainer_joining') {
      await tx
        .update(trainers)
        .set({
          feePaid: true,
          approvalStatus: 'pending_approval',
        })
        .where(eq(trainers.userId, payer.id));
    } else if (payment.purpose === 'ebook_purchase' && payment.referenceId) {
      const ebookId = Number(payment.referenceId);
      if (Number.isFinite(ebookId)) {
        const existingOwnership = await tx
          .select()
          .from(userEbooks)
          .where(and(eq(userEbooks.userId, payer.id), eq(userEbooks.ebookId, ebookId)))
          .limit(1);
        if (existingOwnership.length === 0) {
          await tx.insert(userEbooks).values({
            userId: payer.id,
            ebookId,
            paymentId: payment.id,
          });
        }
      }
    }

    // Refer and Earn 60% on student registration or trainer joining fee
    let referralAwardedInr = 0;
    let referrerEmail: string | null = null;
    if (
      !alreadySucceeded &&
      payer.referredByUserId &&
      payer.referredByUserId !== payer.id &&
      (payment.purpose === 'student_registration' || payment.purpose === 'trainer_joining')
    ) {
      const commissionInr = Math.round(payment.amountInr * 0.6);
      const insertedCommission = await tx
        .insert(referralCommissions)
        .values({
          referrerUserId: payer.referredByUserId,
          referredUserId: payer.id,
          paymentId: payment.id,
          referredRole: payment.purpose === 'student_registration' ? 'student' : 'trainer',
          baseFeeInr: payment.amountInr,
          commissionInr,
        })
        .onConflictDoNothing({ target: referralCommissions.paymentId })
        .returning();

      if (insertedCommission.length > 0) {
        const [referrer] = await tx
          .update(users)
          .set({
            walletBalanceInr: sql`${users.walletBalanceInr} + ${commissionInr}`,
            totalEarnedInr: sql`${users.totalEarnedInr} + ${commissionInr}`,
          })
          .where(eq(users.id, payer.referredByUserId))
          .returning();

        if (referrer) {
          referralAwardedInr = commissionInr;
          referrerEmail = referrer.email;
        }
      }
    }

    return {
      payment: { ...payment, status: 'succeeded' },
      payer,
      alreadySucceeded,
      referralAwardedInr,
      referrerEmail,
    };
  });
}

async function startServer() {
  const app = express();

  // Raw body parser exclusively for Stripe webhook signature verification
  app.post(
    '/api/payments/stripe-webhook',
    express.raw({ type: 'application/json' }),
    async (req: Request, res: Response) => {
      try {
        if (!stripeClient || !process.env.STRIPE_WEBHOOK_SECRET) {
          return res.status(400).json({ error: 'Stripe webhook secret not configured.' });
        }
        const sig = req.headers['stripe-signature'];
        if (typeof sig !== 'string') {
          return res.status(400).json({ error: 'Missing stripe-signature header.' });
        }
        const event = stripeClient.webhooks.constructEvent(
          req.body,
          sig,
          process.env.STRIPE_WEBHOOK_SECRET
        );
        if (event.type === 'checkout.session.completed') {
          const session = event.data.object as Stripe.Checkout.Session;
          const [paymentRow] = await db
            .select()
            .from(payments)
            .where(eq(payments.gatewaySessionId, session.id))
            .limit(1);
          if (paymentRow) {
            const finalized = await finalizeSuccessfulPayment(paymentRow.id);
            if (!finalized.alreadySucceeded) {
              await sendTransactionalEmail({
                to: finalized.payer.email,
                subject: `Payment Receipt ${finalized.payment.receiptNumber} — PrivateTuitions`,
                template: 'payment_receipt',
                text: `Confirmed ${finalized.payment.purpose.replace('_', ' ')} payment of ${finalized.payment.convertedAmount} (₹${finalized.payment.amountInr} INR). Receipt #${finalized.payment.receiptNumber}.`,
              });
            }
          }
        }
        res.json({ received: true });
      } catch (err) {
        console.error('Stripe webhook error:', err);
        res.status(400).json({ error: 'Webhook signature verification failed.' });
      }
    }
  );

  app.use(express.json({ limit: '6mb' }));

  // Razorpay webhook with HMAC SHA256 signature verification
  app.post('/api/payments/razorpay-webhook', async (req: Request, res: Response) => {
    try {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      const sig = req.headers['x-razorpay-signature'];
      if (!secret || typeof sig !== 'string') {
        return res.status(400).json({ error: 'Razorpay webhook verification missing.' });
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(req.body))
        .digest('hex');
      if (sig !== expected) {
        return res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
      }
      const orderId = req.body?.payload?.payment?.entity?.order_id;
      if (typeof orderId === 'string') {
        const [paymentRow] = await db
          .select()
          .from(payments)
          .where(eq(payments.gatewaySessionId, orderId))
          .limit(1);
        if (paymentRow) {
          await finalizeSuccessfulPayment(paymentRow.id);
        }
      }
      res.json({ received: true });
    } catch (err) {
      console.error('Razorpay webhook error:', err);
      res.status(400).json({ error: 'Webhook processing failed.' });
    }
  });

  // Currency rates endpoint
  app.get('/api/rates', async (_req: Request, res: Response) => {
    try {
      const data = await getExchangeRates();
      res.json({
        ...data,
        currencies: SUPPORTED_CURRENCIES,
        fees: {
          studentAdvanceInr: STUDENT_ADVANCE_INR,
          trainerJoiningInr: TRAINER_JOINING_INR,
        },
      });
    } catch (err) {
      console.error('Rates fetch error:', err);
      res.status(500).json({ error: 'Unable to load exchange rates.' });
    }
  });

  // Page view analytics tracking
  const TRACKED_PAGE_KEYS = new Set(['home', 'register', 'ebooks', 'referrals', 'dashboard', 'admin']);
  app.post('/api/analytics/view', async (req: Request, res: Response) => {
    try {
      const rawKey = typeof req.body?.pageKey === 'string' ? req.body.pageKey.trim().toLowerCase() : 'home';
      const pageKey = TRACKED_PAGE_KEYS.has(rawKey) ? rawKey : 'home';
      await db
        .insert(pageViews)
        .values({ pageKey, viewCount: 1, lastViewedAt: new Date() })
        .onConflictDoUpdate({
          target: pageViews.pageKey,
          set: {
            viewCount: sql`${pageViews.viewCount} + 1`,
            lastViewedAt: new Date(),
          },
        });
      res.json({ ok: true });
    } catch (err) {
      console.error('Page view track error:', err);
      res.status(500).json({ error: 'Unable to record page view.' });
    }
  });

  // Auth: Email + Password Registration
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { name, email, password, role, referralCode } = req.body as {
        name?: string;
        email?: string;
        password?: string;
        role?: string;
        referralCode?: string;
      };

      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanName = (name || '').trim();
      if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Please provide a valid full name and email address.' });
      }
      if (!password || password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const existing = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      }

      let referredByUserId: number | null = null;
      if (referralCode && referralCode.trim()) {
        const refRows = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.referralCode, referralCode.trim().toUpperCase()))
          .limit(1);
        if (refRows.length > 0) {
          referredByUserId = refRows[0].id;
        }
      }

      const requestedRole = role === 'trainer' ? 'trainer' : 'student';
      const effectiveRole = resolveEffectiveRole(cleanEmail, requestedRole);
      const uid = `email_${crypto.randomUUID()}`;
      const myReferralCode = generateReferralCode(cleanName);

      const [created] = await db
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          passwordHash: hashPassword(password),
          name: cleanName,
          role: effectiveRole,
          referralCode: myReferralCode,
          referredByUserId,
        })
        .returning();

      const sanitized = sanitizeUser(created);
      const token = signJwt({ sub: sanitized.uid, email: sanitized.email, role: sanitized.role });

      await sendTransactionalEmail({
        to: sanitized.email,
        subject: 'Welcome to PrivateTuitions',
        template: 'welcome',
        text: `Welcome ${sanitized.name}! Your unique referral code is ${sanitized.referralCode}. Share it to earn 60% when referred students or trainers complete registration.`,
      });

      res.status(201).json({ token, user: sanitized });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  // Auth: Email + Password Login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { email, password } = req.body as { email?: string; password?: string };
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const [found] = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);

      if (!found || !found.passwordHash || !verifyPassword(password, found.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const sanitized = sanitizeUser(found);
      const token = signJwt({ sub: sanitized.uid, email: sanitized.email, role: sanitized.role });
      res.json({ token, user: sanitized });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Sign in failed. Please try again.' });
    }
  });

  // Auth: Google Sign-In Session Exchange (Firebase ID Token)
  app.post('/api/auth/google', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing Google sign-in token.' });
      }
      const idToken = authHeader.slice(7).trim();
      const decoded = await (await import('./src/lib/firebase-admin.ts')).adminAuth.verifyIdToken(idToken);
      if (!decoded.email) {
        return res.status(400).json({ error: 'Google account email not available.' });
      }

      const { referralCode } = req.body as { referralCode?: string };
      const existingCheck = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, decoded.email.toLowerCase()))
        .limit(1);

      const user = await upsertFirebaseUser({
        uid: decoded.uid,
        email: decoded.email,
        name: decoded.name || decoded.email.split('@')[0],
        photoUrl: decoded.picture || null,
        referredByCode: referralCode,
      });

      if (existingCheck.length === 0) {
        await sendTransactionalEmail({
          to: user.email,
          subject: 'Welcome to PrivateTuitions',
          template: 'welcome',
          text: `Welcome ${user.name}! Your unique referral code is ${user.referralCode}. Share it to earn 60% on referred registrations.`,
        });
      }

      res.json({ user });
    } catch (err) {
      console.error('Google auth sync error:', err);
      res.status(401).json({ error: 'Google authentication could not be verified.' });
    }
  });

  // Auth: Current Profile & Dashboard Summary
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const [trainerRow] = await db
        .select()
        .from(trainers)
        .where(eq(trainers.userId, user.id))
        .limit(1);

      const ownedEbooks = await db
        .select({ ebookId: userEbooks.ebookId })
        .from(userEbooks)
        .where(eq(userEbooks.userId, user.id));

      const recentEmails = await db
        .select()
        .from(emailLogs)
        .where(eq(emailLogs.recipientEmail, user.email))
        .orderBy(desc(emailLogs.createdAt))
        .limit(10);

      res.json({
        user,
        trainerProfile: trainerRow || null,
        ownedEbookIds: ownedEbooks.map((e) => e.ebookId),
        recentEmails,
      });
    } catch (err) {
      console.error('Fetch me error:', err);
      res.status(500).json({ error: 'Unable to load account profile.' });
    }
  });

  // Categories
  app.get('/api/categories', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const includeInactive = req.query.all === 'true';
      const rows = includeInactive
        ? await db.select().from(categories).orderBy(categories.id)
        : await db.select().from(categories).where(eq(categories.active, true)).orderBy(categories.id);
      res.json({ categories: rows });
    } catch (err) {
      console.error('Categories error:', err);
      res.status(500).json({ error: 'Unable to load categories.' });
    }
  });

  // Verified Trainers Listing
  app.get('/api/trainers', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const conditions = [eq(trainers.approvalStatus, 'approved')];
      if (categorySlug && categorySlug !== 'all') {
        conditions.push(eq(trainers.categorySlug, categorySlug));
      }
      if (q) {
        const pattern = `%${q}%`;
        const searchCond = or(
          ilike(users.name, pattern),
          ilike(trainers.qualifications, pattern),
          ilike(trainers.bio, pattern),
          ilike(users.city, pattern),
          ilike(users.country, pattern)
        );
        if (searchCond) conditions.push(searchCond);
      }

      const rows = await db
        .select({
          id: trainers.id,
          userId: trainers.userId,
          name: users.name,
          country: users.country,
          city: users.city,
          photoUrl: users.photoUrl,
          categorySlug: trainers.categorySlug,
          experienceYears: trainers.experienceYears,
          qualifications: trainers.qualifications,
          hourlyRateInr: trainers.hourlyRateInr,
          bio: trainers.bio,
          availabilitySlots: trainers.availabilitySlots,
          rating: trainers.rating,
        })
        .from(trainers)
        .innerJoin(users, eq(trainers.userId, users.id))
        .where(and(...conditions))
        .orderBy(desc(trainers.id));

      res.json({ trainers: rows });
    } catch (err) {
      console.error('Trainers listing error:', err);
      res.status(500).json({ error: 'Unable to load verified trainers.' });
    }
  });

  // Student Registration Profile Save
  app.post('/api/students/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const { name, phone, country, city, ageGroup, photoUrl, studentCategory, referralCode } =
        req.body as {
          name?: string;
          phone?: string;
          country?: string;
          city?: string;
          ageGroup?: string;
          photoUrl?: string;
          studentCategory?: string;
          referralCode?: string;
        };

      if (!name?.trim() || !phone?.trim() || !country?.trim() || !city?.trim() || !ageGroup?.trim() || !studentCategory?.trim()) {
        return res.status(400).json({
          error: 'Name, phone, country, city, age group, and course category are required.',
        });
      }

      let referredByUserId = user.referredByUserId;
      if (!referredByUserId && referralCode?.trim()) {
        const refRows = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.referralCode, referralCode.trim().toUpperCase()))
          .limit(1);
        if (refRows.length > 0 && refRows[0].id !== user.id) {
          referredByUserId = refRows[0].id;
        }
      }

      const [updated] = await db
        .update(users)
        .set({
          name: name.trim(),
          phone: phone.trim(),
          country: country.trim(),
          city: city.trim(),
          ageGroup: ageGroup.trim(),
          photoUrl: photoUrl || user.photoUrl,
          studentCategory: studentCategory.trim(),
          referredByUserId,
          role: user.email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'student',
        })
        .where(eq(users.id, user.id))
        .returning();

      res.json({ user: sanitizeUser(updated) });
    } catch (err) {
      console.error('Student profile save error:', err);
      res.status(500).json({ error: 'Unable to save student registration details.' });
    }
  });

  // Trainer Registration Profile Save
  app.post('/api/trainers/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const {
        name,
        phone,
        country,
        city,
        photoUrl,
        categorySlug,
        experienceYears,
        qualifications,
        hourlyRateInr,
        bio,
        idDocumentName,
        idDocumentData,
        availabilitySlots,
        referralCode,
      } = req.body as {
        name?: string;
        phone?: string;
        country?: string;
        city?: string;
        photoUrl?: string;
        categorySlug?: string;
        experienceYears?: number;
        qualifications?: string;
        hourlyRateInr?: number;
        bio?: string;
        idDocumentName?: string;
        idDocumentData?: string;
        availabilitySlots?: string[];
        referralCode?: string;
      };

      if (
        !name?.trim() ||
        !phone?.trim() ||
        !categorySlug?.trim() ||
        !qualifications?.trim() ||
        !bio?.trim() ||
        !hourlyRateInr ||
        hourlyRateInr < 200
      ) {
        return res.status(400).json({
          error: 'Please fill out all trainer profile fields and set a valid hourly rate (minimum ₹200 INR).',
        });
      }

      let referredByUserId = user.referredByUserId;
      if (!referredByUserId && referralCode?.trim()) {
        const refRows = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.referralCode, referralCode.trim().toUpperCase()))
          .limit(1);
        if (refRows.length > 0 && refRows[0].id !== user.id) {
          referredByUserId = refRows[0].id;
        }
      }

      const [updatedUser] = await db
        .update(users)
        .set({
          name: name.trim(),
          phone: phone.trim(),
          country: country?.trim() || user.country,
          city: city?.trim() || user.city,
          photoUrl: photoUrl || user.photoUrl,
          referredByUserId,
          role: user.email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'trainer',
        })
        .where(eq(users.id, user.id))
        .returning();

      const slotsJson = JSON.stringify(
        Array.isArray(availabilitySlots) && availabilitySlots.length > 0
          ? availabilitySlots
          : ['Mon 18:00', 'Wed 18:00', 'Sat 10:00']
      );

      const existingTrainer = await db
        .select()
        .from(trainers)
        .where(eq(trainers.userId, user.id))
        .limit(1);

      let trainerRecord;
      if (existingTrainer.length > 0) {
        const current = existingTrainer[0];
        const nextStatus =
          current.approvalStatus === 'approved'
            ? 'approved'
            : current.feePaid
            ? 'pending_approval'
            : 'pending_payment';
        const [updatedTrainer] = await db
          .update(trainers)
          .set({
            categorySlug: categorySlug.trim(),
            experienceYears: Math.max(0, Number(experienceYears) || 1),
            qualifications: qualifications.trim(),
            hourlyRateInr: Math.round(Number(hourlyRateInr)),
            bio: bio.trim(),
            idDocumentName: idDocumentName || current.idDocumentName,
            idDocumentData: idDocumentData || current.idDocumentData,
            availabilitySlots: slotsJson,
            approvalStatus: nextStatus,
          })
          .where(eq(trainers.userId, user.id))
          .returning();
        trainerRecord = updatedTrainer;
      } else {
        const [createdTrainer] = await db
          .insert(trainers)
          .values({
            userId: user.id,
            categorySlug: categorySlug.trim(),
            experienceYears: Math.max(0, Number(experienceYears) || 1),
            qualifications: qualifications.trim(),
            hourlyRateInr: Math.round(Number(hourlyRateInr)),
            bio: bio.trim(),
            idDocumentName: idDocumentName || 'id-verification-uploaded',
            idDocumentData: idDocumentData || null,
            availabilitySlots: slotsJson,
            feePaid: false,
            approvalStatus: 'pending_payment',
          })
          .returning();
        trainerRecord = createdTrainer;
      }

      res.json({ user: sanitizeUser(updatedUser), trainerProfile: trainerRecord });
    } catch (err) {
      console.error('Trainer profile error:', err);
      res.status(500).json({ error: 'Unable to save trainer application.' });
    }
  });

  // Trainer updates own availability & hourly rate
  app.patch('/api/trainers/availability', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const { availabilitySlots, hourlyRateInr } = req.body as {
        availabilitySlots?: string[];
        hourlyRateInr?: number;
      };
      const [existing] = await db
        .select()
        .from(trainers)
        .where(eq(trainers.userId, user.id))
        .limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'Trainer profile not found.' });
      }
      const [updated] = await db
        .update(trainers)
        .set({
          availabilitySlots: Array.isArray(availabilitySlots)
            ? JSON.stringify(availabilitySlots)
            : existing.availabilitySlots,
          hourlyRateInr:
            hourlyRateInr && hourlyRateInr >= 200
              ? Math.round(Number(hourlyRateInr))
              : existing.hourlyRateInr,
        })
        .where(eq(trainers.id, existing.id))
        .returning();

      res.json({ trainerProfile: updated });
    } catch (err) {
      console.error('Update availability error:', err);
      res.status(500).json({ error: 'Unable to update availability.' });
    }
  });

  // Bookings: Create session booking
  app.post('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (!user.studentFeePaid && user.role !== 'admin') {
        return res.status(403).json({
          error: 'Please complete your ₹5,000 student advance registration fee before booking sessions.',
        });
      }

      const { trainerId, scheduledDate, timeSlot, hours, currency, notes } = req.body as {
        trainerId?: number;
        scheduledDate?: string;
        timeSlot?: string;
        hours?: number;
        currency?: string;
        notes?: string;
      };

      if (!trainerId || !scheduledDate || !timeSlot) {
        return res.status(400).json({ error: 'Trainer, date, and time slot are required.' });
      }

      const [trainerRow] = await db
        .select()
        .from(trainers)
        .where(and(eq(trainers.id, Number(trainerId)), eq(trainers.approvalStatus, 'approved')))
        .limit(1);

      if (!trainerRow) {
        return res.status(404).json({ error: 'Selected trainer is not available.' });
      }

      const sessionHours = Math.max(1, Math.min(8, Number(hours) || 1));
      const amountInr = trainerRow.hourlyRateInr * sessionHours;
      const rateData = await getExchangeRates();
      const converted = convertFromInr(amountInr, currency || 'INR', rateData.rates);

      const [created] = await db
        .insert(bookings)
        .values({
          studentUserId: user.id,
          trainerId: trainerRow.id,
          categorySlug: trainerRow.categorySlug,
          scheduledDate,
          timeSlot,
          hours: sessionHours,
          amountInr,
          currency: converted.code,
          convertedAmount: converted.formatted,
          notes: notes?.trim() || null,
          status: 'pending',
        })
        .returning();

      res.status(201).json({ booking: created });
    } catch (err) {
      console.error('Booking create error:', err);
      res.status(500).json({ error: 'Unable to create booking.' });
    }
  });

  // Bookings: Get my student & trainer bookings
  app.get('/api/bookings/mine', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const studentRows = await db
        .select({
          id: bookings.id,
          trainerId: bookings.trainerId,
          trainerName: users.name,
          categorySlug: bookings.categorySlug,
          scheduledDate: bookings.scheduledDate,
          timeSlot: bookings.timeSlot,
          hours: bookings.hours,
          amountInr: bookings.amountInr,
          currency: bookings.currency,
          convertedAmount: bookings.convertedAmount,
          notes: bookings.notes,
          status: bookings.status,
          createdAt: bookings.createdAt,
        })
        .from(bookings)
        .innerJoin(trainers, eq(bookings.trainerId, trainers.id))
        .innerJoin(users, eq(trainers.userId, users.id))
        .where(eq(bookings.studentUserId, user.id))
        .orderBy(desc(bookings.createdAt));

      const [myTrainer] = await db
        .select()
        .from(trainers)
        .where(eq(trainers.userId, user.id))
        .limit(1);

      let trainerRows: Array<{
        id: number;
        studentName: string;
        studentEmail: string;
        categorySlug: string;
        scheduledDate: string;
        timeSlot: string;
        hours: number;
        amountInr: number;
        convertedAmount: string;
        notes: string | null;
        status: string;
        createdAt: Date | null;
      }> = [];

      if (myTrainer) {
        trainerRows = await db
          .select({
            id: bookings.id,
            studentName: users.name,
            studentEmail: users.email,
            categorySlug: bookings.categorySlug,
            scheduledDate: bookings.scheduledDate,
            timeSlot: bookings.timeSlot,
            hours: bookings.hours,
            amountInr: bookings.amountInr,
            convertedAmount: bookings.convertedAmount,
            notes: bookings.notes,
            status: bookings.status,
            createdAt: bookings.createdAt,
          })
          .from(bookings)
          .innerJoin(users, eq(bookings.studentUserId, users.id))
          .where(eq(bookings.trainerId, myTrainer.id))
          .orderBy(desc(bookings.createdAt));
      }

      res.json({ studentBookings: studentRows, trainerBookings: trainerRows });
    } catch (err) {
      console.error('Bookings mine error:', err);
      res.status(500).json({ error: 'Unable to fetch bookings.' });
    }
  });

  // Bookings: Trainer or Student updates status
  app.patch('/api/bookings/:id/status', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const bookingId = Number(req.params.id);
      const { status } = req.body as { status?: string };
      if (!['confirmed', 'completed', 'cancelled'].includes(status || '')) {
        return res.status(400).json({ error: 'Invalid booking status.' });
      }

      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found.' });
      }

      const [myTrainer] = await db
        .select()
        .from(trainers)
        .where(eq(trainers.userId, user.id))
        .limit(1);

      const isTrainerOwner = myTrainer && myTrainer.id === booking.trainerId;
      const isStudentOwner = booking.studentUserId === user.id;

      if (!isTrainerOwner && !isStudentOwner && user.role !== 'admin') {
        return res.status(403).json({ error: 'Not authorized to update this booking.' });
      }
      if (!isTrainerOwner && user.role !== 'admin' && status !== 'cancelled') {
        return res.status(403).json({ error: 'Only the trainer can confirm or complete sessions.' });
      }

      const [updated] = await db
        .update(bookings)
        .set({ status: status! })
        .where(eq(bookings.id, bookingId))
        .returning();

      if (status === 'completed' && booking.status !== 'completed') {
        await db
          .update(trainers)
          .set({
            totalEarningsInr: sql`${trainers.totalEarningsInr} + ${booking.amountInr}`,
          })
          .where(eq(trainers.id, booking.trainerId));
      }

      res.json({ booking: updated });
    } catch (err) {
      console.error('Booking status error:', err);
      res.status(500).json({ error: 'Unable to update booking status.' });
    }
  });

  // Ebooks Store Listing
  app.get('/api/ebooks', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const includeInactive = req.query.all === 'true';
      const rows = includeInactive
        ? await db.select().from(ebooks).orderBy(ebooks.id)
        : await db.select().from(ebooks).where(eq(ebooks.active, true)).orderBy(ebooks.id);
      res.json({ ebooks: rows });
    } catch (err) {
      console.error('Ebooks error:', err);
      res.status(500).json({ error: 'Unable to fetch ebooks.' });
    }
  });

  // My Purchased Ebook Library
  app.get('/api/ebooks/library', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const rows = await db
        .select({
          id: ebooks.id,
          slug: ebooks.slug,
          title: ebooks.title,
          author: ebooks.author,
          category: ebooks.category,
          description: ebooks.description,
          pages: ebooks.pages,
          priceInr: ebooks.priceInr,
          accentColor: ebooks.accentColor,
          purchasedAt: userEbooks.purchasedAt,
        })
        .from(userEbooks)
        .innerJoin(ebooks, eq(userEbooks.ebookId, ebooks.id))
        .where(eq(userEbooks.userId, user.id))
        .orderBy(desc(userEbooks.purchasedAt));
      res.json({ library: rows });
    } catch (err) {
      console.error('Library error:', err);
      res.status(500).json({ error: 'Unable to load ebook library.' });
    }
  });

  // Download Watermarked Ebook PDF
  app.get('/api/ebooks/:id/download', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const ebookId = Number(req.params.id);
      const [ebook] = await db.select().from(ebooks).where(eq(ebooks.id, ebookId)).limit(1);
      if (!ebook) {
        return res.status(404).json({ error: 'Ebook not found.' });
      }

      const [ownership] = await db
        .select()
        .from(userEbooks)
        .where(and(eq(userEbooks.userId, user.id), eq(userEbooks.ebookId, ebookId)))
        .limit(1);

      if (!ownership && user.role !== 'admin') {
        return res.status(403).json({ error: 'Purchase required before downloading this ebook.' });
      }

      let receiptNumber = `PT-LIB-${user.id}-${ebook.id}`;
      if (ownership?.paymentId) {
        const [pmt] = await db
          .select({ receiptNumber: payments.receiptNumber })
          .from(payments)
          .where(eq(payments.id, ownership.paymentId))
          .limit(1);
        if (pmt) receiptNumber = pmt.receiptNumber;
      }

      const pdfBuffer = await generateWatermarkedEbookPdf({
        title: ebook.title,
        author: ebook.author,
        category: ebook.category,
        description: ebook.description,
        chaptersJson: ebook.chaptersJson,
        buyerName: user.name,
        buyerEmail: user.email,
        receiptNumber,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${ebook.slug}-licensed.pdf"`);
      res.send(pdfBuffer);
    } catch (err) {
      console.error('PDF download error:', err);
      res.status(500).json({ error: 'Unable to generate watermarked PDF.' });
    }
  });

  // Payments: Create Checkout Session (Stripe or Razorpay)
  app.post('/api/payments/create-checkout', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const { purpose, gateway, currency, referenceId } = req.body as {
        purpose?: string;
        gateway?: string;
        currency?: string;
        referenceId?: string;
      };

      const selectedGateway = gateway === 'razorpay' ? 'razorpay' : 'stripe';
      let amountInr = 0;
      let itemTitle = '';

      if (purpose === 'student_registration') {
        amountInr = STUDENT_ADVANCE_INR;
        itemTitle = 'PrivateTuitions Student Registration Advance';
      } else if (purpose === 'trainer_joining') {
        amountInr = TRAINER_JOINING_INR;
        itemTitle = 'PrivateTuitions Trainer Verification & Joining Fee';
      } else if (purpose === 'ebook_purchase' && referenceId) {
        const [ebook] = await db
          .select()
          .from(ebooks)
          .where(and(eq(ebooks.id, Number(referenceId)), eq(ebooks.active, true)))
          .limit(1);
        if (!ebook) {
          return res.status(404).json({ error: 'Selected ebook was not found.' });
        }
        amountInr = ebook.priceInr;
        itemTitle = `Ebook: ${ebook.title}`;
      } else {
        return res.status(400).json({ error: 'Invalid payment purpose.' });
      }

      const rateData = await getExchangeRates();
      const converted = convertFromInr(amountInr, currency || 'INR', rateData.rates);
      const receiptNumber = `PT-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      let gatewaySessionId = `${selectedGateway}_sbx_${crypto.randomUUID()}`;
      let checkoutUrl: string | null = null;
      let mode: 'live' | 'sandbox' = 'sandbox';
      let razorpayKeyId: string | null = null;

      if (selectedGateway === 'stripe' && stripeClient) {
        const zeroDecimal = converted.code === 'JPY';
        const unitAmount = zeroDecimal
          ? Math.round(converted.numeric)
          : Math.round(converted.numeric * 100);
        const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
        const session = await stripeClient.checkout.sessions.create({
          mode: 'payment',
          customer_email: user.email,
          line_items: [
            {
              price_data: {
                currency: converted.code.toLowerCase(),
                unit_amount: Math.max(50, unitAmount),
                product_data: { name: itemTitle },
              },
              quantity: 1,
            },
          ],
          success_url: `${appUrl}?payment_session=${receiptNumber}`,
          cancel_url: `${appUrl}?payment_cancelled=1`,
        });
        gatewaySessionId = session.id;
        checkoutUrl = session.url;
        mode = 'live';
      } else if (
        selectedGateway === 'razorpay' &&
        process.env.RAZORPAY_KEY_ID &&
        process.env.RAZORPAY_KEY_SECRET
      ) {
        const rzpAmount = Math.round(converted.numeric * (converted.code === 'JPY' ? 1 : 100));
        const auth = Buffer.from(
          `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
        ).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.max(100, rzpAmount),
            currency: converted.code,
            receipt: receiptNumber,
          }),
        });
        if (rzpResp.ok) {
          const rzpOrder = (await rzpResp.json()) as { id: string };
          gatewaySessionId = rzpOrder.id;
          razorpayKeyId = process.env.RAZORPAY_KEY_ID;
          mode = 'live';
        }
      }

      const [paymentRow] = await db
        .insert(payments)
        .values({
          userId: user.id,
          purpose,
          referenceId: referenceId ? String(referenceId) : null,
          gateway: selectedGateway,
          gatewaySessionId,
          amountInr,
          currency: converted.code,
          convertedAmount: converted.formatted,
          status: 'pending',
          receiptNumber,
        })
        .returning();

      res.json({
        payment: paymentRow,
        itemTitle,
        amountInr,
        converted,
        gateway: selectedGateway,
        mode,
        checkoutUrl,
        razorpayKeyId,
      });
    } catch (err) {
      console.error('Create checkout error:', err);
      res.status(500).json({ error: 'Unable to initialize payment checkout.' });
    }
  });

  // Payments: Confirm / Complete Checkout
  app.post('/api/payments/confirm', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const { paymentId, razorpaySignature, razorpayPaymentId } = req.body as {
        paymentId?: number;
        razorpaySignature?: string;
        razorpayPaymentId?: string;
      };

      const [paymentRow] = await db
        .select()
        .from(payments)
        .where(and(eq(payments.id, Number(paymentId)), eq(payments.userId, user.id)))
        .limit(1);

      if (!paymentRow) {
        return res.status(404).json({ error: 'Payment session not found.' });
      }

      if (
        paymentRow.gateway === 'razorpay' &&
        !paymentRow.gatewaySessionId.includes('_sbx_') &&
        process.env.RAZORPAY_KEY_SECRET
      ) {
        const expected = crypto
          .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
          .update(`${paymentRow.gatewaySessionId}|${razorpayPaymentId || ''}`)
          .digest('hex');
        if (expected !== razorpaySignature) {
          return res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
        }
      }

      const result = await finalizeSuccessfulPayment(paymentRow.id);

      if (!result.alreadySucceeded) {
        await sendTransactionalEmail({
          to: result.payer.email,
          subject: `Payment Receipt ${result.payment.receiptNumber} — PrivateTuitions`,
          template: 'payment_receipt',
          text: `Thank you ${result.payer.name}. Your ${result.payment.gateway.toUpperCase()} payment of ${result.payment.convertedAmount} (₹${result.payment.amountInr} INR) for ${result.payment.purpose.replace('_', ' ')} is confirmed. Receipt #${result.payment.receiptNumber}.`,
        });

        if (result.referralAwardedInr > 0 && result.referrerEmail) {
          await sendTransactionalEmail({
            to: result.referrerEmail,
            subject: `You earned ₹${result.referralAwardedInr} (60% Referral Reward) — PrivateTuitions`,
            template: 'referral_earned',
            text: `Great news! ${result.payer.name} completed registration via your referral link. 60% commission (₹${result.referralAwardedInr} INR) has been credited to your Referral Wallet.`,
          });
        }
      }

      const [freshUser] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      res.json({
        payment: result.payment,
        user: sanitizeUser(freshUser),
        referralAwardedInr: result.referralAwardedInr,
      });
    } catch (err) {
      console.error('Payment confirm error:', err);
      res.status(500).json({ error: 'Payment confirmation failed.' });
    }
  });

  // User Payment Receipts
  app.get('/api/payments/mine', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const rows = await db
        .select()
        .from(payments)
        .where(eq(payments.userId, user.id))
        .orderBy(desc(payments.createdAt));
      res.json({ payments: rows });
    } catch (err) {
      console.error('Payments mine error:', err);
      res.status(500).json({ error: 'Unable to load payment history.' });
    }
  });

  // Referral Wallet & History
  app.get('/api/referrals/wallet', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const commissions = await db
        .select({
          id: referralCommissions.id,
          referredName: users.name,
          referredRole: referralCommissions.referredRole,
          baseFeeInr: referralCommissions.baseFeeInr,
          commissionInr: referralCommissions.commissionInr,
          createdAt: referralCommissions.createdAt,
        })
        .from(referralCommissions)
        .innerJoin(users, eq(referralCommissions.referredUserId, users.id))
        .where(eq(referralCommissions.referrerUserId, user.id))
        .orderBy(desc(referralCommissions.createdAt));

      const payouts = await db
        .select()
        .from(payoutRequests)
        .where(eq(payoutRequests.userId, user.id))
        .orderBy(desc(payoutRequests.createdAt));

      res.json({
        referralCode: user.referralCode,
        walletBalanceInr: user.walletBalanceInr,
        totalEarnedInr: user.totalEarnedInr,
        commissions,
        payouts,
      });
    } catch (err) {
      console.error('Referral wallet error:', err);
      res.status(500).json({ error: 'Unable to load referral wallet.' });
    }
  });

  // Request Referral Payout
  app.post('/api/referrals/payout', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const { amountInr, method, accountDetails } = req.body as {
        amountInr?: number;
        method?: string;
        accountDetails?: string;
      };

      const cleanAmount = Math.round(Number(amountInr) || 0);
      if (cleanAmount < 500) {
        return res.status(400).json({ error: 'Minimum payout withdrawal is ₹500 INR equivalent.' });
      }
      if (!['bank', 'upi', 'paypal'].includes(method || '') || !accountDetails?.trim()) {
        return res.status(400).json({ error: 'Valid payout method (Bank/UPI/PayPal) and account details required.' });
      }

      const payout = await db.transaction(async (tx) => {
        const [freshUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, user.id))
          .limit(1);

        if (!freshUser || freshUser.walletBalanceInr < cleanAmount) {
          throw new Error('Insufficient referral wallet balance.');
        }

        await tx
          .update(users)
          .set({ walletBalanceInr: sql`${users.walletBalanceInr} - ${cleanAmount}` })
          .where(eq(users.id, user.id));

        const [created] = await tx
          .insert(payoutRequests)
          .values({
            userId: user.id,
            amountInr: cleanAmount,
            method: method!,
            accountDetails: accountDetails.trim(),
            status: 'pending',
          })
          .returning();

        return created;
      });

      res.status(201).json({ payout });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to submit payout request.';
      res.status(400).json({ error: message });
    }
  });

  // Live Chat: Initialize / Fetch Session Messages
  app.post('/api/chat/session', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const { sessionKey, visitorName, visitorEmail } = req.body as {
        sessionKey?: string;
        visitorName?: string;
        visitorEmail?: string;
      };
      const cleanKey = (sessionKey || '').trim() || `chat_${crypto.randomUUID()}`;
      const user = req.authUser;

      let [thread] = await db
        .select()
        .from(chatThreads)
        .where(eq(chatThreads.sessionKey, cleanKey))
        .limit(1);

      if (!thread) {
        const name = user?.name || visitorName?.trim() || 'Marketplace Visitor';
        const email = user?.email || visitorEmail?.trim() || 'guest@privatetuitions.visitor';
        const [created] = await db
          .insert(chatThreads)
          .values({
            sessionKey: cleanKey,
            userId: user?.id || null,
            visitorName: name,
            visitorEmail: email,
            status: 'open',
          })
          .returning();
        thread = created;

        await db.insert(chatMessages).values({
          threadId: thread.id,
          senderRole: 'admin',
          senderName: 'PrivateTuitions Desk',
          message:
            'Welcome to PrivateTuitions. Ask us anything about student registration, trainer verification, currency pricing, or ebooks.',
        });
      }

      const msgs = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, thread.id))
        .orderBy(chatMessages.id);

      res.json({ thread, messages: msgs });
    } catch (err) {
      console.error('Chat session error:', err);
      res.status(500).json({ error: 'Unable to initialize live chat.' });
    }
  });

  app.get('/api/chat/messages', async (req: Request, res: Response) => {
    try {
      const sessionKey = typeof req.query.sessionKey === 'string' ? req.query.sessionKey : '';
      if (!sessionKey) {
        return res.json({ messages: [] });
      }
      const [thread] = await db
        .select()
        .from(chatThreads)
        .where(eq(chatThreads.sessionKey, sessionKey))
        .limit(1);
      if (!thread) {
        return res.json({ messages: [] });
      }
      const msgs = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, thread.id))
        .orderBy(chatMessages.id);
      res.json({ thread, messages: msgs });
    } catch (err) {
      console.error('Chat fetch error:', err);
      res.status(500).json({ error: 'Unable to fetch chat messages.' });
    }
  });

  app.post('/api/chat/message', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const { sessionKey, message, visitorName, visitorEmail } = req.body as {
        sessionKey?: string;
        message?: string;
        visitorName?: string;
        visitorEmail?: string;
      };
      if (!sessionKey || !message?.trim()) {
        return res.status(400).json({ error: 'Session key and message text are required.' });
      }

      let [thread] = await db
        .select()
        .from(chatThreads)
        .where(eq(chatThreads.sessionKey, sessionKey))
        .limit(1);

      const user = req.authUser;
      if (!thread) {
        const [created] = await db
          .insert(chatThreads)
          .values({
            sessionKey,
            userId: user?.id || null,
            visitorName: user?.name || visitorName?.trim() || 'Marketplace Visitor',
            visitorEmail: user?.email || visitorEmail?.trim() || 'guest@privatetuitions.visitor',
            status: 'open',
          })
          .returning();
        thread = created;
      } else if (visitorName?.trim() || visitorEmail?.trim() || user) {
        await db
          .update(chatThreads)
          .set({
            userId: user?.id || thread.userId,
            visitorName: user?.name || visitorName?.trim() || thread.visitorName,
            visitorEmail: user?.email || visitorEmail?.trim() || thread.visitorEmail,
            status: 'open',
            updatedAt: new Date(),
          })
          .where(eq(chatThreads.id, thread.id));
      }

      const [saved] = await db
        .insert(chatMessages)
        .values({
          threadId: thread.id,
          senderRole: user ? 'user' : 'visitor',
          senderName: user?.name || visitorName?.trim() || thread.visitorName,
          message: message.trim(),
        })
        .returning();

      res.status(201).json({ message: saved });
    } catch (err) {
      console.error('Chat send error:', err);
      res.status(500).json({ error: 'Unable to send chat message.' });
    }
  });

  // ============================================================================
  // ADMIN PANEL ROUTES (Restricted strictly to shankarreddy47792@gmail.com)
  // ============================================================================
  app.get('/api/admin/overview', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
      const allTrainers = await db
        .select({
          id: trainers.id,
          userId: trainers.userId,
          name: users.name,
          email: users.email,
          phone: users.phone,
          country: users.country,
          city: users.city,
          categorySlug: trainers.categorySlug,
          experienceYears: trainers.experienceYears,
          qualifications: trainers.qualifications,
          hourlyRateInr: trainers.hourlyRateInr,
          bio: trainers.bio,
          idDocumentName: trainers.idDocumentName,
          idDocumentData: trainers.idDocumentData,
          feePaid: trainers.feePaid,
          approvalStatus: trainers.approvalStatus,
          rejectionReason: trainers.rejectionReason,
          totalEarningsInr: trainers.totalEarningsInr,
          createdAt: trainers.createdAt,
        })
        .from(trainers)
        .innerJoin(users, eq(trainers.userId, users.id))
        .orderBy(desc(trainers.createdAt));

      const allPayments = await db
        .select({
          id: payments.id,
          userId: payments.userId,
          userName: users.name,
          userEmail: users.email,
          purpose: payments.purpose,
          gateway: payments.gateway,
          amountInr: payments.amountInr,
          currency: payments.currency,
          convertedAmount: payments.convertedAmount,
          status: payments.status,
          receiptNumber: payments.receiptNumber,
          createdAt: payments.createdAt,
        })
        .from(payments)
        .innerJoin(users, eq(payments.userId, users.id))
        .orderBy(desc(payments.createdAt));

      const allPayouts = await db
        .select({
          id: payoutRequests.id,
          userId: payoutRequests.userId,
          userName: users.name,
          userEmail: users.email,
          amountInr: payoutRequests.amountInr,
          method: payoutRequests.method,
          accountDetails: payoutRequests.accountDetails,
          status: payoutRequests.status,
          adminNote: payoutRequests.adminNote,
          createdAt: payoutRequests.createdAt,
        })
        .from(payoutRequests)
        .innerJoin(users, eq(payoutRequests.userId, users.id))
        .orderBy(desc(payoutRequests.createdAt));

      const allCategories = await db.select().from(categories).orderBy(categories.id);
      const allEbooks = await db.select().from(ebooks).orderBy(ebooks.id);
      const allEmails = await db.select().from(emailLogs).orderBy(desc(emailLogs.createdAt)).limit(40);
      const allCommissions = await db.select().from(referralCommissions);
      const allThreads = await db.select().from(chatThreads).orderBy(desc(chatThreads.updatedAt));
      const allMessages = await db.select().from(chatMessages).orderBy(chatMessages.id);
      const allPageViews = await db.select().from(pageViews).orderBy(desc(pageViews.viewCount));

      const registeredStudents = allUsers
        .filter((u) => u.role === 'student')
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          country: u.country,
          city: u.city,
          ageGroup: u.ageGroup,
          studentCategory: u.studentCategory,
          studentFeePaid: u.studentFeePaid,
          referralCode: u.referralCode,
          walletBalanceInr: u.walletBalanceInr,
          totalEarnedInr: u.totalEarnedInr,
          createdAt: u.createdAt,
        }));

      const totalStudents = registeredStudents.length;
      const approvedTrainers = allTrainers.filter((t) => t.approvalStatus === 'approved').length;
      const pendingTrainers = allTrainers.filter((t) => t.approvalStatus === 'pending_approval').length;
      const succeededPayments = allPayments.filter((p) => p.status === 'succeeded');
      const totalRevenueInr = succeededPayments.reduce((acc, p) => acc + p.amountInr, 0);
      const ebookSalesCount = succeededPayments.filter((p) => p.purpose === 'ebook_purchase').length;
      const totalReferralCommissionsInr = allCommissions.reduce((acc, c) => acc + c.commissionInr, 0);
      const totalPayoutsRequestedInr = allPayouts.reduce((acc, p) => acc + p.amountInr, 0);
      const totalPageViews = allPageViews.reduce((acc, pv) => acc + pv.viewCount, 0);

      res.json({
        adminEmail: ADMIN_EMAIL,
        stats: {
          totalStudents,
          approvedTrainers,
          pendingTrainers,
          totalRevenueInr,
          ebookSalesCount,
          totalReferralCommissionsInr,
          totalPayoutsRequestedInr,
          totalPageViews,
        },
        pageViews: allPageViews,
        students: registeredStudents,
        trainers: allTrainers,
        payments: allPayments,
        payouts: allPayouts,
        categories: allCategories,
        ebooks: allEbooks,
        emailLogs: allEmails,
        chatThreads: allThreads.map((thread) => ({
          ...thread,
          messages: allMessages.filter((m) => m.threadId === thread.id),
        })),
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Unable to load admin overview.' });
    }
  });

  app.post('/api/admin/trainers/:id/review', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const trainerId = Number(req.params.id);
      const { decision, reason } = req.body as { decision?: string; reason?: string };
      if (decision !== 'approved' && decision !== 'rejected') {
        return res.status(400).json({ error: 'Decision must be approved or rejected.' });
      }

      const [updated] = await db
        .update(trainers)
        .set({
          approvalStatus: decision,
          rejectionReason: decision === 'rejected' ? reason?.trim() || 'Verification documents require review.' : null,
        })
        .where(eq(trainers.id, trainerId))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Trainer not found.' });
      }

      const [trainerUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, updated.userId))
        .limit(1);

      if (trainerUser) {
        await sendTransactionalEmail({
          to: trainerUser.email,
          subject:
            decision === 'approved'
              ? 'Trainer Profile Approved — PrivateTuitions'
              : 'Trainer Verification Update — PrivateTuitions',
          template: 'trainer_status',
          text:
            decision === 'approved'
              ? `Congratulations ${trainerUser.name}! Your trainer verification is approved and your profile is now live in category listings.`
              : `Your trainer application status was updated to Rejected: ${updated.rejectionReason}`,
        });
      }

      res.json({ trainer: updated });
    } catch (err) {
      console.error('Admin trainer review error:', err);
      res.status(500).json({ error: 'Unable to review trainer.' });
    }
  });

  app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const { id, name, groupName, description, active } = req.body as {
        id?: number;
        name?: string;
        groupName?: string;
        description?: string;
        active?: boolean;
      };
      if (!name?.trim() || !groupName?.trim() || !description?.trim()) {
        return res.status(400).json({ error: 'Category name, group, and description are required.' });
      }
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      if (id) {
        const [updated] = await db
          .update(categories)
          .set({
            name: name.trim(),
            groupName: groupName.trim(),
            description: description.trim(),
            active: active ?? true,
          })
          .where(eq(categories.id, id))
          .returning();
        return res.json({ category: updated });
      }

      const [created] = await db
        .insert(categories)
        .values({
          slug,
          name: name.trim(),
          groupName: groupName.trim(),
          description: description.trim(),
          active: active ?? true,
        })
        .returning();
      res.status(201).json({ category: created });
    } catch (err) {
      console.error('Admin category save error:', err);
      res.status(500).json({ error: 'Unable to save category.' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.delete(categories).where(eq(categories.id, id));
      res.json({ deleted: true });
    } catch (err) {
      console.error('Admin category delete error:', err);
      res.status(500).json({ error: 'Unable to delete category.' });
    }
  });

  app.post('/api/admin/ebooks', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const { id, title, author, category, description, pages, priceInr, accentColor, active } =
        req.body as {
          id?: number;
          title?: string;
          author?: string;
          category?: string;
          description?: string;
          pages?: number;
          priceInr?: number;
          accentColor?: string;
          active?: boolean;
        };

      if (!title?.trim() || !author?.trim() || !category?.trim() || !description?.trim() || !priceInr) {
        return res.status(400).json({ error: 'Title, author, category, description, and INR price are required.' });
      }

      if (id) {
        const [updated] = await db
          .update(ebooks)
          .set({
            title: title.trim(),
            author: author.trim(),
            category: category.trim(),
            description: description.trim(),
            pages: Number(pages) || 140,
            priceInr: Math.round(Number(priceInr)),
            accentColor: accentColor || '#1E3A8A',
            active: active ?? true,
          })
          .where(eq(ebooks.id, id))
          .returning();
        return res.json({ ebook: updated });
      }

      const slug =
        title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') +
        '-' +
        crypto.randomBytes(2).toString('hex');

      const defaultChapters = JSON.stringify([
        {
          chapter: 'Chapter 1: Foundations & Principles',
          summary: `Core concepts introduced in ${title.trim()}.`,
          body: `${description.trim()}\n\nThis handbook provides structured exercises, measurable milestones, and practical checklists designed for immediate real-world execution.`,
        },
        {
          chapter: 'Chapter 2: Guided Practice Framework',
          summary: 'Step-by-step drills and progress checkpoints.',
          body: 'Apply these daily routines in focused 30-minute sessions and track weekly outcomes alongside your PrivateTuitions mentor.',
        },
      ]);

      const [created] = await db
        .insert(ebooks)
        .values({
          slug,
          title: title.trim(),
          author: author.trim(),
          category: category.trim(),
          description: description.trim(),
          pages: Number(pages) || 140,
          priceInr: Math.round(Number(priceInr)),
          accentColor: accentColor || '#1E3A8A',
          chaptersJson: defaultChapters,
          active: active ?? true,
        })
        .returning();

      res.status(201).json({ ebook: created });
    } catch (err) {
      console.error('Admin ebook save error:', err);
      res.status(500).json({ error: 'Unable to save ebook.' });
    }
  });

  app.delete('/api/admin/ebooks/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.update(ebooks).set({ active: false }).where(eq(ebooks.id, id));
      res.json({ removed: true });
    } catch (err) {
      console.error('Admin ebook delete error:', err);
      res.status(500).json({ error: 'Unable to remove ebook.' });
    }
  });

  app.post('/api/admin/payments/:id/refund', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const paymentId = Number(req.params.id);
      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.id, paymentId))
        .limit(1);
      if (!payment) {
        return res.status(404).json({ error: 'Payment not found.' });
      }
      if (payment.status !== 'succeeded') {
        return res.status(400).json({ error: 'Only succeeded payments can be refunded.' });
      }

      const [updated] = await db
        .update(payments)
        .set({ status: 'refunded' })
        .where(eq(payments.id, paymentId))
        .returning();

      const [payer] = await db.select().from(users).where(eq(users.id, payment.userId)).limit(1);
      if (payer) {
        await sendTransactionalEmail({
          to: payer.email,
          subject: `Refund Processed for ${payment.receiptNumber} — PrivateTuitions`,
          template: 'payment_receipt',
          text: `Your payment ${payment.receiptNumber} (${payment.convertedAmount}) has been refunded by PrivateTuitions Admin.`,
        });
      }

      res.json({ payment: updated });
    } catch (err) {
      console.error('Admin refund error:', err);
      res.status(500).json({ error: 'Unable to process refund.' });
    }
  });

  app.post('/api/admin/payouts/:id/review', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const payoutId = Number(req.params.id);
      const { status, adminNote } = req.body as { status?: string; adminNote?: string };
      if (!['approved', 'paid', 'rejected'].includes(status || '')) {
        return res.status(400).json({ error: 'Status must be approved, paid, or rejected.' });
      }

      const result = await db.transaction(async (tx) => {
        const [payout] = await tx
          .select()
          .from(payoutRequests)
          .where(eq(payoutRequests.id, payoutId))
          .limit(1);

        if (!payout) {
          throw new Error('Payout request not found.');
        }

        if (status === 'rejected' && payout.status !== 'rejected') {
          await tx
            .update(users)
            .set({ walletBalanceInr: sql`${users.walletBalanceInr} + ${payout.amountInr}` })
            .where(eq(users.id, payout.userId));
        }

        const [updated] = await tx
          .update(payoutRequests)
          .set({
            status: status!,
            adminNote: adminNote?.trim() || null,
            processedAt: new Date(),
          })
          .where(eq(payoutRequests.id, payoutId))
          .returning();

        const [targetUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, payout.userId))
          .limit(1);

        return { updated, targetUser };
      });

      if (result.targetUser) {
        await sendTransactionalEmail({
          to: result.targetUser.email,
          subject: `Referral Payout ${result.updated.status.toUpperCase()} — PrivateTuitions`,
          template: 'payout_update',
          text: `Your referral payout request of ₹${result.updated.amountInr} INR via ${result.updated.method.toUpperCase()} is now ${result.updated.status}.`,
        });
      }

      res.json({ payout: result.updated });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to review payout.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/admin/chats/:threadId/reply', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const threadId = Number(req.params.threadId);
      const { message } = req.body as { message?: string };
      if (!message?.trim()) {
        return res.status(400).json({ error: 'Reply message cannot be empty.' });
      }

      const [saved] = await db
        .insert(chatMessages)
        .values({
          threadId,
          senderRole: 'admin',
          senderName: 'Admin Support',
          message: message.trim(),
        })
        .returning();

      await db
        .update(chatThreads)
        .set({ updatedAt: new Date() })
        .where(eq(chatThreads.id, threadId));

      res.status(201).json({ message: saved });
    } catch (err) {
      console.error('Admin chat reply error:', err);
      res.status(500).json({ error: 'Unable to send admin reply.' });
    }
  });

  // Vite dev middleware OR production static files
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd =
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) &&
    fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PrivateTuitions server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PrivateTuitions server:', err);
  process.exit(1);
});
