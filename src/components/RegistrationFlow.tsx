import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileText, Upload, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CategoryItem, MarketplaceTrainer, PaymentRecord } from '../types/marketplace.ts';
import { CheckoutModal } from './CheckoutModal.tsx';

interface RegistrationFlowProps {
  initialRole?: 'student' | 'trainer';
  initialCategory?: string;
  onOpenAuth: () => void;
  onBookTrainer: (trainer: MarketplaceTrainer) => void;
  onGoDashboard: () => void;
}

const AGE_GROUPS = ['Under 18', '18–25', '26–40', '41–60', '60+'];
const DEFAULT_SLOTS = [
  'Mon 09:00',
  'Mon 18:00',
  'Tue 11:00',
  'Wed 18:00',
  'Thu 19:00',
  'Fri 17:00',
  'Sat 10:00',
  'Sun 11:00',
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const RegistrationFlow: React.FC<RegistrationFlowProps> = ({
  initialRole = 'student',
  initialCategory,
  onOpenAuth,
  onBookTrainer,
  onGoDashboard,
}) => {
  const {
    user,
    trainerProfile,
    apiFetch,
    registerWithEmail,
    formatPrice,
    ratesData,
    capturedReferralCode,
    refreshMe,
  } = useApp();

  const [roleTab, setRoleTab] = useState<'student' | 'trainer'>(initialRole);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [matchingTrainers, setMatchingTrainers] = useState<MarketplaceTrainer[]>([]);

  // Shared account creation fields if not signed in
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [country, setCountry] = useState(user?.country || 'India');
  const [city, setCity] = useState(user?.city || '');
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl || '');
  const [referralCode, setReferralCode] = useState(capturedReferralCode);

  // Student-specific
  const [ageGroup, setAgeGroup] = useState(user?.ageGroup || '26–40');
  const [studentCategory, setStudentCategory] = useState(initialCategory || 'ai');

  // Trainer-specific
  const [trainerCategory, setTrainerCategory] = useState(initialCategory || 'ai');
  const [experienceYears, setExperienceYears] = useState(trainerProfile?.experienceYears || 5);
  const [qualifications, setQualifications] = useState(trainerProfile?.qualifications || '');
  const [hourlyRateInr, setHourlyRateInr] = useState(trainerProfile?.hourlyRateInr || 1500);
  const [bio, setBio] = useState(trainerProfile?.bio || '');
  const [idDocumentName, setIdDocumentName] = useState(trainerProfile?.idDocumentName || '');
  const [idDocumentData, setIdDocumentData] = useState(trainerProfile?.idDocumentData || '');
  const [selectedSlots, setSelectedSlots] = useState<string[]>(['Mon 18:00', 'Wed 18:00', 'Sat 10:00']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [studentCompleted, setStudentCompleted] = useState(false);
  const [trainerCompleted, setTrainerCompleted] = useState(false);

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      if (user.phone) setPhone(user.phone);
      if (user.country) setCountry(user.country);
      if (user.city) setCity(user.city);
      if (user.ageGroup) setAgeGroup(user.ageGroup);
      if (user.studentCategory) setStudentCategory(user.studentCategory);
      if (user.photoUrl) setPhotoUrl(user.photoUrl);
    }
  }, [user]);

  useEffect(() => {
    if (studentCompleted || user?.studentFeePaid) {
      const cat = studentCategory || user?.studentCategory || 'all';
      fetch(`/api/trainers?category=${encodeURIComponent(cat)}`)
        .then((r) => r.json())
        .then((d) => setMatchingTrainers(d.trainers || []))
        .catch(() => undefined);
    }
  }, [studentCompleted, user?.studentFeePaid, studentCategory, user?.studentCategory]);

  const studentFee = formatPrice(ratesData.fees.studentAdvanceInr);
  const trainerFee = formatPrice(ratesData.fees.trainerJoiningInr);
  const trainerHourlyPreview = formatPrice(hourlyRateInr || 0);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      setError('Profile photo must be under 1.5 MB.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setPhotoUrl(dataUrl);
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2000000) {
      setError('Verification document must be under 2 MB.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setIdDocumentName(file.name);
    setIdDocumentData(dataUrl);
  };

  const toggleSlot = (slot: string) => {
    setSelectedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        if (!password || password.length < 6) {
          throw new Error('Please set a password (min 6 characters) or sign in with Google first.');
        }
        activeUser = await registerWithEmail({
          name,
          email,
          password,
          role: 'student',
          referralCode,
        });
      }

      const resp = await apiFetch('/api/students/profile', {
        method: 'POST',
        body: JSON.stringify({
          name,
          phone,
          country,
          city,
          ageGroup,
          photoUrl,
          studentCategory,
          referralCode,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to save student profile.');
      }
      await refreshMe();
      if (activeUser.studentFeePaid) {
        setStudentCompleted(true);
      } else {
        setCheckoutOpen(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Student registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrainerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (!idDocumentName) {
        throw new Error('Please upload an ID or professional qualification document for verification.');
      }
      if (!user) {
        if (!password || password.length < 6) {
          throw new Error('Please set a password (min 6 characters) or sign in with Google first.');
        }
        await registerWithEmail({
          name,
          email,
          password,
          role: 'trainer',
          referralCode,
        });
      }

      const resp = await apiFetch('/api/trainers/profile', {
        method: 'POST',
        body: JSON.stringify({
          name,
          phone,
          country,
          city,
          photoUrl,
          categorySlug: trainerCategory,
          experienceYears,
          qualifications,
          hourlyRateInr,
          bio,
          idDocumentName,
          idDocumentData,
          availabilitySlots: selectedSlots,
          referralCode,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to save trainer application.');
      }
      await refreshMe();
      if (trainerProfile?.feePaid) {
        setTrainerCompleted(true);
      } else {
        setCheckoutOpen(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Trainer application failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentSuccess = (_payment: PaymentRecord) => {
    if (roleTab === 'student') {
      setStudentCompleted(true);
    } else {
      setTrainerCompleted(true);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900">
            Marketplace Registration
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enroll as a student to unlock verified mentors, or apply as a trainer after verification.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setRoleTab('student');
              setError('');
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              roleTab === 'student'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Student / Trainee ({studentFee.local})
          </button>
          <button
            type="button"
            onClick={() => {
              setRoleTab('trainer');
              setError('');
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              roleTab === 'trainer'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Teacher / Trainer ({trainerFee.local})
          </button>
        </div>
      </div>

      {/* Post-payment Student View: Available Trainers in Chosen Category */}
      {roleTab === 'student' && (studentCompleted || user?.studentFeePaid) ? (
        <section className="mt-8 space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Student Registration Confirmed
                </h2>
                <p className="text-sm text-slate-700 mt-0.5">
                  Your ₹5,000 advance fee is verified. Choose an approved trainer below to book your
                  first session.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoDashboard}
              className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer"
            >
              Open Student Dashboard
            </button>
          </div>

          <div>
            <h3 className="font-display text-2xl font-semibold text-slate-900">
              Available Verified Trainers
            </h3>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
              {matchingTrainers.map((t) => {
                const rate = formatPrice(t.hourlyRateInr);
                return (
                  <div
                    key={t.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <h4 className="text-base font-semibold text-slate-900">{t.name}</h4>
                          <p className="text-xs text-slate-500">
                            {t.experienceYears} yrs · {t.city || t.country || 'Online'} · Rating{' '}
                            {t.rating}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {rate.local}/hr
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-700 mt-2">{t.qualifications}</p>
                      <p className="text-sm text-slate-600 mt-2">{t.bio}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBookTrainer(t)}
                      className="mt-4 w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Book &amp; Schedule Session</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : roleTab === 'trainer' && (trainerCompleted || trainerProfile?.feePaid) ? (
        <section className="mt-8 bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-start gap-3">
            <UserCheck className="w-7 h-7 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                Trainer Application &amp; Fee Submitted
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Status:{' '}
                <strong className="text-slate-900 uppercase">
                  {trainerProfile?.approvalStatus === 'approved'
                    ? 'Approved — Live in Directory'
                    : 'Pending Admin Verification'}
                </strong>
                . Once approved by the admin, your profile appears in category listings and you can
                accept bookings.
              </p>
              <button
                type="button"
                onClick={onGoDashboard}
                className="mt-5 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Go to Trainer Dashboard
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            {!user && (
              <div className="mb-6 bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Already have an account or prefer Google Sign-In?
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-900 whitespace-nowrap cursor-pointer"
                >
                  Sign In / Google Login
                </button>
              </div>
            )}

            {roleTab === 'student' ? (
              <form
                onSubmit={handleStudentSubmit}
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
              >
                <h2 className="font-display text-2xl font-semibold text-slate-900">
                  Student / Trainee Registration
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      disabled={Boolean(user)}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                {!user && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Account Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password (min 6 characters)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Hyderabad, London, etc."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Age Group</label>
                    <select
                      value={ageGroup}
                      onChange={(e) => setAgeGroup(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      {AGE_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Course / Skill Category
                    </label>
                    <select
                      value={studentCategory}
                      onChange={(e) => setStudentCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Profile Photo (Optional)
                    </label>
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg text-xs text-slate-600 hover:border-blue-700 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{photoUrl ? 'Photo Attached' : 'Upload JPG / PNG'}</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Referral Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="PT-XXXX"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving Registration...'
                    : `Continue to Advance Payment (${studentFee.local} · ${studentFee.inr})`}
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleTrainerSubmit}
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
              >
                <h2 className="font-display text-2xl font-semibold text-slate-900">
                  Teacher / Trainer Application
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      disabled={Boolean(user)}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                {!user && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Account Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Expertise Category
                    </label>
                    <select
                      value={trainerCategory}
                      onChange={(e) => setTrainerCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Experience (Years)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      required
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hourly Rate (₹ INR)
                    </label>
                    <input
                      type="number"
                      min={200}
                      step={50}
                      required
                      value={hourlyRateInr}
                      onChange={(e) => setHourlyRateInr(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      Shown to students as {trainerHourlyPreview.local}/hr
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Qualifications &amp; Certifications
                  </label>
                  <input
                    type="text"
                    required
                    value={qualifications}
                    onChange={(e) => setQualifications(e.target.value)}
                    placeholder="e.g. IBJJF Black Belt, AWS Certified Welder, M.Tech AI..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Teaching Bio &amp; Methodology
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Describe your training format, curriculum, and student outcomes..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Weekly Availability Slots
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DEFAULT_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => toggleSlot(slot)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                          selectedSlots.includes(slot)
                            ? 'border-blue-700 bg-blue-50 text-blue-800'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Profile Photo
                    </label>
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg text-xs text-slate-600 hover:border-blue-700 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{photoUrl ? 'Photo Attached' : 'Upload Profile Photo'}</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Government ID / Certificate Upload (Required)
                    </label>
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg text-xs text-slate-600 hover:border-blue-700 cursor-pointer">
                      <FileText className="w-4 h-4" />
                      <span className="truncate">{idDocumentName || 'Upload PDF / JPG / PNG'}</span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={handleDocUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Referral Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="PT-XXXX"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                {error && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Submitting Application...'
                    : `Continue to Joining Fee (${trainerFee.local} · ${trainerFee.inr})`}
                </button>
              </form>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900">
                {roleTab === 'student' ? 'Student Registration Summary' : 'Trainer Verification Summary'}
              </h3>
              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {roleTab === 'student' ? 'Advance Registration Fee' : 'Trainer Joining Fee'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {roleTab === 'student' ? studentFee.local : trainerFee.local}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Base Rate</span>
                  <span className="font-mono tabular-nums">
                    {roleTab === 'student' ? studentFee.inr : trainerFee.inr} INR
                  </span>
                </div>
              </div>
              <ul className="mt-5 space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>1. Instant Stripe (international) &amp; Razorpay (India) payment support.</li>
                <li>2. Automated email receipt &amp; unique referral code issued on enrollment.</li>
                <li>
                  3.{' '}
                  {roleTab === 'student'
                    ? 'Immediate access to verified trainers and scheduling in your category.'
                    : 'Admin verifies your uploaded ID and publishes your profile live.'}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        purpose={roleTab === 'student' ? 'student_registration' : 'trainer_joining'}
        title={
          roleTab === 'student'
            ? 'Student Advance Registration Fee (Unlock Trainer Booking)'
            : 'Trainer Joining & Verification Fee'
        }
        amountInr={
          roleTab === 'student'
            ? ratesData.fees.studentAdvanceInr
            : ratesData.fees.trainerJoiningInr
        }
        onSuccess={handlePaymentSuccess}
      />
    </main>
  );
};
