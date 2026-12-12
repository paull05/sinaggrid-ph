import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Sun } from 'lucide-react';
import { apiRequest, type AuthUser } from '../lib/api';

interface Props {
  onAuthenticated: (user: AuthUser) => void;
}

const QUICK_ACCOUNTS = [
  { label: 'Admin', email: 'admin@sinaggrid.ph', pass: 'Admin@2026!' },
  { label: 'Operator', email: 'operator@sinaggrid.ph', pass: 'Operator@2026!' },
  { label: 'Viewer', email: 'viewer@sinaggrid.ph', pass: 'Viewer@2026!' },
] as const;

export function LoginGate({ onAuthenticated }: Props) {
  const [email, setEmail] = useState('admin@sinaggrid.ph');
  const [password, setPassword] = useState('');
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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-white text-[#051F20]">
      {/* Left: Quiet-Luxury Dark Emerald Architectural Canvas (Zero Clutter) */}
      <section className="lg:col-span-7 relative bg-[#051F20] text-[#DAF1DE] p-8 sm:p-12 lg:p-14 flex flex-col justify-between overflow-hidden">
        {/* Subtle Precision Geometric Solar-Grid Artwork */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 800"
          className="pointer-events-none absolute -right-24 -bottom-24 w-[620px] h-[620px] opacity-[0.14]"
        >
          <defs>
            <pattern id="sgGrid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#8EB69B" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="800" height="800" fill="url(#sgGrid)" />
          <circle cx="460" cy="440" r="240" fill="none" stroke="#DAF1DE" strokeWidth="1.2" />
          <circle cx="460" cy="440" r="155" fill="none" stroke="#8EB69B" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="460" cy="440" r="72" fill="#163832" stroke="#DAF1DE" strokeWidth="1.2" />
          <line x1="120" y1="440" x2="760" y2="440" stroke="#8EB69B" strokeWidth="0.8" />
          <line x1="460" y1="100" x2="460" y2="760" stroke="#8EB69B" strokeWidth="0.8" />
        </svg>

        {/* Top Minimal Brand */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B2B26] border border-[#235347] text-[#DAF1DE]">
              <Sun className="h-4.5 w-4.5" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-bold tracking-[-0.03em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="rounded bg-[#163832] border border-[#235347] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#8EB69B]">
                PH
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-widest text-[#8EB69B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#DAF1DE]" />
            ONLINE · REGION VIII
          </span>
        </div>

        {/* Center Editorial Statement — Calm, Confident, Uncluttered */}
        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#8EB69B] mb-4">
            Autonomous Solar Microgrid OS
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.04em] leading-[1.06] text-[#DAF1DE]">
            Intelligent power, built to outlast the storm.
          </h1>
          <p className="mt-5 text-[14.5px] text-[#8EB69B] leading-relaxed max-w-md">
            Real-time ESP32 load-shedding, typhoon storm reserve automation, and multi-site energy
            control engineered for Philippine homes and enterprises.
          </p>

          <div className="mt-9 grid grid-cols-3 gap-6 pt-6 border-t border-[#163832] max-w-md">
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">3-Tier</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Priority Shedding</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">12-Hr</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Typhoon Forecast</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">SHA-256</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Hardware Auth</div>
            </div>
          </div>
        </div>

        {/* Bottom Subtle Signature */}
        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] tracking-wider text-[#8EB69B]/80">
          <span>SINAGGRID PHILIPPINES · ENTERPRISE v2.0</span>
          <span className="hidden sm:inline">LEYTE · EASTERN VISAYAS</span>
        </div>
      </section>

      {/* Right: Clean, Airy White Sign-In Surface (No Nested Boxes!) */}
      <section className="lg:col-span-5 flex items-center justify-center bg-[#F7FBF8] px-8 py-12 sm:px-14">
        <div className="w-full max-w-[360px]">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#235347]">
            Command Access
          </p>
          <h2 className="font-display text-[28px] font-bold tracking-[-0.035em] text-[#051F20] mt-1">
            Sign in
          </h2>
          <p className="text-xs text-[#235347]/85 mt-1">
            Enter your credentials to open the microgrid console.
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#163832] mb-1.5">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@sinaggrid.ph"
                className="w-full rounded-xl border border-[#C6DFCD] bg-white focus:border-[#051F20] focus:outline-none px-3.5 py-2.5 text-sm text-[#051F20] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#163832] mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-[#C6DFCD] bg-white focus:border-[#051F20] focus:outline-none px-3.5 py-2.5 pr-10 text-sm text-[#051F20] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#235347]/70 hover:text-[#051F20] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-xl bg-[#051F20] hover:bg-[#0B2B26] py-3 px-4 font-display text-sm font-semibold text-[#DAF1DE] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Ultra-Minimal Single-Line Role Demo Switcher */}
          <div className="mt-8 pt-5 border-t border-[#D8E9DD] flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#235347]/75">
              Quick fill:
            </span>
            <div className="flex items-center gap-1.5">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setError(null);
                  }}
                  className="rounded-lg border border-[#C6DFCD] bg-white hover:bg-[#DAF1DE] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#051F20] transition-colors cursor-pointer"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
