import React, { useState } from 'react';
import {
  ArrowRight,
  CloudLightning,
  Cpu,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiRequest, type AuthUser } from '../lib/api';

interface Props {
  onAuthenticated: (user: AuthUser) => void;
}

const QUICK_ACCOUNTS = [
  {
    label: 'Admin',
    roleHint: 'Full Fleet + Team + Provisioning',
    email: 'admin@sinaggrid.ph',
    pass: 'Admin@2026!',
  },
  {
    label: 'Operator',
    roleHint: 'Relays + Weather + Settings',
    email: 'operator@sinaggrid.ph',
    pass: 'Operator@2026!',
  },
  {
    label: 'Viewer',
    roleHint: 'Read-Only Executive Audit',
    email: 'viewer@sinaggrid.ph',
    pass: 'Viewer@2026!',
  },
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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-[#EDF5EF] text-[#051F20]">
      {/* Left Architectural Enterprise Brand Panel */}
      <section className="lg:col-span-6 xl:col-span-7 bg-[#051F20] text-[#DAF1DE] p-7 sm:p-10 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#163832]">
        {/* Top Lockup */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#163832] border border-[#235347] text-[#DAF1DE]">
              <Sun className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-display text-lg font-bold tracking-[-0.03em]">SinagGrid</span>
                <span className="rounded bg-[#235347] px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  PH
                </span>
              </div>
              <p className="font-mono text-[10px] text-[#8EB69B] mt-1 tracking-wider uppercase">
                Enterprise Microgrid OS · v2.0
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2B26] border border-[#235347] px-3 py-1 font-mono text-[10px] text-[#DAF1DE]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8EB69B]" />
            SYSTEM OPERATIONAL
          </span>
        </div>

        {/* Center Manifesto */}
        <div className="my-8 lg:my-0 max-w-xl space-y-6">
          <div className="space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8EB69B]">
              Autonomous Energy Resilience Platform
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.035em] leading-[1.12] text-[#DAF1DE]">
              Mission-critical solar control built for Philippine grids.
            </h1>
            <p className="text-sm text-[#8EB69B] leading-relaxed">
              Manage multi-site ESP32 microgrids, automate typhoon storm reserves, protect critical
              loads during brownouts, and generate audit-verified ESG resilience reports from one
              secure command console.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-3.5 flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#163832] text-[#DAF1DE]">
                <Cpu className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-[13px] font-bold text-[#DAF1DE]">
                  Autonomous 3-Tier Load Shedding &amp; Offline Sync
                </h2>
                <p className="text-[11.5px] text-[#8EB69B] mt-0.5">
                  Hardware-enforced relay isolation with hysteresis and LittleFS burst buffering when
                  telecom links drop.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-3.5 flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#163832] text-[#DAF1DE]">
                <CloudLightning className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-[13px] font-bold text-[#DAF1DE]">
                  Live Typhoon-Aware Storm Reserve Engine
                </h2>
                <p className="text-[11.5px] text-[#8EB69B] mt-0.5">
                  Real-time Open-Meteo 12-hour Philippine weather telemetry proactively pre-charges
                  reserves ahead of severe storms.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-3.5 flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#163832] text-[#DAF1DE]">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-[13px] font-bold text-[#DAF1DE]">
                  Enterprise Fleet Provisioning, RBAC &amp; ESG Dossiers
                </h2>
                <p className="text-[11.5px] text-[#8EB69B] mt-0.5">
                  One-time SHA-256 hardware API keys, role-locked access control, immutable audit logs,
                  and DOE CO₂ boardroom PDF reports.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Security Bar */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-4 border-t border-[#163832] font-mono text-[10px] text-[#8EB69B]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#DAF1DE]" />
            JWT HttpOnly Session
          </span>
          <span>·</span>
          <span>scrypt Key Derivation</span>
          <span>·</span>
          <span>SHA-256 Hardware Auth</span>
          <span>·</span>
          <span>PostgreSQL 16</span>
        </div>
      </section>

      {/* Right Sign-In Portal */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-4">
          <div className="rounded-2xl border border-[#8EB69B]/80 bg-white p-6 sm:p-7 shadow-[0_2px_10px_rgba(5,31,32,0.06)]">
            <div className="flex items-center gap-2 text-[#235347] mb-2">
              <Lock className="h-4 w-4" />
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider">
                Authorized Personnel Only
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#051F20]">
              Enterprise Console Sign In
            </h2>
            <p className="text-xs text-[#235347] mt-1">
              Sign in with your organization credentials to access live microgrid telemetry and
              hardware controls.
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className="block font-mono text-[10.5px] font-semibold text-[#163832] uppercase tracking-wider mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sinaggrid.ph"
                  className="w-full rounded-xl border border-[#8EB69B]/80 bg-[#F6FAF7] focus:bg-white focus:border-[#0B2B26] focus:outline-none px-3.5 py-2.5 text-sm font-medium text-[#051F20]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10.5px] font-semibold text-[#163832] uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter enterprise password"
                    className="w-full rounded-xl border border-[#8EB69B]/80 bg-[#F6FAF7] focus:bg-white focus:border-[#0B2B26] focus:outline-none px-3.5 py-2.5 pr-10 text-sm font-medium text-[#051F20]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#235347] hover:text-[#051F20] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#0B2B26] hover:bg-[#163832] py-2.5 px-4 font-display text-sm font-semibold text-[#DAF1DE] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Verifying Credentials...' : 'Sign In to Command Console'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick-Fill Role Selector for Live Evaluation / Defense Demos */}
            <div className="mt-5 pt-4 border-t border-[#DCE8E0]">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#235347]/80 mb-2">
                Quick-Fill Demo Roles (Click to Autofill)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.label}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError(null);
                    }}
                    className="rounded-xl border border-[#DCE8E0] bg-[#F2F8F4] hover:bg-[#DAF1DE] px-2.5 py-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="font-display text-xs font-bold text-[#051F20]">{acc.label}</div>
                    <div className="text-[9.5px] text-[#235347] leading-tight mt-0.5">
                      {acc.roleHint}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-center font-mono text-[10px] text-[#235347]/80">
            All sign-in events and hardware commands are recorded in the immutable PostgreSQL audit
            trail.
          </p>
        </div>
      </section>
    </div>
  );
}
