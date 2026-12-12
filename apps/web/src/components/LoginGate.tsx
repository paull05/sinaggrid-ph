import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Download, Eye, EyeOff, X } from 'lucide-react';
import { API_BASE, apiRequest, type AuthUser, type StarterDevicePayload } from '../lib/api';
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

export function LoginGate({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [email, setEmail] = useState('admin@sinaggrid.ph');
  const [password, setPassword] = useState('');
  const [selectedQuick, setSelectedQuick] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<
    'fullName' | 'workspaceName' | 'email' | 'password' | null
  >(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleCallbackUrl, setGoogleCallbackUrl] = useState('');
  const [showGoogleSetupModal, setShowGoogleSetupModal] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const pwa = usePwaInstall();

  useEffect(() => {
    apiRequest<{ googleEnabled: boolean; callbackUrl: string }>('/auth/providers')
      .then((res) => {
        setGoogleEnabled(res.googleEnabled);
        setGoogleCallbackUrl(res.callbackUrl);
      })
      .catch(() => {
        // ignore if offline
      });

    const params = new URLSearchParams(window.location.search);
    const authErr = params.get('auth_error');
    if (authErr) {
      const messages: Record<string, string> = {
        google_cancelled: 'Google sign-in was cancelled.',
        google_not_configured: 'Google OAuth keys are not configured yet — click Continue with Google for the 2-minute setup guide.',
        oauth_state_mismatch: 'Security state expired. Please try Continue with Google again.',
        google_unverified_email: 'Your Google account email must be verified to sign in.',
      };
      setError(messages[authErr] ?? 'Google sign-in could not be completed. Please try again.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleGoogleContinue = () => {
    setError(null);
    if (googleEnabled) {
      window.location.href = `${API_BASE}/api/v1/auth/google`;
    } else {
      setShowGoogleSetupModal(true);
    }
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
    if (next === 'register' && email === 'admin@sinaggrid.ph') {
      setEmail('');
      setPassword('');
      setSelectedQuick(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ user: AuthUser; starterDevice: StarterDevicePayload }>(
          '/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({
              fullName,
              workspaceName,
              email,
              password,
              cityId: 'tacloban',
            }),
          }
        );
        onAuthenticated(res.user, res.starterDevice);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#090C0B] text-[#F2F5F4] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Desktop-Only Editorial Panel (Hidden on Phones so Sign-In/Sign-Up Appears Instantly!) */}
      <section className="hidden lg:flex lg:col-span-7 relative sg-map-atmosphere p-12 xl:p-16 flex-col justify-between lg:border-r border-white/[0.07] overflow-hidden">
        {/* Subtle Real Philippines Archipelago Silhouette + Scanline + Live Leyte Beacon */}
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

          {/* Live Telemetry Beacon on Leyte */}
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

        {/* Top Minimal Brand Lockup with Self-Drawing Diagonal Mark */}
        <div className="relative z-10 flex items-center justify-between animate-open-1">
          <div className="flex items-center gap-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path
                d="M7 18L17 8"
                stroke="#F2F5F4"
                strokeWidth="2.1"
                strokeLinecap="round"
                className="animate-brand-stroke"
                style={{ animationDelay: '90ms' }}
              />
              <path
                d="M13 18L20 11"
                stroke="#34D399"
                strokeWidth="2.1"
                strokeLinecap="round"
                className="animate-brand-stroke"
                style={{ animationDelay: '180ms' }}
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

        {/* Center Minimal Typography */}
        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <div className="animate-open-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7C8883] mb-4">
              Multi-Project Solar Microgrid Platform
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-light tracking-[-0.035em] leading-[1.08] text-white">
              Precision solar power for Philippine grids.
            </h1>
            <p className="mt-5 text-[13.5px] text-[#7C8883] leading-relaxed max-w-md">
              Manage isolated solar projects under one account — live ESP32 telemetry, 3-tier
              brownout load-shedding, 12-hour typhoon intelligence, and installable desktop &amp; mobile control.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-6 pt-6 border-t border-white/[0.08] max-w-md animate-open-3">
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
                PWA<span className="text-sm text-[#7C8883] ml-1">app</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">Desktop &amp; mobile</div>
            </div>
          </div>
        </div>

        {/* Bottom Subtle Metadata */}
        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-[#5B6661] animate-open-3">
          <span>SINAGGRID PHILIPPINES · PLATFORM v2.1</span>
          <span>POSTGRESQL 16 · WORKSPACE ISOLATED</span>
        </div>
      </section>

      {/* Right: Crisp Matte Charcoal Auth Gate (Zero-Scroll 100dvh Locked on Phone & Balanced on Laptop!) */}
      <section className="lg:col-span-5 relative h-full flex flex-col items-center justify-center lg:justify-between bg-[#090C0B] lg:bg-[#0B0E0D] px-4 py-3 lg:py-10 sm:px-12 overflow-hidden">
        {/* Subtle Precision Dot-Matrix & Architectural Crosshair Hairlines (Desktop Right Side) */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.055) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div aria-hidden="true" className="hidden lg:block pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/[0.04]" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-white/[0.04]" />
        </div>

        {/* Desktop Top Symmetrical Status Bar */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[396px] items-center justify-between font-mono text-[10px] tracking-wider text-[#6E7A75] animate-open-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            TLS 1.3 · ENCRYPTED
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

        {/* Compact Native Mobile Brand Header (Visible ONLY on Phones < lg) */}
        <div className="lg:hidden w-full max-w-[372px] mb-3 px-1 flex items-center justify-between animate-open-1 shrink-0">
          <div className="flex items-center gap-2">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path d="M7 18L17 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path d="M13 18L20 11" stroke="#34D399" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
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

        {/* Precision Outer Corner Brackets Wrapper */}
        <div className="relative w-full max-w-[372px] sm:max-w-[396px] p-1 sm:p-2 animate-corner-frame shrink-0">
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute top-0 left-0 h-3 w-3 border-t border-l border-white/25 rounded-tl-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute top-0 right-0 h-3 w-3 border-t border-r border-white/25 rounded-tr-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b border-l border-white/25 rounded-bl-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b border-r border-white/25 rounded-br-sm" />

          <div className="relative w-full rounded-2xl sg-card p-5 sm:p-7 overflow-hidden animate-open-card">
            {/* Continuous Subtle 1.5px Top Border Emerald Trace */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden"
            >
              <div
                className="h-full w-full opacity-0 animate-hairline-trace"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(52, 211, 153, 0.85), transparent)',
                }}
              />
            </div>

            {/* Clean Segmented Mode Switcher: Sign In vs Create Account */}
            <div className="animate-field-1">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#090C0B] p-1 border border-white/[0.08] mb-4">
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

              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl sm:text-2xl font-light tracking-[-0.025em] text-white">
                  {mode === 'login' ? 'Welcome back' : 'Register workspace'}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-0.5 font-mono text-[9.5px] text-[#8C9892]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  {mode === 'login' ? 'RBAC' : 'ISOLATED'}
                </span>
              </div>
              <p className="text-[11.5px] text-[#7C8883] mt-0.5">
                {mode === 'login'
                  ? 'Access your SinagGrid projects and ESP32 nodes.'
                  : '1 account can manage multiple isolated solar projects.'}
              </p>
            </div>

            {error && (
              <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                {error}
              </div>
            )}

            {/* Official Continue with Google OAuth 2.0 Button */}
            <div className="mt-3.5 animate-field-2">
              <button
                type="button"
                onClick={handleGoogleContinue}
                className="w-full rounded-xl border border-white/[0.11] bg-[#090C0B] hover:bg-white/[0.05] hover:border-white/25 py-2 px-4 text-xs sm:text-[13px] font-medium text-white inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.12A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.26A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.26V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.12z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.78c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.12C6.23 6.89 8.88 4.78 12 4.78z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="my-3 flex items-center gap-2.5">
                <div className="h-px flex-1 bg-white/[0.08]" />
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#5B6661]">
                  or with email
                </span>
                <div className="h-px flex-1 bg-white/[0.08]" />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-2.5">
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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

              <div className="animate-field-2">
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
                    setSelectedQuick(null);
                  }}
                  placeholder="you@domain.ph"
                  className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                />
              </div>

              <div className="animate-field-3">
                <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1">
                  <span>{mode === 'login' ? 'Password' : 'Password (min 8 chars)'}</span>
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
                      setSelectedQuick(null);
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

              <div className="animate-field-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="group w-full rounded-xl bg-white hover:bg-[#E6ECE9] active:scale-[0.99] py-2.5 px-4 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? mode === 'login'
                        ? 'Signing in...'
                        : 'Creating project...'
                      : mode === 'login'
                      ? 'Continue'
                      : 'Create Account & Project'}
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </form>

            {mode === 'login' ? (
              <div className="mt-5 pt-4 border-t border-white/[0.07] animate-field-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C8883]">
                    Demo Sandbox
                  </span>
                  <span className="font-mono text-[10px] text-[#5B6661]">Click to fill</span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#090C0B] p-1 border border-white/[0.07]">
                  {QUICK_ACCOUNTS.map((acc) => {
                    const active = selectedQuick === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword(acc.pass);
                          setSelectedQuick(acc.id);
                          setError(null);
                        }}
                        className={`rounded-lg py-1.5 font-mono text-[10.5px] font-medium transition-all cursor-pointer ${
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
            ) : (
              <div className="mt-4 pt-3 border-t border-white/[0.07] font-mono text-[10px] text-[#7C8883] leading-relaxed">
                Your new workspace gets its own isolated fleet, audit log, and starter ESP32 API key automatically.
              </div>
            )}
          </div>
        </div>

        {/* Desktop Bottom Symmetrical Security Strip */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[396px] items-center justify-between font-mono text-[10px] text-[#5B6661] animate-open-3">
          <span>HTTPONLY JWT · SCRYPT</span>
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

      {/* Google OAuth 2.0 2-Minute Setup Modal (Only Shown Until GOOGLE_CLIENT_ID + SECRET Are Added) */}
      {showGoogleSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl sg-card-elevated overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-white">Enable Google Sign-In (Free)</h2>
                <p className="font-mono text-[10px] text-[#7C8883]">
                  REAL GOOGLE OAUTH 2.0 · READY TO ACTIVATE
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleSetupModal(false)}
                className="text-[#7C8883] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs text-[#9AA8A2]">
              <p className="leading-relaxed">
                Google OAuth 2.0 is already built into SinagGrid PH! To activate live Google sign-in:
              </p>
              <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Open <span className="font-mono text-white">console.cloud.google.com</span> →{' '}
                  <span className="text-white">APIs &amp; Services → Credentials → Create OAuth Client ID (Web)</span>.
                </li>
                <li>
                  Add these <span className="text-white">Authorized redirect URIs</span>:
                </li>
              </ol>
              <div className="rounded-xl border border-white/[0.09] bg-[#090C0B] p-3 font-mono text-[10.5px] text-[#D4DFDA] space-y-1 break-all">
                <div>{googleCallbackUrl || 'http://localhost:5174/api/v1/auth/google/callback'}</div>
                <div>https://sinaggrid-ph.onrender.com/api/v1/auth/google/callback</div>
              </div>
              <p className="leading-relaxed">
                3. Paste <span className="font-mono text-[#34D399]">GOOGLE_CLIENT_ID</span> and{' '}
                <span className="font-mono text-[#34D399]">GOOGLE_CLIENT_SECRET</span> into your{' '}
                <span className="font-mono text-white">.env</span> (local) and{' '}
                <span className="text-white">Render Environment Variables</span>.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `http://localhost:5174/api/v1/auth/google/callback\nhttps://sinaggrid-ph.onrender.com/api/v1/auth/google/callback`
                      );
                      setCopiedUri(true);
                      setTimeout(() => setCopiedUri(false), 2000);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#090C0B] hover:border-white/30 px-3 py-2 text-xs text-white cursor-pointer"
                >
                  {copiedUri ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUri ? 'Copied URIs!' : 'Copy Redirect URIs'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGoogleSetupModal(false)}
                  className="rounded-xl bg-white hover:bg-[#E6ECE9] px-4 py-2 text-xs font-semibold text-[#090C0B] cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
