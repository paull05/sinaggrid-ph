import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Sun } from 'lucide-react';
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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#051F20] text-[#DAF1DE] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Quiet Swiss-Minimalist Editorial Panel (Zero Gimmicks, Zero Glow) */}
      <section className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-between lg:border-r border-[#163832] animate-stage-in">
        {/* Top Minimal Brand */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B2B26] border border-[#235347] text-[#DAF1DE]">
              <Sun className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-bold tracking-[-0.03em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="rounded bg-[#163832] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#8EB69B]">
                PH
              </span>
            </div>
          </div>

          <span className="font-mono text-[10.5px] tracking-wider text-[#8EB69B]">
            LEYTE · REGION VIII
          </span>
        </div>

        {/* Center Clean Statement */}
        <div className="my-12 lg:my-0 max-w-lg">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8EB69B] mb-4">
            Solar Microgrid Management
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.04em] leading-[1.08] text-[#DAF1DE]">
            Smart solar power built for Philippine brownouts.
          </h1>
          <p className="mt-5 text-sm text-[#8EB69B] leading-relaxed max-w-md">
            Monitor live ESP32 solar telemetry, automate priority load-shedding, track typhoon
            forecasts, and manage multi-site backups in one clean workspace.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-6 pt-6 border-t border-[#163832] max-w-md">
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">3-Tier</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Auto Load-Shed</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">12-Hr</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Live PH Weather</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#DAF1DE]">ESP32</div>
              <div className="text-[11px] text-[#8EB69B] mt-0.5">Hardware Sync</div>
            </div>
          </div>
        </div>

        {/* Bottom Minimal Footer */}
        <div className="flex items-center justify-between font-mono text-[10px] text-[#8EB69B]/70">
          <span>SINAGGRID PH · v2.0</span>
          <span>POSTGRESQL 16 · RBAC</span>
        </div>
      </section>

      {/* Right: Clean Matte Architectural Sign-In */}
      <section className="lg:col-span-5 flex items-center justify-center bg-[#082422] px-6 py-10 sm:px-12 animate-stage-in">
        <div className="w-full max-w-[380px] rounded-2xl bg-[#0B2B26] border border-[#1C423A] p-7 sm:p-8">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#DAF1DE]">
              Sign in
            </h2>
            <p className="text-xs text-[#8EB69B] mt-1">
              Enter your account credentials to continue.
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-400/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#8EB69B] mb-1.5">Email</label>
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
                className="w-full rounded-xl border border-[#235347] bg-[#051F20] focus:border-[#DAF1DE] focus:outline-none px-3.5 py-2.5 text-sm text-[#DAF1DE] placeholder:text-[#8EB69B]/45 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8EB69B] mb-1.5">Password</label>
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
                  className="w-full rounded-xl border border-[#235347] bg-[#051F20] focus:border-[#DAF1DE] focus:outline-none px-3.5 py-2.5 pr-10 text-sm text-[#DAF1DE] placeholder:text-[#8EB69B]/45 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#DAF1DE] hover:bg-white py-2.5 px-4 font-display text-sm font-bold text-[#051F20] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Clean Flat Demo Role Selector */}
          <div className="mt-6 pt-5 border-t border-[#163832]">
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                Demo Accounts
              </span>
              <span className="font-mono text-[10px] text-[#8EB69B]/70">Click to fill</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#051F20] p-1 border border-[#163832]">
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
                    className={`rounded-lg py-1.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#DAF1DE] text-[#051F20]'
                        : 'text-[#8EB69B] hover:text-[#DAF1DE]'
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
