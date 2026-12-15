import React, { useEffect, useState } from 'react';
import { ArrowRight, Download, Eye, EyeOff, Fingerprint } from 'lucide-react';
import { ApiError, apiRequest, type AuthUser, type StarterDevicePayload } from '../lib/api';
import {
  isPasskeySupported,
  registerPasskeyCredential,
  signInWithPasskey,
} from '../lib/passkey';
import { latLonToPhSvg, PH_ARCHIPELAGO_PATHS, PH_VIEWBOX_H, PH_VIEWBOX_W } from '../lib/phMapGeo';
import { usePwaInstall } from '../lib/pwa';
import { InstallAppModal } from './InstallAppModal';

interface Props {
  onAuthenticated: (user: AuthUser, starterDevice?: StarterDevicePayload) => void;
}

const QUICK_ACCOUNTS = [
  { id: 'admin', label: 'Admin', email: 'admin@sinaggrid.ph', pass: 'Admin@2026!' },
  { id: 'operator', label: 'Operator', email: 'operator@sinaggrid.ph', pass: 'Operator@2026!' },
  { id: 'viewer', label: 'Viewer', email: 'viewer@sinaggrid.ph', pass: 'Viewer@2026!' },
] as const;

const LEYTE_PT = latLonToPhSvg(11.2447, 125.0038);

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

