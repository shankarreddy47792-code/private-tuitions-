export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  country: string | null;
  city: string | null;
  ageGroup: string | null;
  photoUrl: string | null;
  role: 'student' | 'trainer' | 'admin' | string;
  referralCode: string;
  referredByUserId: number | null;
  walletBalanceInr: number;
  totalEarnedInr: number;
  studentCategory: string | null;
  studentFeePaid: boolean;
}

export interface TrainerProfile {
  id: number;
  userId: number;
  categorySlug: string;
  experienceYears: number;
  qualifications: string;
  hourlyRateInr: number;
  bio: string;
  idDocumentName: string | null;
  idDocumentData: string | null;
  availabilitySlots: string;
  feePaid: boolean;
  approvalStatus: 'pending_payment' | 'pending_approval' | 'approved' | 'rejected' | string;
  rejectionReason: string | null;
  totalEarningsInr: number;
  rating: string;
}

export interface MarketplaceTrainer {
  id: number;
  userId: number;
  name: string;
  country: string | null;
  city: string | null;
  photoUrl: string | null;
  categorySlug: string;
  experienceYears: number;
  qualifications: string;
  hourlyRateInr: number;
  bio: string;
  availabilitySlots: string;
  rating: string;
}

export interface CategoryItem {
  id: number;
  slug: string;
  name: string;
  groupName: string;
  description: string;
  active: boolean;
}

export interface EbookItem {
  id: number;
  slug: string;
  title: string;
  author: string;
  category: string;
  description: string;
  pages: number;
  priceInr: number;
  accentColor: string;
  active: boolean;
  purchasedAt?: string;
}

export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

export interface RatesPayload {
  base: 'INR';
  rates: Record<string, number>;
  updatedAt: string;
  source: string;
  currencies: CurrencyOption[];
  fees: {
    studentAdvanceInr: number;
    trainerJoiningInr: number;
  };
}

export interface PaymentRecord {
  id: number;
  userId: number;
  purpose: string;
  referenceId: string | null;
  gateway: string;
  gatewaySessionId: string;
  amountInr: number;
  currency: string;
  convertedAmount: string;
  status: string;
  receiptNumber: string;
  createdAt: string;
}

export interface EmailLogItem {
  id: number;
  recipientEmail: string;
  subject: string;
  template: string;
  bodySummary: string;
  deliveryMode: string;
  createdAt: string;
}

export type AppView = 'home' | 'register' | 'ebooks' | 'referrals' | 'dashboard' | 'admin';
