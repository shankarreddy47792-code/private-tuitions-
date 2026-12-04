import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { EmailLogItem, RatesPayload, TrainerProfile, UserProfile } from '../types/marketplace.ts';

export const ADMIN_EMAIL = 'shankarreddy47792@gmail.com';

const DEFAULT_RATES: RatesPayload = {
  base: 'INR',
  rates: {
    INR: 1,
    USD: 0.0118,
    EUR: 0.0109,
    GBP: 0.0093,
    AED: 0.0434,
    SGD: 0.0158,
    AUD: 0.0182,
    CAD: 0.0165,
    JPY: 1.79,
    THB: 0.41,
  },
  updatedAt: new Date().toISOString(),
  source: 'fallback',
  currencies: [
    { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
    { code: 'USD', symbol: '$', name: 'US Dollar' },
    { code: 'EUR', symbol: '€', name: 'Euro' },
    { code: 'GBP', symbol: '£', name: 'British Pound' },
    { code: 'AED', symbol: 'AED ', name: 'UAE Dirham' },
    { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
    { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
    { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
    { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
    { code: 'THB', symbol: '฿', name: 'Thai Baht' },
  ],
  fees: {
    studentAdvanceInr: 5000,
    trainerJoiningInr: 4000,
  },
};

function detectDefaultCurrency(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Kolkata') || tz.includes('Calcutta')) return 'INR';
    if (tz.includes('London')) return 'GBP';
    if (tz.includes('Dubai')) return 'AED';
    if (tz.includes('Singapore')) return 'SGD';
    if (tz.includes('Tokyo')) return 'JPY';
    if (tz.includes('Bangkok')) return 'THB';
    if (tz.includes('Sydney') || tz.includes('Melbourne')) return 'AUD';
    if (tz.includes('Toronto') || tz.includes('Vancouver')) return 'CAD';
    if (tz.startsWith('Europe/')) return 'EUR';
    if (tz.startsWith('America/')) return 'USD';
  } catch {
    // ignore timezone detection error
  }
  return 'INR';
}

interface AppContextValue {
  token: string | null;
  user: UserProfile | null;
  trainerProfile: TrainerProfile | null;
  ownedEbookIds: number[];
  recentEmails: EmailLogItem[];
  authLoading: boolean;
  currency: string;
  setCurrency: (code: string) => void;
  ratesData: RatesPayload;
  formatPrice: (amountInr: number) => { local: string; inr: string; numeric: number; code: string };
  capturedReferralCode: string;
  setCapturedReferralCode: (code: string) => void;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  refreshMe: (overrideToken?: string) => Promise<void>;
  signInWithGoogle: () => Promise<UserProfile>;
  loginWithEmail: (email: string, password: string) => Promise<UserProfile>;
  registerWithEmail: (params: {
    name: string;
    email: string;
    password: string;
    role: 'student' | 'trainer';
    referralCode?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [trainerProfile, setTrainerProfile] = useState<TrainerProfile | null>(null);
  const [ownedEbookIds, setOwnedEbookIds] = useState<number[]>([]);
  const [recentEmails, setRecentEmails] = useState<EmailLogItem[]>([]);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [currency, setCurrency] = useState<string>(detectDefaultCurrency);
  const [ratesData, setRatesData] = useState<RatesPayload>(DEFAULT_RATES);
  const [capturedReferralCode, setCapturedReferralCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('ref') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });

  useEffect(() => {
    fetch('/api/rates')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: RatesPayload | null) => {
        if (data && data.rates) {
          setRatesData(data);
        }
      })
      .catch(() => undefined);
  }, []);

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(path, { ...init, headers });
    },
    [token]
  );

  const refreshMe = useCallback(
    async (overrideToken?: string) => {
      const activeToken = overrideToken ?? token;
      if (!activeToken) {
        setUser(null);
        setTrainerProfile(null);
        setOwnedEbookIds([]);
        setRecentEmails([]);
        return;
      }
      const resp = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          user: UserProfile;
          trainerProfile: TrainerProfile | null;
          ownedEbookIds: number[];
          recentEmails: EmailLogItem[];
        };
        setUser(data.user);
        setTrainerProfile(data.trainerProfile);
        setOwnedEbookIds(data.ownedEbookIds || []);
        setRecentEmails(data.recentEmails || []);
      }
    },
    [token]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          setToken(idToken);
          await fetch('/api/auth/google', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ referralCode: capturedReferralCode || undefined }),
          });
          await refreshMe(idToken);
        } catch {
          // ignore silent refresh error
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [capturedReferralCode, refreshMe]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setToken(idToken);
    const resp = await fetch('/api/auth/google', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ referralCode: capturedReferralCode || undefined }),
    });
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Google sign-in failed.');
    }
    const data = (await resp.json()) as { user: UserProfile };
    await refreshMe(idToken);
    return data.user;
  }, [capturedReferralCode, refreshMe]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await resp.json()) as { token?: string; user?: UserProfile; error?: string };
      if (!resp.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Invalid credentials.');
      }
      setToken(data.token);
      await refreshMe(data.token);
      return data.user;
    },
    [refreshMe]
  );

  const registerWithEmail = useCallback(
    async (params: {
      name: string;
      email: string;
      password: string;
      role: 'student' | 'trainer';
      referralCode?: string;
    }) => {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          referralCode: params.referralCode || capturedReferralCode || undefined,
        }),
      });
      const data = (await resp.json()) as { token?: string; user?: UserProfile; error?: string };
      if (!resp.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Registration failed.');
      }
      setToken(data.token);
      await refreshMe(data.token);
      return data.user;
    },
    [capturedReferralCode, refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore if email session
    }
    setToken(null);
    setUser(null);
    setTrainerProfile(null);
    setOwnedEbookIds([]);
    setRecentEmails([]);
  }, []);

  const formatPrice = useCallback(
    (amountInr: number) => {
      const meta =
        ratesData.currencies.find((c) => c.code === currency) || ratesData.currencies[0];
      const rate = ratesData.rates[meta.code] ?? 1;
      const decimals = meta.code === 'INR' || meta.code === 'JPY' ? 0 : 2;
      const numeric = Number((amountInr * rate).toFixed(decimals));
      const formattedLocal = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(numeric);
      const formattedInr = new Intl.NumberFormat('en-IN').format(Math.round(amountInr));
      return {
        local: `${meta.symbol}${formattedLocal}`,
        inr: `₹${formattedInr}`,
        numeric,
        code: meta.code,
      };
    },
    [currency, ratesData]
  );

  return (
    <AppContext.Provider
      value={{
        token,
        user,
        trainerProfile,
        ownedEbookIds,
        recentEmails,
        authLoading,
        currency,
        setCurrency,
        ratesData,
        formatPrice,
        capturedReferralCode,
        setCapturedReferralCode,
        apiFetch,
        refreshMe,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
