import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#090C0B] text-[#F2F5F4] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Ultra-Clean Obsidian Editorial Panel (Matches Pinterest Reference #1 & #2) */}
      <section className="lg:col-span-7 sg-map-atmosphere p-8 sm:p-12 lg:p-16 flex flex-col justify-between lg:border-r border-white/[0.07] animate-stage-in">
        {/* Top Minimal Brand Lockup with Diagonal Architectural Mark */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 15L11 8M7 18L17 8M13 18L20 11" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
            <span className="font-display text-base font-medium tracking-[-0.02em] text-white">
              SinagGrid<span className="text-[#7C8883] ml-1 font-normal">PH</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] border border-white/[0.08] px-3 py-1 font-mono text-[10px] text-[#8C9892]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            LEYTE · REGION VIII
          </div>
        </div>

        {/* Center Minimal Typography */}
        <div className="my-12 lg:my-0 max-w-lg">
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

          <div className="mt-10 grid grid-cols-3 gap-6 pt-6 border-t border-white/[0.08] max-w-md">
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
                24<span className="text-sm text-[#7C8883] ml-0.5">/7</span>
              </div>
              <div className="text-[11px] text-[#7C8883] mt-0.5">ESP32 edge sync</div>
            </div>
          </div>
        </div>

        {/* Bottom Subtle Metadata */}
        <div className="flex items-center justify-between font-mono text-[10px] text-[#5B6661]">
          <span>SINAGGRID PHILIPPINES · ENTERPRISE v2.0</span>
          <span>POSTGRESQL 16 · SHA-256 AUTH</span>
        </div>
      </section>

      {/* Right: Crisp Matte Charcoal Sign-In */}
      <section className="lg:col-span-5 flex items-center justify-center bg-[#0B0E0D] px-6 py-10 sm:px-12 animate-stage-in">
        <div className="w-full max-w-[376px] rounded-2xl sg-card p-7 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-light tracking-[-0.025em] text-white">
              Sign in
            </h2>
            <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-0.5 font-mono text-[10px] text-[#8C9892]">
              RBAC
            </span>
          </div>
          <p className="text-xs text-[#7C8883] mt-1">
            Access your SinagGrid monitoring and relay console.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-[#8C9892] mb-1.5">Email</label>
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
                className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-white/30 focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#5B6661] transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#8C9892] mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setSelectedQuick(null);
                  }}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-white/[0.09] bg-[#090C0B] focus:border-white/30 focus:outline-none px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-[#5B6661] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C8883] hover:text-white cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-white hover:bg-[#E6ECE9] py-2.5 px-4 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in...' : 'Continue'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Clean Flat Demo Role Selector */}
          <div className="mt-6 pt-5 border-t border-white/[0.07]">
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
                    className={`rounded-lg py-1.5 font-mono text-[10.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#090C0B] font-semibold'
                        : 'text-[#8C9892] hover:text-white'
                    }`}
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
