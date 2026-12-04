import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, LogOut, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { AppView, EbookItem, PaymentRecord } from '../types/marketplace.ts';

interface UserDashboardProps {
  initialSection?: 'overview' | 'referrals';
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
}

interface BookingRow {
  id: number;
  trainerName?: string;
  studentName?: string;
  studentEmail?: string;
  categorySlug: string;
  scheduledDate: string;
  timeSlot: string;
  hours: number;
  amountInr: number;
  convertedAmount: string;
  notes: string | null;
  status: string;
}

interface CommissionRow {
  id: number;
  referredName: string;
  referredRole: string;
  baseFeeInr: number;
  commissionInr: number;
  createdAt: string;
}

interface PayoutRow {
  id: number;
  amountInr: number;
  method: string;
  accountDetails: string;
  status: string;
  createdAt: string;
}

const SLOTS = ['Mon 09:00', 'Mon 18:00', 'Tue 11:00', 'Wed 18:00', 'Thu 19:00', 'Fri 17:00', 'Sat 10:00', 'Sun 11:00'];

export const UserDashboard: React.FC<UserDashboardProps> = ({
  initialSection = 'overview',
  onNavigate,
  onOpenAuth,
}) => {
  const { user, trainerProfile, recentEmails, apiFetch, formatPrice, logout, refreshMe, token } =
    useApp();

  const [tab, setTab] = useState<'overview' | 'bookings' | 'referrals' | 'library'>(
    initialSection === 'referrals' ? 'referrals' : 'overview'
  );
  const [studentBookings, setStudentBookings] = useState<BookingRow[]>([]);
  const [trainerBookings, setTrainerBookings] = useState<BookingRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [library, setLibrary] = useState<EbookItem[]>([]);
  const [copied, setCopied] = useState(false);

  // Payout form
  const [payoutAmountInr, setPayoutAmountInr] = useState(1000);
  const [payoutMethod, setPayoutMethod] = useState<'bank' | 'upi' | 'paypal'>('upi');
  const [accountDetails, setAccountDetails] = useState('');
  const [payoutMsg, setPayoutMsg] = useState('');
  const [payoutErr, setPayoutErr] = useState('');

  // Trainer availability edit
  const [slots, setSlots] = useState<string[]>([]);
  const [rateInr, setRateInr] = useState(1500);
  const [availSaved, setAvailSaved] = useState(false);

  const loadDashboardData = useCallback(async () => {
    if (!user) return;
    const [bRes, rRes, pRes, lRes] = await Promise.all([
      apiFetch('/api/bookings/mine').then((r) => r.json()),
      apiFetch('/api/referrals/wallet').then((r) => r.json()),
      apiFetch('/api/payments/mine').then((r) => r.json()),
      apiFetch('/api/ebooks/library').then((r) => r.json()),
    ]);
    setStudentBookings(bRes.studentBookings || []);
    setTrainerBookings(bRes.trainerBookings || []);
    setCommissions(rRes.commissions || []);
    setPayouts(rRes.payouts || []);
    setPayments(pRes.payments || []);
    setLibrary(lRes.library || []);
  }, [user, apiFetch]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (trainerProfile) {
      setRateInr(trainerProfile.hourlyRateInr);
      try {
        setSlots(JSON.parse(trainerProfile.availabilitySlots) as string[]);
      } catch {
        setSlots([]);
      }
    }
  }, [trainerProfile]);

  useEffect(() => {
    if (initialSection === 'referrals') setTab('referrals');
  }, [initialSection]);

  if (!user) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-xl p-10">
          <h1 className="font-display text-3xl font-semibold text-slate-900">
            Refer and Earn 60% Commission
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-xl mx-auto">
            Sign in to get your unique referral link, track student &amp; trainer signups, and
            withdraw 60% referral rewards via Bank Transfer, UPI, or PayPal.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Sign In to Access Wallet
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-5 py-2.5 bg-white border border-slate-300 text-slate-900 text-sm font-medium rounded-lg cursor-pointer"
            >
              New Registration
            </button>
          </div>
        </div>
      </main>
    );
  }

  const shareUrl = `${window.location.origin}/?ref=${user.referralCode}`;
  const walletPrice = formatPrice(user.walletBalanceInr);
  const earnedPrice = formatPrice(user.totalEarnedInr);
  const trainerEarnings = formatPrice(trainerProfile?.totalEarningsInr || 0);

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutMsg('');
    setPayoutErr('');
    const resp = await apiFetch('/api/referrals/payout', {
      method: 'POST',
      body: JSON.stringify({
        amountInr: payoutAmountInr,
        method: payoutMethod,
        accountDetails,
      }),
    });
    const data = (await resp.json()) as { error?: string };
    if (!resp.ok) {
      setPayoutErr(data.error || 'Could not submit payout request.');
      return;
    }
    setPayoutMsg('Payout request submitted for Admin approval.');
    setAccountDetails('');
    await refreshMe();
    await loadDashboardData();
  };

  const handleBookingStatus = async (bookingId: number, status: 'confirmed' | 'completed' | 'cancelled') => {
    const resp = await apiFetch(`/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (resp.ok) {
      await refreshMe();
      await loadDashboardData();
    }
  };

  const handleSaveAvailability = async () => {
    setAvailSaved(false);
    const resp = await apiFetch('/api/trainers/availability', {
      method: 'PATCH',
      body: JSON.stringify({ availabilitySlots: slots, hourlyRateInr: rateInr }),
    });
    if (resp.ok) {
      setAvailSaved(true);
      await refreshMe();
    }
  };

  const handleDownloadPdf = async (book: EbookItem) => {
    if (!token) return;
    const resp = await fetch(`/api/ebooks/${book.id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.slug}-licensed.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900">
            Welcome, {user.name}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {user.email} · Role: <span className="capitalize font-medium text-slate-800">{user.role}</span> ·
            Referral Code: <span className="font-mono font-semibold text-slate-900">{user.referralCode}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="self-start sm:self-auto px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview & Receipts' },
          { id: 'bookings', label: 'Bookings & Schedule' },
          { id: 'referrals', label: 'Refer & Earn 60% Wallet' },
          { id: 'library', label: `My Ebooks (${library.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Account &amp; Registration Status</p>
              <p className="text-lg font-semibold text-slate-900 mt-1">
                {user.role === 'trainer'
                  ? trainerProfile?.approvalStatus === 'approved'
                    ? 'Verified Trainer (Live)'
                    : trainerProfile?.feePaid
                    ? 'Pending Admin Verification'
                    : 'Joining Fee Pending'
                  : user.studentFeePaid
                  ? 'Active Student'
                  : 'Advance Payment Pending'}
              </p>
              {(!user.studentFeePaid && user.role === 'student') ||
              (user.role === 'trainer' && !trainerProfile?.feePaid) ? (
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="mt-3 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Complete Registration Fee →
                </button>
              ) : null}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Referral Wallet Balance</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {walletPrice.local}
              </p>
              <p className="font-mono text-xs text-slate-400 tabular-nums">{walletPrice.inr} INR</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">
                {user.role === 'trainer' ? 'Trainer Session Earnings' : 'Purchased Ebooks'}
              </p>
              <p className="font-mono text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {user.role === 'trainer' ? trainerEarnings.local : library.length}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {user.role === 'trainer' ? `${trainerEarnings.inr} INR` : 'Watermarked PDFs ready'}
              </p>
            </div>
          </div>

          {/* Payment Receipts */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Payment Receipts</h2>
            </div>
            {payments.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-3 font-medium">Receipt</th>
                      <th className="px-6 py-3 font-medium">Purpose</th>
                      <th className="px-6 py-3 font-medium">Gateway</th>
                      <th className="px-6 py-3 font-medium text-right">Amount</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-6 py-3 font-mono font-medium text-slate-900">
                          {p.receiptNumber}
                        </td>
                        <td className="px-6 py-3 capitalize">{p.purpose.replace(/_/g, ' ')}</td>
                        <td className="px-6 py-3 uppercase">{p.gateway}</td>
                        <td className="px-6 py-3 text-right font-mono tabular-nums">
                          {p.convertedAmount} (₹{p.amountInr})
                        </td>
                        <td className="px-6 py-3 capitalize font-medium text-slate-800">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Transactional Email Inbox Preview */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Account Email Notifications</h2>
            </div>
            {recentEmails.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No email notifications logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentEmails.map((em) => (
                  <div key={em.id} className="px-6 py-3.5">
                    <p className="text-xs font-semibold text-slate-900">{em.subject}</p>
                    <p className="text-xs text-slate-600 mt-1">{em.bodySummary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="mt-8 space-y-8">
          {trainerProfile && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900">
                Manage Availability &amp; Hourly Rate
              </h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() =>
                      setSlots((prev) =>
                        prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      slots.includes(slot)
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hourly Rate (₹ INR)
                  </label>
                  <input
                    type="number"
                    min={200}
                    value={rateInr}
                    onChange={(e) => setRateInr(Number(e.target.value))}
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg w-36"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveAvailability}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Save Schedule
                </button>
                {availSaved && <span className="text-xs text-emerald-700 font-medium">Saved.</span>}
              </div>
            </div>
          )}

          {trainerProfile && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">Incoming Student Bookings</h2>
              </div>
              {trainerBookings.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No student bookings received yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {trainerBookings.map((b) => (
                    <div
                      key={b.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {b.studentName} ({b.studentEmail})
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {b.scheduledDate} · {b.timeSlot} · {b.hours} hr(s) · {b.convertedAmount} ·
                          Status: <strong className="capitalize text-slate-800">{b.status}</strong>
                        </p>
                        {b.notes && <p className="text-xs text-slate-600 mt-1">Note: {b.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {b.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(b.id, 'confirmed')}
                            className="px-3 py-1.5 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {b.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(b.id, 'completed')}
                            className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">My Scheduled Sessions</h2>
            </div>
            {studentBookings.length === 0 ? (
              <div className="p-6">
                <p className="text-sm text-slate-500">You have not scheduled any training sessions yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="mt-3 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Browse Verified Trainers
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {studentBookings.map((b) => (
                  <div
                    key={b.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{b.trainerName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {b.scheduledDate} · {b.timeSlot} · {b.hours} hr(s) · {b.convertedAmount} ·
                        Status: <strong className="capitalize text-slate-800">{b.status}</strong>
                      </p>
                    </div>
                    {b.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleBookingStatus(b.id, 'cancelled')}
                        className="px-3 py-1.5 border border-slate-300 text-xs font-medium rounded-lg text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'referrals' && (
        <div className="mt-8 space-y-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-emerald-700">60% Referral Reward Program</p>
                <h2 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                  Share Your Unique Referral Link
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Earn ₹3,000 for every student advance (₹5,000) and ₹2,400 for every trainer
                  joining fee (₹4,000) completed through your link.
                </p>
              </div>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2">
                <code className="text-xs font-mono text-slate-900 px-2 truncate max-w-xs">
                  {shareUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">Available Wallet Balance</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {walletPrice.local}
                </p>
                <p className="font-mono text-xs text-slate-400 tabular-nums">{walletPrice.inr} INR</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Lifetime Referral Earnings</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {earnedPrice.local}
                </p>
                <p className="font-mono text-xs text-slate-400 tabular-nums">{earnedPrice.inr} INR</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Completed Referrals</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {commissions.length}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handlePayoutSubmit}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-700" />
                <h3 className="text-base font-semibold text-slate-900">Request Payout</h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Amount (₹ INR — min ₹500)
                </label>
                <input
                  type="number"
                  min={500}
                  max={Math.max(500, user.walletBalanceInr)}
                  value={payoutAmountInr}
                  onChange={(e) => setPayoutAmountInr(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payout Method</label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as 'bank' | 'upi' | 'paypal')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="upi">UPI (India)</option>
                  <option value="bank">Bank Transfer (NEFT / SWIFT)</option>
                  <option value="paypal">PayPal (International)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  UPI ID / Bank Account / PayPal Email
                </label>
                <input
                  type="text"
                  required
                  value={accountDetails}
                  onChange={(e) => setAccountDetails(e.target.value)}
                  placeholder="name@upi or Account + IFSC / PayPal email"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {payoutErr && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {payoutErr}
                </p>
              )}
              {payoutMsg && (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {payoutMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={user.walletBalanceInr < 500}
                className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                Submit Payout Request
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-base font-semibold text-slate-900">
                  Commission &amp; Payout History
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {commissions.length === 0 && payouts.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">
                    Share your referral link to start earning 60% commissions.
                  </p>
                ) : (
                  <>
                    {commissions.map((c) => {
                      const amt = formatPrice(c.commissionInr);
                      return (
                        <div key={`c-${c.id}`} className="px-6 py-3.5 flex justify-between text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">
                              60% Commission · {c.referredName} ({c.referredRole})
                            </p>
                            <p className="text-slate-500">On ₹{c.baseFeeInr} registration fee</p>
                          </div>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                            +{amt.local} (₹{c.commissionInr})
                          </span>
                        </div>
                      );
                    })}
                    {payouts.map((p) => (
                      <div key={`p-${p.id}`} className="px-6 py-3.5 flex justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">
                            Payout via {p.method.toUpperCase()} ({p.accountDetails})
                          </p>
                          <p className="text-slate-500 capitalize">Status: {p.status}</p>
                        </div>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          -₹{p.amountInr}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'library' && (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {library.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm text-slate-600">You have not purchased any ebooks yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('ebooks')}
                className="mt-4 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Browse Ebooks Store
              </button>
            </div>
          ) : (
            library.map((book) => (
              <div
                key={book.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs text-slate-500">{book.category} · {book.pages} pages</p>
                  <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">
                    {book.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">By {book.author}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(book)}
                  className="mt-4 w-full py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Watermarked PDF</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </main>
  );
};
