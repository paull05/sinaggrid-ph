import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Sun } from 'lucide-react';
import { apiRequest, type AuthUser } from '../lib/api';

interface Props {
  onAuthenticated: (user: AuthUser) => void;
}

const QUICK_ACCOUNTS = [
  { id: 'admin', label: 'Admin', email: 'admin@sinaggrid.ph', pass: 'Admin@2026!' },
  { id: 'operator', label: 'Operator', email: 'operator@sinaggrid.ph', pass: 'Operator@2026!' },
  { id: 'viewer', label: 'Viewer', email: 'viewer@sinaggrid.ph', pass: 'Viewer@2026!' },
] as const;

export function LoginGate({ onAuthenticated }: Props) {
  const [email, setEmail] = useState('admin@sinaggrid.ph');
  const [password, setPassword] = useState('');
  const [selectedQuick, setSelectedQuick] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive cursor spotlight inside the Obsidian-Emerald Glass Vault
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 200,
    y: 160,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  };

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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden relative sg-spatial-bg text-[#DAF1DE] grid grid-cols-1 lg:grid-cols-12">
      {/* Ambient Drifting Emerald Solar Aurora Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-[460px] w-[460px] rounded-full bg-[#235347]/40 blur-[110px] animate-aurora"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-12 h-[420px] w-[420px] rounded-full bg-[#163832]/55 blur-[120px] animate-aurora"
        style={{ animationDelay: '3.2s' }}
      />

      {/* Left: Animated Orbital Solar-Grid Radar & Staggered Editorial Showcase */}
      <section className="lg:col-span-7 relative p-8 sm:p-12 lg:p-14 flex flex-col justify-between overflow-hidden">
        {/* Rotating Precision Orbital Solar-Grid Artwork */}
        <svg
          aria-hidden="true"
          viewBox="0 0 700 700"
          className="pointer-events-none absolute -right-24 -bottom-24 w-[620px] h-[620px] opacity-35"
        >
          <defs>
            <filter id="orbitGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Animated Flowing Energy Axis Conduits */}
          <line x1="60" y1="360" x2="640" y2="360" stroke="#8EB69B" strokeOpacity="0.28" strokeWidth="1" className="animate-flow" />
          <line x1="360" y1="60" x2="360" y2="640" stroke="#8EB69B" strokeOpacity="0.28" strokeWidth="1" className="animate-flow" />

          {/* Outer Rotating Precision Ring */}
          <g className="animate-spin-slow" style={{ transformOrigin: '360px 360px' }}>
            <circle cx="360" cy="360" r="245" fill="none" stroke="#8EB69B" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="10 14" />
            <circle cx="605" cy="360" r="5" fill="#DAF1DE" filter="url(#orbitGlow)" />
            <circle cx="115" cy="360" r="3.5" fill="#8EB69B" />
          </g>

          {/* Inner Counter-Rotating Telemetry Ring */}
          <g className="animate-spin-reverse" style={{ transformOrigin: '360px 360px' }}>
            <circle cx="360" cy="360" r="168" fill="none" stroke="#DAF1DE" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="4 8" />
            <circle cx="360" cy="192" r="4.5" fill="#DAF1DE" filter="url(#orbitGlow)" />
          </g>

          {/* Static Precision Inner Arc & Luminous Core */}
          <circle cx="360" cy="360" r="96" fill="none" stroke="#235347" strokeWidth="1.2" />
          <circle cx="360" cy="360" r="36" fill="#0B2B26" stroke="#DAF1DE" strokeOpacity="0.65" strokeWidth="1.4" />
          <circle cx="360" cy="360" r="10" fill="#DAF1DE" filter="url(#orbitGlow)" />
        </svg>

        {/* Top Bar (Stagger 1) */}
        <div className="relative z-10 flex items-center justify-between animate-rise-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DAF1DE] text-[#051F20] shadow-[0_0_24px_rgba(218,241,222,0.3)]">
              <Sun className="h-4.5 w-4.5" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-bold tracking-[-0.03em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="rounded-md bg-[#235347] border border-[#8EB69B]/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#DAF1DE]">
                PH
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full bg-[#0B2B26]/80 border border-[#8EB69B]/25 px-3 py-1 font-mono text-[10px] tracking-widest text-[#8EB69B]">
            <span className="relative flex h-2 w-2">
              <span className="animate-radar absolute inline-flex h-full w-full rounded-full bg-[#DAF1DE]" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#DAF1DE]" />
            </span>
            ONLINE · LEYTE REGION VIII
          </span>
        </div>

        {/* Center Editorial Statement (Stagger 2 & 3) */}
        <div className="relative z-10 my-12 lg:my-0 max-w-xl">
          <div className="animate-rise-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#8EB69B] mb-4">
              Autonomous Solar Microgrid OS · v2.0
            </p>
            <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-bold tracking-[-0.04em] leading-[1.04] text-[#DAF1DE]">
              Intelligent power, built to outlast the storm.
            </h1>
            <p className="mt-5 text-[14.5px] text-[#8EB69B] leading-relaxed max-w-md">
              Real-time ESP32 priority load-shedding, live Philippine typhoon reserve automation,
              and multi-site energy telemetry inside one spatial command console.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-6 pt-6 border-t border-[#8EB69B]/20 max-w-md animate-rise-3">
            <div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE]">3-Tier</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Priority Shedding</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE]">12-Hr</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Typhoon Forecast</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE]">SHA-256</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Hardware Auth</div>
            </div>
          </div>
        </div>

        {/* Bottom Signature */}
        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] tracking-wider text-[#8EB69B]/75 animate-rise-3">
          <span>SINAGGRID PHILIPPINES · SPATIAL ENERGY OS</span>
          <span className="hidden sm:inline">TACLOBAN · ORMOC · MANILA</span>
        </div>
      </section>

      {/* Right: Interactive Spotlight Obsidian-Emerald Glass Sign-In Vault */}
      <section className="lg:col-span-5 relative flex items-center justify-center px-6 py-10 sm:px-10 lg:pr-14">
        <div className="w-full max-w-[410px] animate-vault-in">
          <div
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setSpot((s) => ({ ...s, active: false }))}
            className="relative rounded-3xl sg-glass p-7 sm:p-8 overflow-hidden"
          >
            {/* Interactive Mouse-Tracking Emerald Spotlight Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-px rounded-3xl transition-opacity duration-300"
              style={{
                opacity: spot.active ? 1 : 0,
                background: `radial-gradient(280px circle at ${spot.x}px ${spot.y}px, rgba(218, 241, 222, 0.14), transparent 70%)`,
              }}
            />

            <div className="relative z-10">
              {/* Luminous Security Crest */}
              <div className="flex items-center justify-between">
                <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DAF1DE] text-[#051F20] shadow-[0_0_24px_rgba(218,241,222,0.35)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#051F20]/80 border border-[#8EB69B]/30 px-3 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#DAF1DE]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#DAF1DE]" />
                  Encrypted Vault
                </span>
              </div>

              <div className="mt-5">
                <h2 className="font-display text-[28px] font-bold tracking-[-0.035em] text-[#DAF1DE] leading-tight">
                  Welcome back
                </h2>
                <p className="text-xs text-[#8EB69B] mt-1">
                  Unlock your SinagGrid Spatial Energy command console.
                </p>
              </div>

              {error && (
                <div className="mt-4 rounded-xl border border-red-400/45 bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8EB69B] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8EB69B]" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setSelectedQuick(null);
                      }}
                      placeholder="name@sinaggrid.ph"
                      className="w-full rounded-xl border border-[#8EB69B]/28 bg-[#051F20]/85 focus:bg-[#051F20] focus:border-[#DAF1DE] focus:ring-4 focus:ring-[#DAF1DE]/15 focus:outline-none pl-10 pr-3.5 py-2.5 text-sm font-medium text-[#DAF1DE] placeholder:text-[#8EB69B]/50 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8EB69B] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8EB69B]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setSelectedQuick(null);
                      }}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-[#8EB69B]/28 bg-[#051F20]/85 focus:bg-[#051F20] focus:border-[#DAF1DE] focus:ring-4 focus:ring-[#DAF1DE]/15 focus:outline-none pl-10 pr-10 py-2.5 text-sm font-medium text-[#DAF1DE] placeholder:text-[#8EB69B]/50 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8EB69B] hover:text-[#DAF1DE] hover:bg-[#163832] transition-colors cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="sg-btn-sheen group mt-1 w-full rounded-xl bg-[#DAF1DE] hover:bg-white active:scale-[0.99] py-3 px-4 font-display text-sm font-bold text-[#051F20] shadow-[0_0_24px_rgba(218,241,222,0.22)] hover:shadow-[0_0_32px_rgba(218,241,222,0.4)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>{submitting ? 'Unlocking Console...' : 'Unlock Command Console'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>
              </form>

              {/* Segmented Obsidian Role Pill */}
              <div className="mt-6 pt-5 border-t border-[#8EB69B]/18">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#8EB69B]">
                    Demo Access Preset
                  </span>
                  <span className="font-mono text-[9.5px] text-[#DAF1DE]/70">RBAC</span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#051F20]/85 p-1 border border-[#8EB69B]/20">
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
                        className={`rounded-lg py-1.5 font-mono text-[10.5px] font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#DAF1DE] text-[#051F20] shadow-[0_0_14px_rgba(218,241,222,0.3)]'
                            : 'text-[#8EB69B] hover:text-[#DAF1DE] hover:bg-[#163832]/70'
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

          <p className="mt-4 text-center font-mono text-[10px] text-[#8EB69B]/70">
            JWT HttpOnly · scrypt Hash · PostgreSQL 16 Immutable Audit
          </p>
        </div>
      </section>
    </div>
  );
}
