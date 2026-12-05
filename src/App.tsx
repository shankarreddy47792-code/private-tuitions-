/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from 'react';
import { AdminPanel } from './components/AdminPanel.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { EbooksStore } from './components/EbooksStore.tsx';
import { HomeMarketplace } from './components/HomeMarketplace.tsx';
import { LiveChatWidget } from './components/LiveChatWidget.tsx';
import { Navbar } from './components/Navbar.tsx';
import { RegistrationFlow } from './components/RegistrationFlow.tsx';
import { TrainerBookingModal } from './components/TrainerBookingModal.tsx';
import { UserDashboard } from './components/UserDashboard.tsx';
import { AppProvider } from './context/AppContext.tsx';
import { AppView, MarketplaceTrainer } from './types/marketplace.ts';

const AppShell: React.FC = () => {
  const [view, setView] = useState<AppView>('home');
  const [registerRole, setRegisterRole] = useState<'student' | 'trainer'>('student');
  const [registerCategory, setRegisterCategory] = useState<string | undefined>(undefined);
  const [authOpen, setAuthOpen] = useState(false);
  const [bookingTrainer, setBookingTrainer] = useState<MarketplaceTrainer | null>(null);

  useEffect(() => {
    fetch('/api/analytics/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageKey: view }),
    }).catch(() => undefined);
  }, [view]);

  const handleNavigate = (
    nextView: AppView,
    opts?: { role?: 'student' | 'trainer'; categorySlug?: string }
  ) => {
    if (opts?.role) setRegisterRole(opts.role);
    if (opts?.categorySlug && opts.categorySlug !== 'all') {
      setRegisterCategory(opts.categorySlug);
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentView={view}
        onNavigate={(v) => handleNavigate(v)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <div className="flex-1">
        {view === 'home' && (
          <HomeMarketplace
            onNavigate={handleNavigate}
            onBookTrainer={(trainer) => setBookingTrainer(trainer)}
          />
        )}

        {view === 'register' && (
          <RegistrationFlow
            key={`${registerRole}-${registerCategory || 'default'}`}
            initialRole={registerRole}
            initialCategory={registerCategory}
            onOpenAuth={() => setAuthOpen(true)}
            onBookTrainer={(trainer) => setBookingTrainer(trainer)}
            onGoDashboard={() => handleNavigate('dashboard')}
          />
        )}

        {view === 'ebooks' && <EbooksStore onOpenAuth={() => setAuthOpen(true)} />}

        {view === 'referrals' && (
          <UserDashboard
            initialSection="referrals"
            onNavigate={(v) => handleNavigate(v)}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {view === 'dashboard' && (
          <UserDashboard
            initialSection="overview"
            onNavigate={(v) => handleNavigate(v)}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {view === 'admin' && <AdminPanel />}
      </div>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-500">
          <div>
            <p className="font-display text-base font-semibold text-slate-900">PrivateTuitions</p>
            <p className="mt-1">
              Global Tutoring &amp; Practical Skills Marketplace
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('register', { role: 'student' })}
              className="hover:text-slate-900 cursor-pointer"
            >
              Student Enrollment
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('register', { role: 'trainer' })}
              className="hover:text-slate-900 cursor-pointer"
            >
              Become a Trainer
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('ebooks')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Ebooks Store
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('referrals')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Refer &amp; Earn 60%
            </button>
          </div>
        </div>
      </footer>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />

      <TrainerBookingModal
        trainer={bookingTrainer}
        onClose={() => setBookingTrainer(null)}
        onRequireRegistration={() => {
          setBookingTrainer(null);
          handleNavigate('register', { role: 'student' });
        }}
        onBooked={() => {
          // stay or refresh naturally
        }}
      />

      <LiveChatWidget />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
