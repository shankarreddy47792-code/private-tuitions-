import React from 'react';
import { Globe, Menu, X } from 'lucide-react';
import { ADMIN_EMAIL, useApp } from '../context/AppContext.tsx';
import { AppView } from '../types/marketplace.ts';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, onNavigate, onOpenAuth }) => {
  const { user, currency, setCurrency, ratesData } = useApp();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const isAdmin = user?.email.toLowerCase() === ADMIN_EMAIL;

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: 'Marketplace' },
    { id: 'register', label: 'Enroll' },
    { id: 'ebooks', label: 'Ebooks' },
    { id: 'referrals', label: 'Refer 60%' },
  ];

  if (user) {
    navItems.push({ id: 'dashboard', label: 'Dashboard' });
  }
  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin' });
  }

  const handleNav = (id: AppView) => {
    onNavigate(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          PrivateTuitions
        </button>

        {/* Zone 2: Concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.slice(0, 5).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                currentView === item.id
                  ? 'text-slate-900 border-blue-700 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
          {isAdmin && navItems.length > 5 && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                currentView === 'admin'
                  ? 'text-blue-700 border-blue-700 font-semibold'
                  : 'border-transparent text-blue-700 hover:border-blue-300'
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav(isAdmin ? 'admin' : 'dashboard')}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user.name.split(' ')[0]}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg border border-slate-200 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Global Currency Switcher Utility Strip */}
      <div className="bg-slate-50 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-2 truncate">
            <span>Base pricing in ₹ INR</span>
            <span aria-hidden="true">·</span>
            <span className="hidden sm:inline">Live multi-currency conversion across 17 training categories</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Globe className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <label htmlFor="global-currency-select" className="sr-only">
              Select display currency
            </label>
            <select
              id="global-currency-select"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-medium text-slate-900 font-mono cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {ratesData.currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol.trim()}) — {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-slate-200 px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === item.id
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
