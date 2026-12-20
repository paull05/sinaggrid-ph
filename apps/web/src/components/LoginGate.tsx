import React, { useEffect, useState } from 'react';
import { ArrowRight, Download, Eye, EyeOff, X } from 'lucide-react';
import { ApiError, apiRequest, type AuthUser, type StarterDevicePayload } from '../lib/api';
import { usePwaInstall } from '../lib/pwa';
import { InstallAppModal } from './InstallAppModal';

interface Props {
  onAuthenticated: (
    user: AuthUser,
    starterDevice?: StarterDevicePayload,
    options?: { launchDrill?: boolean }
  ) => void;
}

const QUICK_ACCOUNTS = [
  { id: 'admin', label: 'Admin', email: 'admin@sinaggrid.ph', pass: 'Admin@2026!' },
  { id: 'operator', label: 'Operator', email: 'operator@sinaggrid.ph', pass: 'Operator@2026!' },
  { id: 'viewer', label: 'Viewer', email: 'viewer@sinaggrid.ph', pass: 'Viewer@2026!' },
] as const;

const CITY_LABELS: Record<string, string> = {
  tacloban: 'Tacloban, Leyte',
  ormoc: 'Ormoc, Leyte',
  baybay: 'Baybay, Leyte',
  palo: 'Palo, Leyte',
  maasin: 'Maasin, Southern Leyte',
  manila: 'Metro Manila',
  bulacan: 'Malolos, Bulacan',
  cavite: 'Dasmariñas, Cavite',
  cebu: 'Cebu City',
  davao: 'Davao City',
  iloilo: 'Iloilo City',
  baguio: 'Baguio City',
  cdo: 'Cagayan de Oro',
};

function readConfiguredCityLabel(): string | null {
  try {
    const saved = localStorage.getItem('sinaggrid_city_id');
    if (!saved) return null;
    return CITY_LABELS[saved] ?? null;
  } catch {
    return null;
  }
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.72-.06-1.42-.18-2.09H12v3.95h5.38a4.6 4.6 0 0 1-1.99 3.02v2.57h3.22c1.88-1.73 2.99-4.28 2.99-7.45Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.89 6.61-2.42l-3.22-2.57c-.89.6-2.04.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.07v2.65A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.39 13.84A6 6 0 0 1 6.08 12c0-.64.11-1.27.31-1.84V7.51H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.49l3.32-2.65Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.99c1.47 0 2.79.51 3.83 1.5l2.87-2.87A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.93 5.51l3.32 2.65C7.18 7.75 9.39 5.99 12 5.99Z"
      />
    </svg>
  );
}

function BrandMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 15L11 8" stroke="#F4F6F5" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M7 18L17 8" stroke="#F4F6F5" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M13 18L20 11" stroke="#34D399" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function SolarAsterisk({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="animate-solar-star"
    >
      <path d="M16 3V29" stroke="#F4F6F5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M3 16H29" stroke="#F4F6F5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6.8 6.8L25.2 25.2" stroke="#F4F6F5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M25.2 6.8L6.8 25.2" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function LoginGate({ onAuthenticated }: Props) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedQuick, setSelectedQuick] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<'console' | 'drill'>('console');
  const [error, setError] = useState<string | null>(null);
  const [infoTip, setInfoTip] = useState<string | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [googleProviderState, setGoogleProviderState] = useState<'unknown' | 'enabled' | 'disabled'>('unknown');
  const googleEnabled = googleProviderState !== 'disabled';
  const [configuredCity] = useState<string | null>(() => readConfiguredCityLabel());

  const pwa = usePwaInstall();

  useEffect(() => {
    apiRequest<{ googleEnabled: boolean }>('/auth/providers')
      .then((providers) => setGoogleProviderState(providers.googleEnabled ? 'enabled' : 'disabled'))
      .catch(() => setGoogleProviderState('unknown'));

    const authError = new URLSearchParams(window.location.search).get('auth_error');
    if (authError) {
      const messages: Record<string, string> = {
        google_not_configured: 'Google sign-in is not configured yet.',
        google_cancelled: 'Google sign-in was cancelled.',
        oauth_state_mismatch: 'Google sign-in expired. Please try again.',
        google_unverified_email: 'Google did not confirm this email address.',
        google_auth_failed: 'Google sign-in failed. Please try again.',
      };
      setError(messages[authError] || 'Google sign-in failed. Please try again.');
      setAuthModalOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, submitting]);

  const openAuthModal = (
    nextMode: 'login' | 'register' = 'login',
    intent: 'console' | 'drill' = 'console'
  ) => {
    setMode(nextMode);
    setPendingIntent(intent);
    setError(null);
    setInfoTip(
      intent === 'drill' ? 'Sign in first to launch the Typhoon Brownout simulation.' : null
    );
    setPendingVerificationEmail(null);
    setAuthModalOpen(true);
  };

  const handleInstallClick = async () => {
    if (pwa.canNativeInstall) {
      const outcome = await pwa.triggerNativeInstall();
      if (outcome === 'manual') setShowInstallModal(true);
    } else {
      setShowInstallModal(true);
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
    setInfoTip(null);
    setPendingVerificationEmail(null);
    if (next === 'register') setPassword('');
  };

  const handleQuickDemoLogin = async (acc: (typeof QUICK_ACCOUNTS)[number]) => {
    setSelectedQuick(acc.id);
    setEmail(acc.email);
    setPassword(acc.pass);
    setError(null);
    setInfoTip(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: acc.email, password: acc.pass }),
      });
      onAuthenticated(res.user, undefined, { launchDrill: pendingIntent === 'drill' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoTip(null);
    const trimmedEmail = email.trim();
    const trimmedFullName = fullName.trim();
    const trimmedWorkspaceName = workspaceName.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register') {
      if (trimmedFullName.length < 2) {
        setError('Full Name must be at least 2 characters.');
        return;
      }
      if (trimmedWorkspaceName.length < 2) {
        setError('Project Name must be at least 2 characters.');
        return;
      }
    }
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail, password }),
        });
        onAuthenticated(res.user, undefined, { launchDrill: pendingIntent === 'drill' });
      } else {
        const res = await apiRequest<{
          verificationRequired: boolean;
          email: string;
          starterDevice: StarterDevicePayload;
        }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName: trimmedFullName,
            workspaceName: trimmedWorkspaceName,
            email: trimmedEmail,
            password,
            cityId: 'tacloban',
          }),
        });
        if (res.verificationRequired) {
          setPendingVerificationEmail(res.email);
          setInfoTip('Use Google with this same email to verify your account.');
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ACCOUNT_NOT_FOUND') {
        setMode('register');
        setPassword('');
        setError(null);
        setInfoTip(
          `No account found for ${trimmedEmail}. Sign up below or continue with Google.`
        );
        return;
      }
      if (err instanceof ApiError && (err.code === 'EMAIL_EXISTS' || err.status === 409)) {
        setMode('login');
        setError(null);
        setInfoTip(
          `An account already exists for ${trimmedEmail}. Sign in below or continue with Google.`
        );
        return;
      }
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setPendingVerificationEmail(trimmedEmail);
        setInfoTip('Verify this email with Google before signing in.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAuth = () => {
    if (googleProviderState === 'disabled') {
      setInfoTip(
        'Google sign-in is active on the deployed site (configure GOOGLE_CLIENT_ID locally to test).'
      );
      return;
    }
    window.location.assign('/api/v1/auth/google');
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#040605] text-[#F4F6F5] flex flex-col items-center justify-center px-5 py-6">
      {/* Pure-Code Sculpted Obsidian, Silver-Emerald & Warm Solar-Amber Silk Ribbons */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Sweeping Metallic Silver-Emerald Fold (Upper-Left to Lower-Right) */}
        <div
          className="absolute -top-[28%] -left-[18%] w-[125vw] max-w-[1400px] h-[52vh] rounded-full blur-[54px] animate-ribbon-a"
          style={{
            background:
              'linear-gradient(105deg, rgba(226, 242, 236, 0.26) 0%, rgba(110, 231, 183, 0.22) 28%, rgba(16, 48, 39, 0.12) 60%, transparent 90%)',
          }}
        />
        {/* Warm Solar-Amber Specular Core Behind Glass Frame */}
        <div
          className="absolute top-[22%] left-[18%] w-[64vw] max-w-[760px] h-[38vh] rounded-full blur-[68px] animate-ribbon-b"
          style={{
            background:
              'radial-gradient(ellipse 65% 50% at 50% 50%, rgba(245, 158, 11, 0.34) 0%, rgba(180, 83, 9, 0.18) 46%, transparent 78%)',
          }}
        />
        {/* Deep Silver-Teal Lower Rim Curve */}
        <div
          className="absolute -bottom-[26%] -right-[14%] w-[95vw] max-w-[1100px] h-[48vh] rounded-full blur-[58px] animate-ribbon-a"
          style={{
            background:
              'linear-gradient(125deg, transparent 15%, rgba(52, 211, 153, 0.18) 48%, rgba(226, 240, 236, 0.24) 76%, transparent 98%)',
          }}
        />
        {/* Subtle Matte Film Grain */}
        <div
          className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          }}
        />
      </div>

      {/* Iconic Centered Frosted Glassmorphism Poster Frame */}
      <main className="relative z-10 w-full max-w-[880px]">
        <div
          className="relative w-full min-h-[480px] sm:min-h-[530px] rounded-[30px] border border-white/[0.16] bg-[#0B0F0E]/52 backdrop-blur-2xl p-8 sm:px-16 sm:py-12 flex flex-col justify-between overflow-hidden"
          style={{
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(255, 255, 255, 0.06), 0 36px 90px -24px rgba(0, 0, 0, 0.85)',
          }}
        >
          {/* Whisper-Quiet Optical Specular Glint along Top Glass Rim */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-px w-1/4 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-glass-glint"
          />

          {/* Top Editorial Metadata Row Inside Glass Frame */}
          <div
            className="flex items-center justify-between gap-4 animate-hero-rise"
            style={{ animationDelay: '30ms' }}
          >
            <div className="flex items-center gap-2.5">
              <BrandMark size={19} />
              <span className="font-display text-[14.5px] font-semibold tracking-[-0.02em] text-white">
                SinagGrid<span className="text-[#34D399] ml-1">PH</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => openAuthModal('login', 'console')}
              className="rounded-full border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.10] hover:border-white/30 px-3.5 py-1 font-mono text-[11px] tracking-[0.04em] text-white/90 transition-all cursor-pointer"
            >
              + Sign in
            </button>
          </div>

          {/* Center-Left Big Sculptural Syne Display Headline with Minimal Cascading Wave */}
          <div className="my-8 sm:my-10">
            <h1 className="font-editorial text-[2.75rem] sm:text-[4.1rem] font-bold tracking-[-0.04em] leading-[1.02] sg-headline-wave">
              <span
                className="relative inline-block overflow-hidden pb-1 animate-hero-rise"
                style={{ animationDelay: '100ms' }}
              >
                <span>Autonomous</span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-px w-[46%] bg-gradient-to-r from-transparent via-[#34D399]/65 to-transparent animate-line-wave"
                  style={{ animationDelay: '0.4s' }}
                />
              </span>
              <br />
              <span
                className="relative inline-block overflow-hidden pb-1 animate-hero-rise"
                style={{ animationDelay: '180ms' }}
              >
                <span>solar microgrid</span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-px w-[46%] bg-gradient-to-r from-transparent via-white/55 to-transparent animate-line-wave"
                  style={{ animationDelay: '0.85s' }}
                />
              </span>
              <br />
              <span
                className="relative inline-block overflow-hidden pb-1 opacity-85 animate-hero-rise"
                style={{ animationDelay: '260ms' }}
              >
                <span>intelligence</span>
                <span
                  className="text-[#34D399] animate-soft-breath inline-block"
                  style={{ WebkitTextFillColor: '#34D399' }}
                >
                  .
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-px w-[46%] bg-gradient-to-r from-transparent via-[#34D399]/75 to-transparent animate-line-wave"
                  style={{ animationDelay: '1.3s' }}
                />
              </span>
            </h1>

            <p
              className="mt-6 text-[13.5px] sm:text-[14.5px] font-normal tracking-[0.01em] text-white/60 leading-relaxed animate-hero-rise"
              style={{
                fontFamily: "'Space Grotesk', system-ui, sans-serif",
                animationDelay: '340ms',
              }}
            >
              ESP32 telemetry · 3-tier shedding · 12h storm guard.
            </p>
          </div>

          {/* Bottom Architectural Action Row Inside Glass Frame */}
          <div
            className="pt-6 border-t border-white/[0.10] flex items-center justify-between gap-4 animate-hero-rise"
            style={{ animationDelay: '410ms' }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openAuthModal('login', 'console')}
                className="group rounded-lg bg-[#F4F6F5] hover:bg-white px-5 py-2.5 text-[13px] font-semibold text-[#070908] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Launch Grid</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => openAuthModal('login', 'drill')}
                className="rounded-lg border border-white/[0.14] hover:border-white/[0.32] hover:bg-white/[0.05] px-5 py-2.5 text-[13px] font-medium text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                Storm Mode
              </button>
            </div>

            <SolarAsterisk size={24} />
          </div>
        </div>
      </main>

      {/* Clean Minimal Footer (Shows City Automatically Only After Setup) */}
      <footer className="relative z-10 mt-6">
        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 font-mono text-[10.5px] text-white/50">
          <span className="inline-flex items-center gap-1.5 text-white/75">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-soft-breath" />
            System Online
          </span>
          {configuredCity && (
            <>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span className="text-white/75">{configuredCity}</span>
            </>
          )}
          {!pwa.isInstalled && (
            <>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
              >
                <Download className="h-2.5 w-2.5" />
                Install
              </button>
            </>
          )}
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <a href="/privacy" className="hover:text-white transition-colors">
            Privacy
          </a>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <a href="/terms" className="hover:text-white transition-colors">
            Terms
          </a>
        </div>
      </footer>

      {/* Frosted Glass Sign In / Sign Up Modal (Required Before Entering Console) */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'login' ? 'Sign in to SinagGrid PH' : 'Create SinagGrid PH account'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-md animate-stage-in overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setAuthModalOpen(false);
            }
          }}
        >
          <div
            className="relative w-full max-w-[380px] rounded-2xl border border-white/[0.14] bg-[#0B0F0E]/92 backdrop-blur-2xl p-6 my-auto"
            style={{
              boxShadow:
                'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 32px 80px -20px rgba(0, 0, 0, 0.9)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-white">
                  {mode === 'login' ? 'Sign in' : 'Sign up'}
                </h2>
                <p className="mt-0.5 text-xs text-[#7D8984]">
                  {mode === 'login'
                    ? 'Enter your credentials to access SinagGrid PH.'
                    : 'Create your isolated solar microgrid workspace.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                disabled={submitting}
                aria-label="Close sign in dialog"
                className="h-7 w-7 rounded-md text-[#7D8984] hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            {infoTip && (
              <div className="mt-4 rounded-lg border border-[#34D399]/25 bg-[#34D399]/[0.08] px-3 py-2 text-xs text-[#A7F3D0]">
                {infoTip}
              </div>
            )}

            {pendingVerificationEmail ? (
              <div className="mt-5 space-y-3">
                <p className="text-xs leading-relaxed text-[#9AA8A2]">
                  {googleEnabled ? (
                    <>
                      Continue with Google using{' '}
                      <strong className="text-white">{pendingVerificationEmail}</strong> to verify
                      your account.
                    </>
                  ) : (
                    <>
                      Account created for{' '}
                      <strong className="text-white">{pendingVerificationEmail}</strong>. Use
                      Google on the deployed site or a Demo role below to test locally.
                    </>
                  )}
                </p>
                {googleEnabled && (
                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    className="w-full rounded-lg bg-[#F4F6F5] hover:bg-white py-2.5 text-xs font-medium text-[#070908] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GoogleLogo />
                    Continue with Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingVerificationEmail(null);
                    setMode('login');
                    setInfoTip(null);
                    setError(null);
                  }}
                  className="w-full rounded-lg border border-white/[0.12] py-2 text-xs text-[#C8D1CD] hover:text-white cursor-pointer"
                >
                  Back to Sign in
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleAuth}
                  className="mt-5 w-full rounded-lg border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] py-2.5 px-4 text-[13px] font-medium text-[#F4F6F5] inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <GoogleLogo />
                  <span>Continue with Google</span>
                </button>

                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/[0.08]" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5F6B66]">
                    or
                  </span>
                  <div className="h-px flex-1 bg-white/[0.08]" />
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  {mode === 'register' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#8C9892] mb-1">Full name</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="John Paul"
                          className="w-full rounded-lg border border-white/[0.10] bg-[#070908] focus:border-white/30 focus:outline-none px-3 py-2 text-[13px] text-white placeholder:text-[#525D58] transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#8C9892] mb-1">Project</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={workspaceName}
                          onChange={(e) => setWorkspaceName(e.target.value)}
                          placeholder="Leyte Solar"
                          className="w-full rounded-lg border border-white/[0.10] bg-[#070908] focus:border-white/30 focus:outline-none px-3 py-2 text-[13px] text-white placeholder:text-[#525D58] transition-colors"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-[#8C9892] mb-1">Email</label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@sinaggrid.ph"
                      className="w-full rounded-lg border border-white/[0.10] bg-[#070908] focus:border-white/30 focus:outline-none px-3 py-2 text-[13px] text-white placeholder:text-[#525D58] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#8C9892] mb-1">Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 8 : 6}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'login' ? 'Enter password' : 'Min. 8 characters'}
                        className="w-full rounded-lg border border-white/[0.10] bg-[#070908] focus:border-white/30 focus:outline-none px-3 py-2 pr-9 text-[13px] text-white placeholder:text-[#525D58] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7A75] hover:text-white cursor-pointer transition-colors"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-1 w-full rounded-lg bg-[#F4F6F5] hover:bg-white py-2.5 px-4 text-[13px] font-medium text-[#070908] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>
                      {submitting
                        ? mode === 'login'
                          ? 'Signing in...'
                          : 'Creating account...'
                        : mode === 'login'
                        ? 'Sign in'
                        : 'Sign up'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                    className="w-full rounded-lg border border-white/[0.10] hover:border-white/[0.22] py-2 px-3 text-xs text-[#A7B0AC] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {mode === 'login' ? 'Sign up' : 'Already have an account? Sign in'}
                  </button>
                </form>

                {mode === 'login' && (
                  <div className="mt-4 pt-3.5 border-t border-white/[0.07] flex items-center justify-between font-mono text-[10.5px]">
                    <span className="text-[#5F6B66]">Demo access</span>
                    <div className="flex items-center gap-2.5">
                      {QUICK_ACCOUNTS.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          disabled={submitting}
                          onClick={() => handleQuickDemoLogin(acc)}
                          className={`transition-colors cursor-pointer disabled:opacity-50 ${
                            selectedQuick === acc.id
                              ? 'text-[#34D399]'
                              : 'text-[#8C9892] hover:text-white'
                          }`}
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <InstallAppModal
        open={showInstallModal}
        isIos={pwa.isIos}
        canNativeInstall={pwa.canNativeInstall}
        onNativeInstall={async () => {
          await pwa.triggerNativeInstall();
        }}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
}
