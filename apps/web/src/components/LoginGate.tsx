import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { apiRequest, type AuthUser } from '../lib/api';
import { latLonToPhSvg, PH_ARCHIPELAGO_PATHS, PH_VIEWBOX_H, PH_VIEWBOX_W } from '../lib/phMapGeo';

interface Props {
  onAuthenticated: (user: AuthUser) => void;
}

const QUICK_ACCOUNTS = [
  { id: 'admin', label: 'Admin', email: 'admin@sinaggrid.ph', pass: 'Admin@2026!' },
  { id: 'operator', label: 'Operator', email: 'operator@sinaggrid.ph', pass: 'Operator@2026!' },
  { id: 'viewer', label: 'Viewer', email: 'viewer@sinaggrid.ph', pass: 'Viewer@2026!' },
] as const;

const LEYTE_PT = latLonToPhSvg(11.2447, 125.0038);

export function LoginGate({ onAuthenticated }: Props) {
  const [email, setEmail] = useState('admin@sinaggrid.ph');
  const [password, setPassword] = useState('');
  const [selectedQuick, setSelectedQuick] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#090C0B] text-[#F2F5F4] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Desktop-Only Editorial Panel (Hidden on Phones so Sign-In Appears Instantly!) */}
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
              Autonomous Microgrid Control
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-light tracking-[-0.035em] leading-[1.08] text-white">
              Precision solar power for Philippine grids.
            </h1>
            <p className="mt-5 text-[13.5px] text-[#7C8883] leading-relaxed max-w-md">
              Live ESP32 telemetry, 3-tier brownout load-shedding, 12-hour Philippine typhoon
              intelligence, and multi-site fleet monitoring.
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
                12<span className="text-sm text-[#7C8883] ml-1">hrs</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">Weather forecast</div>
            </div>
            <div>
              <div className="text-2xl font-light tracking-tight text-white">
                24<span className="text-sm text-[#7C8883] ml-1">/7</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">ESP32 edge sync</div>
            </div>
          </div>
        </div>

        {/* Bottom Subtle Metadata */}
        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-[#5B6661] animate-open-3">
          <span>SINAGGRID PHILIPPINES · ENTERPRISE v2.0</span>
          <span>POSTGRESQL 16 · SHA-256 AUTH</span>
        </div>
      </section>

      {/* Right: Crisp Matte Charcoal Sign-In (Zero-Scroll 100dvh Locked on Phone & Balanced on Laptop!) */}
      <section className="lg:col-span-5 relative h-full flex flex-col items-center justify-center lg:justify-between bg-[#090C0B] lg:bg-[#0B0E0D] px-4 py-4 lg:py-12 sm:px-12 overflow-hidden">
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

        {/* Desktop Top Symmetrical Status Bar (Aligns Perfectly With Left Panel Top Bar!) */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[388px] items-center justify-between font-mono text-[10px] tracking-wider text-[#6E7A75] animate-open-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            TLS 1.3 · ENCRYPTED
          </span>
          <span>NODE SG-HOUSE-01</span>
        </div>

        {/* Compact Native Mobile Brand Header (Visible ONLY on Phones < lg) */}
        <div className="lg:hidden w-full max-w-[368px] mb-4 px-1 flex items-center justify-between animate-open-1 shrink-0">
          <div className="flex items-center gap-2.5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path d="M7 18L17 8" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
              <path d="M13 18L20 11" stroke="#34D399" strokeWidth="2.1" strokeLinecap="round" className="animate-brand-stroke" />
            </svg>
            <span className="font-display text-sm font-medium text-white">
              SinagGrid<span className="text-[#7C8883] ml-1 font-normal">PH</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] px-2.5 py-0.5 font-mono text-[9px] text-[#8C9892]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            LEYTE LIVE
          </span>
        </div>

        {/* Precision Outer Corner Brackets Wrapper */}
        <div className="relative w-full max-w-[368px] sm:max-w-[388px] p-1 sm:p-2 animate-corner-frame shrink-0">
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute top-0 left-0 h-3 w-3 border-t border-l border-white/25 rounded-tl-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute top-0 right-0 h-3 w-3 border-t border-r border-white/25 rounded-tr-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b border-l border-white/25 rounded-bl-sm" />
          <span aria-hidden="true" className="hidden sm:block pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b border-r border-white/25 rounded-br-sm" />

          <div className="relative w-full rounded-2xl sg-card p-5 sm:p-8 overflow-hidden animate-open-card">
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

            <div className="animate-field-1">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-light tracking-[-0.025em] text-white">
                  Sign in
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-0.5 font-mono text-[10px] text-[#8C9892]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  RBAC
                </span>
              </div>
              <p className="text-xs text-[#7C8883] mt-1">
                Access your SinagGrid monitoring and relay console.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="animate-field-2">
                <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1.5">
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
                  placeholder="name@sinaggrid.ph"
                  className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                />
              </div>

              <div className="animate-field-3">
                <label className="flex items-center justify-between text-[11px] font-medium text-[#8C9892] mb-1.5">
                  <span>Password</span>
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
                    autoComplete="current-password"
                    value={password}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setSelectedQuick(null);
                    }}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-[#5B6661] transition-colors"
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

              <div className="animate-field-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="group w-full rounded-xl bg-white hover:bg-[#E6ECE9] active:scale-[0.99] py-2.5 px-4 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>{submitting ? 'Signing in...' : 'Continue'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </form>

            {/* Clean Flat Demo Role Selector */}
            <div className="mt-6 pt-5 border-t border-white/[0.07] animate-field-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C8883]">
                  Demo Roles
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
          </div>
        </div>

        {/* Desktop Bottom Symmetrical Security Strip (Aligns Perfectly With Left Panel Footer!) */}
        <div className="hidden lg:flex relative z-10 w-full max-w-[388px] items-center justify-between font-mono text-[10px] text-[#5B6661] animate-open-3">
          <span>HTTPONLY JWT · SCRYPT</span>
          <span>AUDIT LOG ACTIVE</span>
        </div>
      </section>
    </div>
  );
}
