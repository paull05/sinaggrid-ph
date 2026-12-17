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
      <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M7 18L17 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M13 18L20 11" stroke="#34D399" strokeWidth="2.1" strokeLinecap="round" />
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
  const [googleEnabled, setGoogleEnabled] = useState(false);

  const pwa = usePwaInstall();

  useEffect(() => {
    apiRequest<{ googleEnabled: boolean }>('/auth/providers')
      .then((providers) => setGoogleEnabled(providers.googleEnabled))
      .catch(() => setGoogleEnabled(false));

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
      intent === 'drill'
        ? 'Sign in first to launch the Typhoon Brownout drill.'
        : null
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
    if (!googleEnabled) {
      setInfoTip('Google sign-in is active on the deployed site (configure GOOGLE_CLIENT_ID locally to test).');
      return;
    }
    window.location.assign('/api/v1/auth/google');
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#070908] text-[#F4F6F5] flex flex-col justify-between">
      {/* Subtle Minimal Architectural Background (Pure Code, Zero Image, Zero Clutter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 46% 52% at 74% 50%, rgba(52, 211, 153, 0.08) 0%, rgba(16, 48, 39, 0.03) 45%, transparent 74%), radial-gradient(ellipse 44% 38% at 18% 22%, rgba(255, 255, 255, 0.028) 0%, transparent 68%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.09) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 75% 68% at 62% 50%, black 12%, transparent 80%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 68% at 62% 50%, black 12%, transparent 80%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.025] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Crisp Architectural Header */}
      <header className="relative z-10 w-full border-b border-white/[0.07] shrink-0">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark size={19} />
            <span className="font-display text-[14px] font-semibold tracking-[0.04em] uppercase text-white">
              SinagGrid<span className="text-[#34D399] ml-1.5">PH</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#7D8984] hover:text-white transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            )}
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded-md border border-white/[0.15] hover:border-white/[0.35] hover:bg-white/[0.04] px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F4F6F5] transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hardware-Grade Minimalist Command Stage */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center">
        <div className="w-full max-w-6xl mx-auto px-6 sm:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center animate-stage-in">
          {/* Left: Commanding Minimal Typography */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.22em] text-[#7D8984] mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              <span>LEYTE MICROGRID · REGION VIII</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl xl:text-[3.85rem] font-semibold tracking-[-0.045em] leading-[1.02] text-[#F6F8F7]">
              Precision solar
              <span className="block text-[#8C9892]">microgrid control.</span>
            </h1>

            <p className="mt-6 text-[14.5px] sm:text-[15.5px] text-[#838F8A] leading-relaxed max-w-[440px]">
              Real-time ESP32 telemetry, autonomous 3-tier priority load shedding, and 12-hour
              storm guard.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openAuthModal('login', 'console')}
                className="group rounded-md bg-[#F4F6F5] hover:bg-white px-5.5 py-3 font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-[#070908] inline-flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <span>Open Console</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => openAuthModal('login', 'drill')}
                className="rounded-md border border-white/[0.15] hover:border-white/[0.35] hover:bg-white/[0.04] px-5.5 py-3 font-mono text-[12px] font-medium uppercase tracking-[0.1em] text-[#DDE4E1] transition-colors cursor-pointer"
              >
                Typhoon Drill
              </button>
            </div>
          </div>

          {/* Right: Precision Aerospace-Grade Solar Telemetry Instrument Dial (Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 flex-col items-center justify-center">
            <div className="group relative w-[340px] h-[340px] flex items-center justify-center">
              <svg
                viewBox="0 0 340 340"
                shapeRendering="geometricPrecision"
                className="w-full h-full"
                aria-hidden="true"
              >
                <defs>
                  {/* Subtle Conical Sweep Trail Gradient */}
                  <linearGradient id="dialSweepWedge" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="rgba(52, 211, 153, 0.22)" />
                    <stop offset="55%" stopColor="rgba(52, 211, 153, 0.05)" />
                    <stop offset="100%" stopColor="rgba(52, 211, 153, 0)" />
                  </linearGradient>
                  {/* Crisp Reserve Arc Gradient */}
                  <linearGradient id="reserveArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6EE7B7" />
                    <stop offset="50%" stopColor="#34D399" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                </defs>

                {/* Outer Hairline Bezel */}
                <circle
                  cx="170"
                  cy="170"
                  r="162"
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />

                {/* 72 Precision Vernier Calibration Ticks */}
                {Array.from({ length: 72 }).map((_, i) => {
                  const angle = (i * 5 * Math.PI) / 180;
                  const cardinal = i % 18 === 0;
                  const major = i % 6 === 0;
                  const r1 = cardinal ? 140 : major ? 145 : 150;
                  const r2 = 156;
                  const x1 = 170 + r1 * Math.cos(angle);
                  const y1 = 170 + r1 * Math.sin(angle);
                  const x2 = 170 + r2 * Math.cos(angle);
                  const y2 = 170 + r2 * Math.sin(angle);
                  return (
                    <line
                      key={i}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={
                        cardinal
                          ? 'rgba(255,255,255,0.45)'
                          : major
                          ? 'rgba(255,255,255,0.22)'
                          : 'rgba(255,255,255,0.07)'
                      }
                      strokeWidth={cardinal ? 1.4 : major ? 1 : 0.75}
                    />
                  );
                })}

                {/* Counter-Rotating Precision Orbital Track */}
                <g className="animate-dial-counter">
                  <circle
                    cx="170"
                    cy="170"
                    r="134"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="1"
                    strokeDasharray="2 10 18 10"
                  />
                  <circle cx="170" cy="36" r="1.8" fill="rgba(255,255,255,0.55)" />
                  <circle cx="170" cy="304" r="1.8" fill="rgba(52,211,153,0.55)" />
                </g>

                {/* Base Reserve Track Ring */}
                <circle
                  cx="170"
                  cy="170"
                  r="120"
                  fill="none"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="2.5"
                />

                {/* Active LiFePO4 Reserve Arc (88%) */}
                <circle
                  cx="170"
                  cy="170"
                  r="120"
                  fill="none"
                  stroke="url(#reserveArcGrad)"
                  strokeWidth="3"
                  strokeDasharray="663 754"
                  strokeLinecap="round"
                  transform="rotate(-90 170 170)"
                />

                {/* Inner Active PV Solar Input Ring (GPU-Composited Silky Rotation) */}
                <circle
                  cx="170"
                  cy="170"
                  r="105"
                  fill="none"
                  stroke="rgba(245,158,11,0.14)"
                  strokeWidth="1"
                />
                <g className="animate-solar-orbit">
                  <circle
                    cx="170"
                    cy="170"
                    r="105"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.4"
                    strokeDasharray="18 14 4 14"
                    strokeLinecap="round"
                    strokeOpacity="0.68"
                  />
                </g>

                {/* Inner Core Precision Hairline Ring + Crosshairs */}
                <circle
                  cx="170"
                  cy="170"
                  r="86"
                  fill="rgba(10, 15, 13, 0.55)"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1"
                />
                <g stroke="rgba(255,255,255,0.12)" strokeWidth="0.8">
                  <line x1="170" y1="78" x2="170" y2="86" />
                  <line x1="170" y1="254" x2="170" y2="262" />
                  <line x1="78" y1="170" x2="86" y2="170" />
                  <line x1="254" y1="170" x2="262" y2="170" />
                </g>

                {/* Rotating Radar Sweep Wedge + Razor Needle */}
                <g className="animate-dial-sweep">
                  {/* Conical Sweep Trail (42deg wedge behind needle) */}
                  <path
                    d="M 170 170 L 170 30 A 140 140 0 0 0 76 66 Z"
                    fill="url(#dialSweepWedge)"
                  />
                  {/* Razor-Sharp Sweep Needle */}
                  <line
                    x1="170"
                    y1="86"
                    x2="170"
                    y2="24"
                    stroke="rgba(244,246,245,0.85)"
                    strokeWidth="1.2"
                  />
                  <circle cx="170" cy="30" r="2.6" fill="#34D399" />
                  <circle cx="170" cy="30" r="6" fill="none" stroke="#34D399" strokeOpacity="0.35" />
                </g>
              </svg>

              {/* Center Instrument Readout */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-[#6E7A75]">
                  SG-HOUSE-01
                </span>
                <div className="mt-0.5 font-display text-[3.1rem] leading-none font-medium tracking-[-0.04em] text-white tabular-nums transition-transform duration-300 group-hover:scale-[1.03]">
                  88<span className="text-lg text-[#6E7A75] ml-0.5">%</span>
                </div>
                <span className="mt-2 inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#34D399]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-soft-breath" />
                  LiFePO4 BUS
                </span>
              </div>
            </div>

            {/* Clean Hairline Spec Row Beneath Dial */}
            <div className="mt-3 w-[312px] grid grid-cols-3 border-t border-white/[0.08] pt-3.5 text-center font-mono">
              <div>
                <div className="text-[9px] uppercase tracking-[0.14em] text-[#636F6A]">SOLAR</div>
                <div className="mt-0.5 text-[11.5px] text-[#F59E0B]">14.2V</div>
              </div>
              <div className="border-x border-white/[0.07]">
                <div className="text-[9px] uppercase tracking-[0.14em] text-[#636F6A]">TIER 1</div>
                <div className="mt-0.5 text-[11.5px] text-[#34D399]">LOCKED</div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-[0.14em] text-[#636F6A]">EDGE</div>
                <div className="mt-0.5 text-[11.5px] text-white">ESP32</div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Clean Minimal Footer Rail */}
      <footer className="relative z-10 w-full border-t border-white/[0.07] shrink-0">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 py-4 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#636F6A]">
          <span className="inline-flex items-center gap-2 text-[#9AA8A2]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            SYSTEM ONLINE
          </span>

          <div className="flex items-center gap-5">
            <a href="/privacy" className="hover:text-white transition-colors">
              Privacy
            </a>
            <a href="/terms" className="hover:text-white transition-colors">
              Terms
            </a>
            <span className="text-[#4B5551]">v2.2</span>
          </div>
        </div>
      </footer>

      {/* Clean Minimal Sign In / Create Account Modal */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'login' ? 'Sign in to SinagGrid PH' : 'Create SinagGrid PH workspace'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#040605]/82 backdrop-blur-sm animate-stage-in overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setAuthModalOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-[380px] rounded-xl border border-white/[0.10] bg-[#0B0E0D] p-6 shadow-2xl my-auto">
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
                      Google on the deployed site, Passkey, or a Demo role below to test locally.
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
                  className="mt-5 w-full rounded-lg border border-white/[0.12] bg-white/[0.03] hover:bg-white/[0.07] py-2.5 px-4 text-[13px] font-medium text-[#F4F6F5] inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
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
