import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Search, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { AppView, CategoryItem, MarketplaceTrainer } from '../types/marketplace.ts';

interface HomeMarketplaceProps {
  onNavigate: (view: AppView, opts?: { role?: 'student' | 'trainer'; categorySlug?: string }) => void;
  onBookTrainer: (trainer: MarketplaceTrainer) => void;
}

const PILLAR_CARDS = [
  {
    title: 'Academic, AI & Languages',
    subtitle: 'Subjects · AI · Language Trainers',
    slug: 'ai',
    image: '/src/assets/images/category_academic_ai_1796406575604.jpg',
  },
  {
    title: 'Martial Arts & Conditioning',
    subtitle: 'Jiu-Jitsu · Sports · Gym Trainer',
    slug: 'jiu-jitsu-grappling',
    image: '/src/assets/images/category_martial_fitness_1796406577556.jpg',
  },
  {
    title: 'Culinary, Wellness & Culture',
    subtitle: 'Food Recipes · Thai Massage · Traditions',
    slug: 'food-recipes',
    image: '/src/assets/images/category_culinary_craft_1796406577077.jpg',
  },
  {
    title: 'Precision Trades & Craft',
    subtitle: 'Welding · Plastering · Plumbing · Construction',
    slug: 'welding',
    image: '/src/assets/images/category_trades_skills_1796406579163.jpg',
  },
];