export function LoginGate({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedQuick, setSelectedQuick] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<
    'fullName' | 'workspaceName' | 'email' | 'password' | null
  >(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoTip, setInfoTip] = useState<string | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  const pwa = usePwaInstall();
  const passkeyAvailable = isPasskeySupported();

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
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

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
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasskeyAction = async () => {
    setError(null);
    setInfoTip(null);

    if (mode === 'register') {
      if (fullName.trim().length < 2 || workspaceName.trim().length < 2 || !email.includes('@')) {
        setInfoTip('Enter your Full Name, Project Name, and Email first, then tap Create with Passkey.');
        return;
      }
      setPasskeyBusy(true);
      try {
        const res = await registerPasskeyCredential({
          fullName: fullName.trim(),
          workspaceName: workspaceName.trim(),
          email: email.trim(),
          cityId: 'tacloban',
        });
        onAuthenticated(res.user, res.starterDevice);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Passkey registration cancelled or failed.');
      } finally {
        setPasskeyBusy(false);
      }
      return;
    }

    setPasskeyBusy(true);
    try {
      const user = await signInWithPasskey(email.trim() || undefined);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey sign-in cancelled or failed.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoTip(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{
          verificationRequired: boolean;
          email: string;
          starterDevice: StarterDevicePayload;
        }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            workspaceName,
            email,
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
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setPendingVerificationEmail(email.trim());
        setInfoTip('Verify this email with Google before signing in.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAuth = () => {
    window.location.assign('/api/v1/auth/google');
  };

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] overflow-y-auto lg:overflow-hidden bg-[#090C0B] text-[#F2F5F4] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Desktop-Only Editorial Panel (Hidden on Phones so Sign-In Appears Instantly!) */}
      <section className="hidden lg:flex lg:col-span-7 relative sg-map-atmosphere p-12 xl:p-16 flex-col justify-between lg:border-r border-white/[0.07] overflow-hidden">
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${PH_VIEWBOX_W} ${PH_VIEWBOX_H}`}
          className="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 w-[540px] h-[540px] opacity-65"
        >
          <defs>
            <clipPath id="loginPhMask">
              {PH_ARCHIPELAGO_PATHS.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </clipPath>
            <linearGradient id="loginScanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
              <stop offset="75%" stopColor="#34D399" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.38" />
            </linearGradient>
          </defs>

          <g fill="rgba(52, 211, 153, 0.05)" stroke="rgba(52, 211, 153, 0.22)" strokeWidth="0.9">
            {PH_ARCHIPELAGO_PATHS.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>

          <g clipPath="url(#loginPhMask)">
            <rect
              x="170"
              y="0"
              width="310"
              height="38"
              fill="url(#loginScanGrad)"
              className="animate-map-scan"
            />
          </g>

          <circle
            cx={LEYTE_PT.x}
            cy={LEYTE_PT.y}
            r="14"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.1"
            className="animate-map-ripple"
          />
          <circle
            cx={LEYTE_PT.x}
            cy={LEYTE_PT.y}
            r="14"
            fill="none"
            stroke="#34D399"
            strokeWidth="0.9"
            className="animate-map-ripple-delay"
          />
          <circle cx={LEYTE_PT.x} cy={LEYTE_PT.y} r="3.5" fill="#34D399" />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path
                d="M7 18L17 8"
                stroke="#F2F5F4"
                strokeWidth="2.1"
                strokeLinecap="round"
                className="animate-brand-stroke"
              />
              <path
                d="M13 18L20 11"
                stroke="#34D399"
                strokeWidth="2.1"
                strokeLinecap="round"
                className="animate-brand-stroke"
              />
            </svg>
            <span className="font-display text-base font-medium tracking-[-0.02em] text-white">
              SinagGrid<span className="text-[#7C8883] ml-1 font-normal">PH</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] border border-white/[0.08] px-3 py-1 font-mono text-[10px] text-[#8C9892]">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-live-beacon absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#34D399]" />
            </span>
            LEYTE · REGION VIII
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7C8883] mb-4">
              Multi-Project Solar Microgrid Platform
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-light tracking-[-0.035em] leading-[1.08] text-white">
              Precision solar power for Philippine grids.
            </h1>
            <p className="mt-5 text-[13.5px] text-[#7C8883] leading-relaxed max-w-md">
              Secure Google-verified access, isolated project workspaces, live ESP32 telemetry,
              and 12-hour Philippine weather intelligence.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-6 pt-6 border-t border-white/[0.08] max-w-md">
            <div>
              <div className="text-2xl font-light tracking-tight text-white">
                3<span className="text-sm text-[#7C8883] ml-1">tiers</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">Priority shedding</div>
            </div>
            <div>
              <div className="text-2xl font-light tracking-tight text-white">
                Multi<span className="text-sm text-[#7C8883] ml-1">org</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">Isolated projects</div>
            </div>
            <div>
              <div className="text-2xl font-light tracking-tight text-white">
                0<span className="text-sm text-[#7C8883] ml-1">sec</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">Instant app boot</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-[#5B6661]">
          <span>SINAGGRID PHILIPPINES · PLATFORM v2.2</span>
          <span>GOOGLE OAUTH · POSTGRESQL 16</span>
        </div>
      </section>

      {/* Right: Instant-Render Matte Charcoal Auth Gate (Responsive across phones & laptops!) */}
      <section className="lg:col-span-5 relative min-h-[100dvh] lg:min-h-0 lg:h-full flex flex-col items-center justify-center lg:justify-between bg-[#090C0B] lg:bg-[#0B0E0D] px-4 py-6 lg:py-10 sm:px-12 overflow-y-auto lg:overflow-hidden">
        {/* Desktop Top Symmetrical Status Bar */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[396px] items-center justify-between font-mono text-[10px] tracking-wider text-[#6E7A75]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            SECURE WORKSPACE ACCESS
          </span>
          {!pwa.isInstalled ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/[0.08] hover:bg-[#34D399]/[0.15] px-2.5 py-0.5 text-[10px] text-[#34D399] transition-colors cursor-pointer"
            >
              <Download className="h-2.5 w-2.5" />
              INSTALL APP
            </button>
          ) : (
            <span>APP MODE ACTIVE</span>
          )}
        </div>

        {/* Compact Native Mobile Brand Header */}
        <div className="lg:hidden w-full max-w-[372px] mb-3 px-1 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M7 18L17 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M13 18L20 11" stroke="#34D399" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
            <span className="font-display text-sm font-medium text-white">
              SinagGrid<span className="text-[#7C8883] ml-1 font-normal">PH</span>
            </span>
          </div>
          {!pwa.isInstalled ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/[0.08] px-2.5 py-0.5 font-mono text-[9.5px] text-[#34D399] cursor-pointer"
            >
              <Download className="h-2.5 w-2.5" />
              Install App
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] px-2.5 py-0.5 font-mono text-[9px] text-[#8C9892]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              APP READY
            </span>
          )}
        </div>

        <div className="relative w-full max-w-[372px] sm:max-w-[396px] shrink-0">
          <div className="relative w-full rounded-2xl sg-card p-5 sm:p-6 overflow-hidden">

            <div>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#090C0B] p-1 border border-white/[0.08] mb-3.5">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#090C0B] font-semibold'
                      : 'text-[#8C9892] hover:text-white'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#090C0B] font-semibold'
                      : 'text-[#8C9892] hover:text-white'
                  }`}
                >
                  Create account
                </button>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-light tracking-[-0.025em] text-white">
                {mode === 'login' ? 'Sign in to your workspace' : 'Create your workspace'}
              </h2>
            </div>

            {error && (
              <div className="mt-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                {error}
              </div>
            )}

            {infoTip && (
              <div className="mt-2.5 rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 px-3 py-2 text-[11.5px] text-[#A7F3D0]">
                {infoTip}
              </div>
            )}

            {pendingVerificationEmail ? (
              <div className="mt-4 rounded-xl border border-[#34D399]/30 bg-[#34D399]/[0.08] p-4 space-y-2.5">
                <p className="text-sm font-medium text-white">Verify your email</p>
                {googleEnabled ? (
                  <>
                    <p className="text-[12px] leading-relaxed text-[#A7B0AC]">
                      Continue with Google using <strong className="text-white">{pendingVerificationEmail}</strong>.
                      Google confirms that this email belongs to you.
                    </p>
                    <button
                      type="button"
                      onClick={handleGoogleAuth}
                      className="w-full rounded-xl bg-white hover:bg-[#E6ECE9] py-2.5 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <GoogleLogo />
                      Continue with Google
                    </button>
                  </>
                ) : (
                  <p className="text-[12px] leading-relaxed text-[#A7B0AC]">
                    Account created for <strong className="text-white">{pendingVerificationEmail}</strong>.
                    Google OAuth verification is not configured on this local instance — for offline or defense testing, use the{' '}
                    <strong className="text-white">Instant Demo Sandbox</strong> or register directly with{' '}
                    <strong className="text-white">Biometric Passkey</strong>.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingVerificationEmail(null);
                    setMode('login');
                    setInfoTip(null);
                    setError(null);
                  }}
                  className="w-full rounded-lg border border-white/[0.10] py-2 text-xs text-[#C8D1CD] hover:text-white cursor-pointer"
                >
                  Back to Sign in / Demo Sandbox
                </button>
              </div>
            ) : (
              <>
            {googleEnabled && (
              <button
                type="button"
                onClick={handleGoogleAuth}
                className="mt-3.5 w-full rounded-xl border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.08] py-2.5 px-4 text-xs sm:text-[13px] font-medium text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <GoogleLogo />
                Continue with Google
              </button>
            )}

            {googleEnabled && (
              <div className="my-3 flex items-center gap-2.5">
                <div className="h-px flex-1 bg-white/[0.08]" />
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#5B6661]">
                  or email
                </span>
                <div className="h-px flex-1 bg-white/[0.08]" />
              </div>
            )}

            <form onSubmit={handleSubmit} className={mode === 'register' ? 'mt-3.5 space-y-2.5' : 'space-y-2.5'}>
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1">
                      <span>Full Name</span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full transition-opacity duration-200 ${
                          focusedField === 'fullName' ? 'bg-[#34D399] opacity-100' : 'opacity-0'
                        }`}
                      />
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onFocus={() => setFocusedField('fullName')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="John Paul"
                      className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3 py-2 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1">
                      <span>Project Name</span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full transition-opacity duration-200 ${
                          focusedField === 'workspaceName' ? 'bg-[#34D399] opacity-100' : 'opacity-0'
                        }`}
                      />
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={workspaceName}
                      onFocus={() => setFocusedField('workspaceName')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="Leyte Home Solar"
                      className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3 py-2 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1">
                  <span>Email</span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-opacity duration-200 ${
                      focusedField === 'email' ? 'bg-[#34D399] opacity-100' : 'opacity-0'
                    }`}
                  />
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                  }}
                  placeholder="you@domain.ph"
                  className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1">
                  <span>
                    {mode === 'login' ? 'Password' : 'Password (minimum 8 characters)'}
                  </span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-opacity duration-200 ${
                      focusedField === 'password' ? 'bg-[#34D399] opacity-100' : 'opacity-0'
                    }`}
                  />
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => {
                      setPassword(e.target.value);
                    }}
                    placeholder={mode === 'login' ? 'Enter password' : 'Create a strong password'}
                    className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2 pr-10 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C8883] hover:text-white cursor-pointer transition-colors"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <button
                  type="submit"
                  disabled={submitting || passkeyBusy}
                  className="group w-full rounded-xl bg-white hover:bg-[#E6ECE9] active:scale-[0.99] py-2.5 px-4 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? mode === 'login'
                        ? 'Signing in...'
                        : 'Creating project...'
                      : mode === 'login'
                      ? 'Continue'
                      : 'Create workspace'}
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                {passkeyAvailable && (
                  <button
                    type="button"
                    disabled={passkeyBusy || submitting}
                    onClick={handlePasskeyAction}
                    className="w-full rounded-xl border border-[#34D399]/30 bg-[#34D399]/[0.07] hover:bg-[#34D399]/[0.14] py-2 px-4 text-xs font-medium text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Fingerprint className="h-3.5 w-3.5 text-[#34D399]" />
                    <span>
                      {passkeyBusy
                        ? mode === 'register'
                          ? 'Setting up Passkey...'
                          : 'Verifying Passkey...'
                        : mode === 'register'
                        ? 'Create account with Passkey'
                        : 'Sign in with Biometric Passkey'}
                    </span>
                  </button>
                )}
              </div>
            </form>

            {mode === 'login' && (
              <div className="mt-4 pt-3.5 border-t border-white/[0.07]">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C8883]">
                    Instant Demo Sandbox
                  </span>
                  <span className="font-mono text-[10px] text-[#34D399]">1-click launch</span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#090C0B] p-1 border border-white/[0.07]">
                  {QUICK_ACCOUNTS.map((acc) => {
                    const active = selectedQuick === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={submitting || passkeyBusy}
                        onClick={() => handleQuickDemoLogin(acc)}
                        className={`rounded-lg py-1.5 font-mono text-[10.5px] font-medium transition-all cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'bg-white text-[#090C0B] font-semibold'
                            : 'text-[#8C9892] hover:text-white hover:bg-white/[0.04]'
                        }`}
                      >
                        {acc.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

              </>
            )}
          </div>
        </div>

        {/* Desktop Bottom Symmetrical Security Strip */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[396px] items-center justify-between font-mono text-[10px] text-[#5B6661]">
          <span>GOOGLE OAUTH · HTTPONLY JWT</span>
          <span>AUDIT LOG ACTIVE</span>
        </div>
      </section>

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
