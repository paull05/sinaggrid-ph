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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-[#EDF5EF] text-[#051F20]">
      {/* Left: Quiet-Luxury Dark Emerald Architectural Canvas */}
      <section className="lg:col-span-7 relative bg-[#051F20] text-[#DAF1DE] p-8 sm:p-12 lg:p-14 flex flex-col justify-between overflow-hidden">
        {/* Precision Geometric Solar-Grid Artwork */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 800"
          className="pointer-events-none absolute -right-20 -bottom-20 w-[640px] h-[640px] opacity-[0.16]"
        >
          <defs>
            <pattern id="sgGrid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#8EB69B" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="800" height="800" fill="url(#sgGrid)" />
          <circle cx="460" cy="440" r="260" fill="none" stroke="#8EB69B" strokeWidth="1" />
          <circle cx="460" cy="440" r="185" fill="none" stroke="#DAF1DE" strokeWidth="1.2" strokeDasharray="5 7" />
          <circle cx="460" cy="440" r="108" fill="none" stroke="#8EB69B" strokeWidth="1" />
          <circle cx="460" cy="440" r="46" fill="#0B2B26" stroke="#DAF1DE" strokeWidth="1.5" />
          <circle cx="460" cy="440" r="8" fill="#DAF1DE" />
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

          <span className="inline-flex items-center gap-2 rounded-full bg-[#0B2B26] border border-[#163832] px-3 py-1 font-mono text-[10px] tracking-widest text-[#8EB69B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#DAF1DE]" />
            ONLINE · REGION VIII
          </span>
        </div>

        {/* Center Editorial Statement */}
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

      {/* Right: Sculpted Precision Sign-In Vault */}
      <section className="lg:col-span-5 relative flex items-center justify-center bg-[#EDF5EF] px-6 py-10 sm:px-12 overflow-hidden">
        {/* Subtle Architectural Dot Pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage: 'radial-gradient(#8EB69B 0.9px, transparent 0.9px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 w-full max-w-[400px]">
          <div className="rounded-3xl border border-[#8EB69B]/75 bg-white p-7 sm:p-8 shadow-[0_18px_48px_rgba(5,31,32,0.08)]">
            {/* Minimal Security Crest */}
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#051F20] text-[#DAF1DE]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-[#F2F8F4] border border-[#D4E6D9] px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#235347]">
                Encrypted Session
              </span>
            </div>

            <div className="mt-5">
              <h2 className="font-display text-[26px] font-bold tracking-[-0.035em] text-[#051F20] leading-tight">
                Welcome back
              </h2>
              <p className="text-xs text-[#235347]/85 mt-1">
                Sign in to access your SinagGrid command console.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#235347] mb-1.5">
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
                    className="w-full rounded-xl border border-[#CFE3D5] bg-[#F8FCF9] focus:bg-white focus:border-[#051F20] focus:ring-4 focus:ring-[#DAF1DE] focus:outline-none pl-10 pr-3.5 py-2.5 text-sm font-medium text-[#051F20] transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#235347] mb-1.5">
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
                    className="w-full rounded-xl border border-[#CFE3D5] bg-[#F8FCF9] focus:bg-white focus:border-[#051F20] focus:ring-4 focus:ring-[#DAF1DE] focus:outline-none pl-10 pr-10 py-2.5 text-sm font-medium text-[#051F20] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#235347]/70 hover:text-[#051F20] hover:bg-[#EDF5EF] transition-colors cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="group mt-1 w-full rounded-xl bg-[#051F20] hover:bg-[#0B2B26] active:scale-[0.99] py-3 px-4 font-display text-sm font-semibold text-[#DAF1DE] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                <span>{submitting ? 'Authenticating...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
            </form>

            {/* Sleek Segmented Role Selector Pill */}
            <div className="mt-6 pt-5 border-t border-[#E3EFE6]">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#235347]/80">
                  Demo Access Preset
                </span>
                <span className="font-mono text-[9.5px] text-[#8EB69B]">RBAC</span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EDF5EF] p-1 border border-[#D8E9DD]">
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
                      className={`rounded-lg py-1.5 font-mono text-[10.5px] font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#051F20] text-[#DAF1DE] shadow-xs'
                          : 'text-[#163832] hover:bg-white/75'
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="mt-4 text-center font-mono text-[10px] text-[#235347]/75">
            Protected by JWT HttpOnly · scrypt · PostgreSQL Audit Trail
          </p>
        </div>
      </section>
    </div>
  );
}
