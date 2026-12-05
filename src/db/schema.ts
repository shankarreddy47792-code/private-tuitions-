import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  name: text('name').notNull(),
  phone: text('phone'),
  country: text('country'),
  city: text('city'),
  ageGroup: text('age_group'),
  photoUrl: text('photo_url'),
  role: text('role').notNull().default('student'),
  referralCode: text('referral_code').notNull().unique(),
  referredByUserId: integer('referred_by_user_id'),
  walletBalanceInr: integer('wallet_balance_inr').notNull().default(0),
  totalEarnedInr: integer('total_earned_inr').notNull().default(0),
  studentCategory: text('student_category'),
  studentFeePaid: boolean('student_fee_paid').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  groupName: text('group_name').notNull(),
  description: text('description').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const trainers = pgTable('trainers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  categorySlug: text('category_slug').notNull(),
  experienceYears: integer('experience_years').notNull().default(1),
  qualifications: text('qualifications').notNull(),
  hourlyRateInr: integer('hourly_rate_inr').notNull(),
  bio: text('bio').notNull(),
  idDocumentName: text('id_document_name'),
  idDocumentData: text('id_document_data'),
  availabilitySlots: text('availability_slots').notNull().default('[]'),
  feePaid: boolean('fee_paid').notNull().default(false),
  approvalStatus: text('approval_status').notNull().default('pending_payment'),
  rejectionReason: text('rejection_reason'),
  totalEarningsInr: integer('total_earnings_inr').notNull().default(0),
  rating: text('rating').notNull().default('4.9'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  studentUserId: integer('student_user_id')
    .references(() => users.id)
    .notNull(),
  trainerId: integer('trainer_id')
    .references(() => trainers.id)
    .notNull(),
  categorySlug: text('category_slug').notNull(),
  scheduledDate: text('scheduled_date').notNull(),
  timeSlot: text('time_slot').notNull(),
  hours: integer('hours').notNull().default(1),
  amountInr: integer('amount_inr').notNull(),
  currency: text('currency').notNull().default('INR'),
  convertedAmount: text('converted_amount').notNull(),
  notes: text('notes'),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const ebooks = pgTable('ebooks', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  pages: integer('pages').notNull().default(140),
  priceInr: integer('price_inr').notNull(),
  accentColor: text('accent_color').notNull().default('#1E3A8A'),
  chaptersJson: text('chapters_json').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  purpose: text('purpose').notNull(),
  referenceId: text('reference_id'),
  gateway: text('gateway').notNull(),
  gatewaySessionId: text('gateway_session_id').notNull().unique(),
  amountInr: integer('amount_inr').notNull(),
  currency: text('currency').notNull(),
  convertedAmount: text('converted_amount').notNull(),
  status: text('status').notNull().default('pending'),
  receiptNumber: text('receipt_number').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const userEbooks = pgTable('user_ebooks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id)
    .notNull(),
  paymentId: integer('payment_id').references(() => payments.id),
  purchasedAt: timestamp('purchased_at').defaultNow(),
});

export const referralCommissions = pgTable('referral_commissions', {
  id: serial('id').primaryKey(),
  referrerUserId: integer('referrer_user_id')
    .references(() => users.id)
    .notNull(),
  referredUserId: integer('referred_user_id')
    .references(() => users.id)
    .notNull(),
  paymentId: integer('payment_id')
    .references(() => payments.id)
    .notNull()
    .unique(),
  referredRole: text('referred_role').notNull(),
  baseFeeInr: integer('base_fee_inr').notNull(),
  commissionInr: integer('commission_inr').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const payoutRequests = pgTable('payout_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  amountInr: integer('amount_inr').notNull(),
  method: text('method').notNull(),
  accountDetails: text('account_details').notNull(),
  status: text('status').notNull().default('pending'),
  adminNote: text('admin_note'),
  createdAt: timestamp('created_at').defaultNow(),
  processedAt: timestamp('processed_at'),
});

export const chatThreads = pgTable('chat_threads', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  visitorName: text('visitor_name').notNull(),
  visitorEmail: text('visitor_email').notNull(),
  status: text('status').notNull().default('open'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  threadId: integer('thread_id')
    .references(() => chatThreads.id)
    .notNull(),
  senderRole: text('sender_role').notNull(),
  senderName: text('sender_name').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  template: text('template').notNull(),
  bodySummary: text('body_summary').notNull(),
  deliveryMode: text('delivery_mode').notNull().default('recorded'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const pageViews = pgTable('page_views', {
  id: serial('id').primaryKey(),
  pageKey: text('page_key').notNull().unique(),
  viewCount: integer('view_count').notNull().default(0),
  lastViewedAt: timestamp('last_viewed_at').defaultNow(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  trainerProfile: one(trainers, {
    fields: [users.id],
    references: [trainers.userId],
  }),
  payments: many(payments),
  userEbooks: many(userEbooks),
  payoutRequests: many(payoutRequests),
}));

export const trainersRelations = relations(trainers, ({ one, many }) => ({
  user: one(users, {
    fields: [trainers.userId],
    references: [users.id],
  }),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  student: one(users, {
    fields: [bookings.studentUserId],
    references: [users.id],
  }),
  trainer: one(trainers, {
    fields: [bookings.trainerId],
    references: [trainers.id],
  }),
}));

export const userEbooksRelations = relations(userEbooks, ({ one }) => ({
  user: one(users, {
    fields: [userEbooks.userId],
    references: [users.id],
  }),
  ebook: one(ebooks, {
    fields: [userEbooks.ebookId],
    references: [ebooks.id],
  }),
}));

export const chatThreadsRelations = relations(chatThreads, ({ many }) => ({
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  thread: one(chatThreads, {
    fields: [chatMessages.threadId],
    references: [chatThreads.id],
  }),
}));