export const HomeMarketplace: React.FC<HomeMarketplaceProps> = ({
  onNavigate,
  onBookTrainer,
}) => {
  const { formatPrice, ratesData } = useApp();
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [trainers, setTrainers] = useState<MarketplaceTrainer[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/categories').then((r) => r.json()),
      fetch('/api/trainers').then((r) => r.json()),
    ])
      .then(([catRes, trnRes]) => {
        if (!active) return;
        setCategories(catRes.categories || []);
        setTrainers(trnRes.trainers || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryNameBySlug = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.slug] = c.name;
    return map;
  }, [categories]);

  const filteredTrainers = useMemo(() => {
    return trainers.filter((t) => {
      const matchCat = selectedCategory === 'all' || t.categorySlug === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.qualifications.toLowerCase().includes(q) ||
        t.bio.toLowerCase().includes(q) ||
        (t.city || '').toLowerCase().includes(q) ||
        (categoryNameBySlug[t.categorySlug] || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [trainers, selectedCategory, searchQuery, categoryNameBySlug]);

  const studentFee = formatPrice(ratesData.fees.studentAdvanceInr);
  const trainerFee = formatPrice(ratesData.fees.trainerJoiningInr);
  const referralStudentCommission = formatPrice(Math.round(ratesData.fees.studentAdvanceInr * 0.6));

  return (
    <main>
      {/* Editorial Split Hero */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-medium text-blue-700 tracking-wide">
                Global 1-on-1 Tutoring &amp; Practical Skills Marketplace
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 mt-3 leading-[1.12]">
                Learn directly from verified masters across 17 disciplines.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                From AI engineering and academics to Brazilian Jiu-Jitsu, precision welding, Thai
                massage, and culinary craft. Transparent ₹ INR base pricing converted live into your
                local currency.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('register', { role: 'student' })}
                  className="px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Register as Student ({studentFee.local})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('register', { role: 'trainer' })}
                  className="px-5 py-3 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Apply as Trainer ({trainerFee.local})
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-left">
              <div>
                <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">17</p>
                <p className="text-xs text-slate-500 mt-0.5">Skill &amp; Trade Categories</p>
              </div>
              <div>
                <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">60%</p>
                <p className="text-xs text-slate-500 mt-0.5">Referral Commission</p>
              </div>
              <div>
                <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">20</p>
                <p className="text-xs text-slate-500 mt-0.5">Watermarked Ebooks</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/hero_private_tuitions_1796406576748.jpg"
                alt="One-on-one mentor guiding a student at an oak study table"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-xs text-slate-200">
                    ID-Verified Trainers · Stripe &amp; Razorpay Checkout
                  </p>
                  <p className="text-sm font-medium mt-1">
                    Advance registration unlocks instant scheduling with approved instructors.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Discipline Showcase Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PILLAR_CARDS.map((pillar) => (
              <button
                key={pillar.slug}
                type="button"
                onClick={() => {
                  setSelectedCategory(pillar.slug);
                  document.getElementById('marketplace-directory')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 transition-all hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  <img
                    src={pillar.image}
                    alt={pillar.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-semibold text-slate-900">{pillar.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{pillar.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 17-Category Directory & Verified Trainers Grid */}
      <section id="marketplace-directory" className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-slate-900">
              Verified Trainers &amp; Mentors
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Filter across all 17 categories. Hourly rates update dynamically in {studentFee.code}.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trainer, skill, or city..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            All Categories ({categories.length || 17})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Trainer Cards */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse p-5" />
            ))}
          </div>
        ) : filteredTrainers.length === 0 ? (
          <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No approved trainers matched this category yet.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Are you an instructor in this field? Apply as a verified trainer or clear filters to view all mentors.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
              >
                Show All Trainers
              </button>
              <button
                type="button"
                onClick={() => onNavigate('register', { role: 'trainer', categorySlug: selectedCategory })}
                className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Apply as Trainer
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTrainers.map((t) => {
              const rate = formatPrice(t.hourlyRateInr);
              const catLabel = categoryNameBySlug[t.categorySlug] || t.categorySlug;
              let slots: string[] = [];
              try {
                slots = JSON.parse(t.availabilitySlots) as string[];
              } catch {
                slots = [];
              }
              return (
                <article
                  key={t.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {t.photoUrl ? (
                          <img
                            src={t.photoUrl}
                            alt={t.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center font-display text-base font-semibold shrink-0">
                            {t.name
                              .split(' ')
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join('')}
                          </div>
                        )}
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{t.name}</h3>
                          <p className="text-xs text-slate-500">
                            {catLabel} · {t.city || t.country || 'Online'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {rate.local}/hr
                        </p>
                        <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {rate.inr}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-slate-500">
                      {t.experienceYears} yrs experience · Rating {t.rating}/5 · Verified ID
                    </p>
                    <p className="mt-2 text-xs font-medium text-slate-800">{t.qualifications}</p>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {t.bio}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 truncate">
                      Next: {slots[0] || 'Flexible schedule'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onBookTrainer(t)}
                      className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Session</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Curated Ebooks & 60% Referral Spotlight */}
      <section className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between bg-slate-50/70">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 bg-white">
                <img
                  src="/src/assets/images/ebook_showcase_cover_1796406577469.jpg"
                  alt="PrivateTuitions curated skill handbooks"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7">
                <p className="text-xs font-medium text-blue-700">Digital Library</p>
                <h3 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                  20 Practical Handbooks &amp; Ebooks
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Curated titles across Self-Improvement, Trades &amp; Skills, Business, Health, and
                  Learning. Every purchase unlocks instant watermarked PDF download in your library.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('ebooks')}
                  className="mt-5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Browse All 20 Ebooks</span>
                </button>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between bg-white">
            <div>
              <p className="text-xs font-medium text-emerald-700">Partner &amp; Member Rewards</p>
              <h3 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                Refer and Earn 60% Commission
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Share your personal referral link. Whenever a referred student completes their{' '}
                {studentFee.local} advance or a trainer pays their {trainerFee.local} joining fee,{' '}
                <strong className="text-slate-900">60%</strong> ({referralStudentCommission.local}{' '}
                per student) is credited directly to your Referral Wallet.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="flex items-start gap-2.5">
                  <Users className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Instant Wallet Credit</p>
                    <p className="text-xs text-slate-500 mt-0.5">Tracked automatically on checkout</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Bank, UPI &amp; PayPal</p>
                    <p className="text-xs text-slate-500 mt-0.5">Request payouts anytime</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('referrals')}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open Referral Program</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};
