import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText, Search, Send, Trash2, XCircle } from 'lucide-react';
import { ADMIN_EMAIL, useApp } from '../context/AppContext.tsx';
import { CategoryItem, EbookItem } from '../types/marketplace.ts';

interface AdminStudentRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  country: string | null;
  city: string | null;
  ageGroup: string | null;
  studentCategory: string | null;
  studentFeePaid: boolean;
  referralCode: string;
  walletBalanceInr: number;
  totalEarnedInr: number;
  createdAt: string | null;
}

interface AdminTrainerRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  country: string | null;
  city: string | null;
  categorySlug: string;
  experienceYears: number;
  qualifications: string;
  hourlyRateInr: number;
  bio: string;
  idDocumentName: string | null;
  idDocumentData: string | null;
  feePaid: boolean;
  approvalStatus: string;
  createdAt?: string | null;
}

interface AdminPaymentRow {
  id: number;
  userName: string;
  userEmail: string;
  purpose: string;
  gateway: string;
  amountInr: number;
  currency: string;
  convertedAmount: string;
  status: string;
  receiptNumber: string;
}

interface AdminPayoutRow {
  id: number;
  userName: string;
  userEmail: string;
  amountInr: number;
  method: string;
  accountDetails: string;
  status: string;
}

interface AdminChatThread {
  id: number;
  visitorName: string;
  visitorEmail: string;
  status: string;
  messages: Array<{
    id: number;
    senderRole: string;
    senderName: string;
    message: string;
  }>;
}

interface AdminPageViewRow {
  id: number;
  pageKey: string;
  viewCount: number;
  lastViewedAt: string | null;
}

const PAGE_LABELS: Record<string, string> = {
  home: 'Marketplace Home',
  register: 'Student & Teacher Registration',
  ebooks: 'Ebooks Store',
  referrals: 'Refer & Earn 60%',
  dashboard: 'User Dashboard',
  admin: 'Admin Console',
};

interface OverviewPayload {
  stats: {
    totalStudents: number;
    approvedTrainers: number;
    pendingTrainers: number;
    totalRevenueInr: number;
    ebookSalesCount: number;
    totalReferralCommissionsInr: number;
    totalPayoutsRequestedInr: number;
    totalPageViews: number;
  };
  pageViews: AdminPageViewRow[];
  students: AdminStudentRow[];
  trainers: AdminTrainerRow[];
  payments: AdminPaymentRow[];
  payouts: AdminPayoutRow[];
  categories: CategoryItem[];
  ebooks: EbookItem[];
  emailLogs: Array<{ id: number; recipientEmail: string; subject: string; template: string; bodySummary: string }>;
  chatThreads: AdminChatThread[];
}

export const AdminPanel: React.FC = () => {
  const { user, apiFetch, formatPrice } = useApp();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [tab, setTab] = useState<'overview' | 'students' | 'trainers' | 'catalog' | 'finance' | 'chats'>('overview');
  const [error, setError] = useState('');

  // Search & filter states for Students and Teachers
  const [studentQuery, setStudentQuery] = useState('');
  const [studentFeeFilter, setStudentFeeFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [trainerQuery, setTrainerQuery] = useState('');
  const [trainerStatusFilter, setTrainerStatusFilter] = useState<string>('all');

  // New Category form
  const [catName, setCatName] = useState('');
  const [catGroup, setCatGroup] = useState('Academic & Tech');
  const [catDesc, setCatDesc] = useState('');

  // New Ebook form
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState('Skills');
  const [bookPriceInr, setBookPriceInr] = useState(499);
  const [bookDesc, setBookDesc] = useState('');

  // Chat reply
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [docPreview, setDocPreview] = useState<AdminTrainerRow | null>(null);

  const loadAdmin = useCallback(async () => {
    setError('');
    const resp = await apiFetch('/api/admin/overview');
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      setError(err.error || 'Admin access denied.');
      return;
    }
    const json = (await resp.json()) as OverviewPayload;
    setData(json);
  }, [apiFetch]);

  useEffect(() => {
    if (user?.email.toLowerCase() === ADMIN_EMAIL) {
      loadAdmin();
    }
  }, [user, loadAdmin]);

  if (!user || user.email.toLowerCase() !== ADMIN_EMAIL) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-red-200 rounded-xl p-10">
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Admin Access Restricted
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            The PrivateTuitions Admin Panel is accessible exclusively to{' '}
            <span className="font-mono font-medium text-slate-900">{ADMIN_EMAIL}</span>.
          </p>
        </div>
      </main>
    );
  }

  const handleTrainerReview = async (trainerId: number, decision: 'approved' | 'rejected') => {
    await apiFetch(`/api/admin/trainers/${trainerId}/review`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        reason: decision === 'rejected' ? 'Please re-upload clear government ID and credentials.' : undefined,
      }),
    });
    await loadAdmin();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: catName, groupName: catGroup, description: catDesc }),
    });
    setCatName('');
    setCatDesc('');
    await loadAdmin();
  };

  const handleDeleteCategory = async (id: number) => {
    await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    await loadAdmin();
  };

  const handleAddEbook = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/ebooks', {
      method: 'POST',
      body: JSON.stringify({
        title: bookTitle,
        author: bookAuthor,
        category: bookCategory,
        priceInr: bookPriceInr,
        description: bookDesc,
      }),
    });
    setBookTitle('');
    setBookAuthor('');
    setBookDesc('');
    await loadAdmin();
  };

  const handleDeleteEbook = async (id: number) => {
    await apiFetch(`/api/admin/ebooks/${id}`, { method: 'DELETE' });
    await loadAdmin();
  };

  const handleRefund = async (paymentId: number) => {
    await apiFetch(`/api/admin/payments/${paymentId}/refund`, { method: 'POST' });
    await loadAdmin();
  };

  const handlePayoutReview = async (payoutId: number, status: 'paid' | 'rejected') => {
    await apiFetch(`/api/admin/payouts/${payoutId}/review`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadAdmin();
  };

  const handleChatReply = async (threadId: number) => {
    const msg = replyDrafts[threadId]?.trim();
    if (!msg) return;
    await apiFetch(`/api/admin/chats/${threadId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ message: msg }),
    });
    setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
    await loadAdmin();
  };

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = studentQuery.trim().toLowerCase();
    return (data.students || []).filter((s) => {
      if (studentFeeFilter === 'paid' && !s.studentFeePaid) return false;
      if (studentFeeFilter === 'unpaid' && s.studentFeePaid) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.country || '').toLowerCase().includes(q) ||
        (s.studentCategory || '').toLowerCase().includes(q)
      );
    });
  }, [data, studentQuery, studentFeeFilter]);

  const filteredTrainers = useMemo(() => {
    if (!data) return [];
    const q = trainerQuery.trim().toLowerCase();
    return (data.trainers || []).filter((t) => {
      if (trainerStatusFilter !== 'all' && t.approvalStatus !== trainerStatusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.city || '').toLowerCase().includes(q) ||
        (t.country || '').toLowerCase().includes(q) ||
        t.categorySlug.toLowerCase().includes(q) ||
        t.qualifications.toLowerCase().includes(q)
      );
    });
  }, [data, trainerQuery, trainerStatusFilter]);

  if (error) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-14">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-800">{error}</div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-14">
        <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </main>
    );
  }

  const revenue = formatPrice(data.stats.totalRevenueInr);
  const commissions = formatPrice(data.stats.totalReferralCommissionsInr);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900">
            PrivateTuitions Admin Console
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Signed in as {ADMIN_EMAIL} · Full marketplace operations
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'students', label: `Students (${data.students?.length || 0})` },
            {
              id: 'trainers',
              label: `Teachers (${data.trainers.length}${data.stats.pendingTrainers > 0 ? ` · ${data.stats.pendingTrainers} Pending` : ''})`,
            },
            { id: 'catalog', label: 'Categories & Ebooks' },
            { id: 'finance', label: 'Transactions & Payouts' },
            { id: 'chats', label: `Support Chat (${data.chatThreads.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Page Views</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {(data.stats.totalPageViews || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Across all pages</p>
            </div>
            <button
              type="button"
              onClick={() => setTab('students')}
              className="bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-slate-500">Total Students</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.stats.totalStudents}
              </p>
              <p className="text-[11px] text-blue-700 mt-1">View student list →</p>
            </button>
            <button
              type="button"
              onClick={() => setTab('trainers')}
              className="bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-slate-500">Approved Trainers</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.stats.approvedTrainers}
              </p>
              <p className="text-[11px] text-blue-700 mt-1">View all teachers →</p>
            </button>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Gross Revenue</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {revenue.local}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">60% Referral Credits</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {commissions.local}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Ebook Sales</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.stats.ebookSalesCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Page Views Breakdown</h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {(data.stats.totalPageViews || 0).toLocaleString()} total
                </span>
              </div>
              {(!data.pageViews || data.pageViews.length === 0) ? (
                <p className="p-6 text-xs text-slate-500">No page views recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.pageViews.map((pv) => (
                    <div key={pv.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {PAGE_LABELS[pv.pageKey] || pv.pageKey}
                        </p>
                        <p className="text-slate-400">
                          {pv.lastViewedAt
                            ? `Last viewed ${new Date(pv.lastViewedAt).toLocaleString()}`
                            : 'Tracked live'}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {pv.viewCount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">Transactional Email Outbox</h2>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {data.emailLogs.map((em) => (
                  <div key={em.id} className="px-6 py-3 text-xs">
                    <p className="font-semibold text-slate-900">
                      {em.subject} <span className="font-normal text-slate-500">→ {em.recipientEmail}</span>
                    </p>
                    <p className="text-slate-600 mt-0.5">{em.bodySummary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="mt-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All Students (${data.students?.length || 0})` },
                {
                  id: 'paid',
                  label: `Fee Paid (${(data.students || []).filter((s) => s.studentFeePaid).length})`,
                },
                {
                  id: 'unpaid',
                  label: `Fee Pending (${(data.students || []).filter((s) => !s.studentFeePaid).length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStudentFeeFilter(f.id as 'all' | 'paid' | 'unpaid')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    studentFeeFilter === f.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Search student name, email, city..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Registered Students</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Showing {filteredStudents.length}
              </span>
            </div>
            {filteredStudents.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">
                No registered students match your filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Contact &amp; Location</th>
                      <th className="px-5 py-3 font-medium">Course &amp; Age</th>
                      <th className="px-5 py-3 font-medium">Advance Fee</th>
                      <th className="px-5 py-3 font-medium">Referral Code</th>
                      <th className="px-5 py-3 font-medium text-right">Registered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{s.name}</p>
                          <p className="text-slate-500">{s.email}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          <p>{s.phone || '—'}</p>
                          <p className="text-slate-500">
                            {[s.city, s.country].filter(Boolean).join(', ') || 'Not specified'}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          <p className="capitalize font-medium">
                            {s.studentCategory ? s.studentCategory.replace(/-/g, ' ') : 'Not selected'}
                          </p>
                          <p className="text-slate-500">{s.ageGroup ? `Age ${s.ageGroup}` : '—'}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`font-medium ${
                              s.studentFeePaid ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {s.studentFeePaid ? 'Paid · ₹5,000' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-slate-700">{s.referralCode}</td>
                        <td className="px-5 py-3.5 text-right font-mono text-slate-500 tabular-nums">
                          {s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'trainers' && (
        <div className="mt-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All Teachers (${data.trainers.length})` },
                {
                  id: 'pending_approval',
                  label: `Pending Verification (${data.trainers.filter((t) => t.approvalStatus === 'pending_approval').length})`,
                },
                {
                  id: 'approved',
                  label: `Approved (${data.trainers.filter((t) => t.approvalStatus === 'approved').length})`,
                },
                {
                  id: 'pending_payment',
                  label: `Fee Pending (${data.trainers.filter((t) => t.approvalStatus === 'pending_payment').length})`,
                },
                {
                  id: 'rejected',
                  label: `Rejected (${data.trainers.filter((t) => t.approvalStatus === 'rejected').length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTrainerStatusFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    trainerStatusFilter === f.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={trainerQuery}
                onChange={(e) => setTrainerQuery(e.target.value)}
                placeholder="Search teacher, category, city..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          {filteredTrainers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No teachers or trainers match your filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTrainers.map((t) => (
                <div
                  key={t.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-900">{t.name}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">{t.email}</span>
                      {t.phone && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">{t.phone}</span>
                        </>
                      )}
                      <span className="text-slate-400">·</span>
                      <span
                        className={`capitalize font-medium ${
                          t.approvalStatus === 'approved'
                            ? 'text-emerald-700'
                            : t.approvalStatus === 'rejected'
                            ? 'text-red-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {t.approvalStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      <span className="capitalize font-medium">{t.categorySlug.replace(/-/g, ' ')}</span> ·{' '}
                      {t.experienceYears} yrs · ₹{t.hourlyRateInr}/hr ·{' '}
                      {[t.city, t.country].filter(Boolean).join(', ') || 'Online'} ·{' '}
                      {t.feePaid ? 'Joining Fee Paid · ₹4,000' : 'Joining Fee Unpaid'}
                    </p>
                    <p className="text-xs font-medium text-slate-700 mt-1">{t.qualifications}</p>
                    <p className="text-xs text-slate-500 mt-1">{t.bio}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {t.idDocumentName && (
                      <button
                        type="button"
                        onClick={() => setDocPreview(t)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Inspect ID</span>
                      </button>
                    )}
                    {t.approvalStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleTrainerReview(t.id, 'approved')}
                        className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    )}
                    {t.approvalStatus !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleTrainerReview(t.id, 'rejected')}
                        className="px-3 py-1.5 bg-red-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'catalog' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            <form onSubmit={handleAddCategory} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Add Category</h2>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                value={catGroup}
                onChange={(e) => setCatGroup(e.target.value)}
                placeholder="Group name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Save Category
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {data.categories.map((c) => (
                <div key={c.id} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-slate-500">{c.groupName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(c.id)}
                    aria-label={`Delete ${c.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <form onSubmit={handleAddEbook} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Add Ebook Listing</h2>
              <input
                type="text"
                required
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="Book title"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  placeholder="Author"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={bookCategory}
                  onChange={(e) => setBookCategory(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Self-Improvement">Self-Improvement</option>
                  <option value="Skills">Skills</option>
                  <option value="Business">Business</option>
                  <option value="Health">Health</option>
                  <option value="Learning">Learning</option>
                </select>
                <input
                  type="number"
                  min={99}
                  required
                  value={bookPriceInr}
                  onChange={(e) => setBookPriceInr(Number(e.target.value))}
                  placeholder="INR"
                  className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                required
                value={bookDesc}
                onChange={(e) => setBookDesc(e.target.value)}
                placeholder="Description"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Publish Ebook
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {data.ebooks
                .filter((e) => e.active)
                .map((b) => (
                  <div key={b.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{b.title}</p>
                      <p className="text-slate-500">
                        {b.author} · {b.category} · ₹{b.priceInr}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEbook(b.id)}
                      aria-label={`Remove ${b.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'finance' && (
        <div className="mt-8 space-y-8">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">All Transactions &amp; Refunds</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Receipt</th>
                    <th className="px-5 py-3">User</th>
                    <th className="px-5 py-3">Purpose</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3 font-mono">{p.receiptNumber}</td>
                      <td className="px-5 py-3">
                        {p.userName} ({p.userEmail})
                      </td>
                      <td className="px-5 py-3 capitalize">{p.purpose.replace(/_/g, ' ')}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        ₹{p.amountInr}
                      </td>
                      <td className="px-5 py-3 capitalize font-medium">{p.status}</td>
                      <td className="px-5 py-3 text-right">
                        {p.status === 'succeeded' && (
                          <button
                            type="button"
                            onClick={() => handleRefund(p.id)}
                            className="px-2.5 py-1 border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Referral Payout Approvals</h2>
            </div>
            {data.payouts.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No payout requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.payouts.map((p) => (
                  <div
                    key={p.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {p.userName} ({p.userEmail}) — ₹{p.amountInr} INR
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {p.method.toUpperCase()}: {p.accountDetails} · Status: {p.status}
                      </p>
                    </div>
                    {p.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handlePayoutReview(p.id, 'paid')}
                          className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg cursor-pointer"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayoutReview(p.id, 'rejected')}
                          className="px-3 py-1.5 bg-red-700 text-white rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'chats' && (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {data.chatThreads.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No live support chats yet.
            </div>
          ) : (
            data.chatThreads.map((thread) => (
              <div
                key={thread.id}
                className="bg-white border border-slate-200 rounded-xl flex flex-col justify-between overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                  <p className="text-sm font-semibold text-slate-900">{thread.visitorName}</p>
                  <p className="text-xs text-slate-500">{thread.visitorEmail}</p>
                </div>
                <div className="p-4 space-y-2.5 max-h-64 overflow-y-auto">
                  {thread.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg text-xs ${
                        m.senderRole === 'admin'
                          ? 'bg-blue-50 text-slate-900 ml-6'
                          : 'bg-slate-100 text-slate-800 mr-6'
                      }`}
                    >
                      <span className="font-semibold block text-[11px] text-slate-500 mb-0.5">
                        {m.senderName}
                      </span>
                      {m.message}
                    </div>
                  ))}
                </div>
                <div className="p-3 border-t border-slate-200 flex gap-2">
                  <input
                    type="text"
                    value={replyDrafts[thread.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                    }
                    placeholder="Reply to visitor..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleChatReply(thread.id)}
                    aria-label="Send admin reply"
                    className="px-3 py-2 bg-blue-700 text-white rounded-lg cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {docPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Verification Document — {docPreview.name}
            </h3>
            <p className="text-xs text-slate-500 mt-1">{docPreview.idDocumentName}</p>
            <div className="mt-4 border border-slate-200 rounded-lg p-3 bg-slate-50 max-h-80 overflow-auto text-center">
              {docPreview.idDocumentData?.startsWith('data:image/') ? (
                <img
                  src={docPreview.idDocumentData}
                  alt="Uploaded trainer ID"
                  className="max-h-72 mx-auto rounded"
                />
              ) : (
                <p className="text-xs text-slate-600 py-6">
                  Document attached: {docPreview.idDocumentName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDocPreview(null)}
              className="mt-4 w-full py-2 bg-slate-900 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
