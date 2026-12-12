import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  FileDown,
  FileJson,
  KeyRound,
  Leaf,
  Lock,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  type AuditLogEntry,
  type AuthUser,
  type EnterpriseRole,
  type ExecutiveReport,
  type FleetResponse,
  type ProvisionedDeviceResult,
  type TeamUser,
} from '../lib/api';
import { downloadExecutiveJson, openPrintableExecutivePdf } from '../lib/executiveReportPrint';

interface Props {
  user: AuthUser;
  fleet: FleetResponse | null;
  activeDeviceCode: string;
  lang: 'fil' | 'en';
  onSelectSite: (deviceCode: string) => void;
  onFleetChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}

type SubView = 'fleet' | 'team' | 'audit';

const CITIES = [
  ['tacloban', 'Tacloban City, Leyte (Region VIII)'],
  ['ormoc', 'Ormoc City, Leyte (Region VIII)'],
  ['maasin', 'Maasin City, Southern Leyte'],
  ['manila', 'Metro Manila (NCR)'],
  ['bulacan', 'Malolos, Bulacan'],
  ['cavite', 'Dasmariñas, Cavite'],
  ['cebu', 'Cebu City'],
  ['davao', 'Davao City'],
  ['iloilo', 'Iloilo City'],
  ['baguio', 'Baguio City'],
  ['cdo', 'Cagayan de Oro'],
] as const;

export function EnterpriseConsole({
  user,
  fleet,
  activeDeviceCode,
  lang,
  onSelectSite,
  onFleetChanged,
  onToast,
}: Props) {
  const isAdmin = user.role === 'ADMIN';
  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  const [subView, setSubView] = useState<SubView>('fleet');
  const [busy, setBusy] = useState<string | null>(null);

  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [provisionForm, setProvisionForm] = useState({
    houseName: '',
    locationLabel: '',
    cityId: 'tacloban',
    siteTier: 'COMMERCIAL' as 'RESIDENTIAL' | 'COMMERCIAL' | 'ENTERPRISE',
    batteryCapacityWh: '2560',
    utilityRatePhp: '12.80',
  });
  const [revealedKey, setRevealedKey] = useState<{
    deviceCode: string;
    apiKey: string;
    title: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [team, setTeam] = useState<TeamUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'OPERATOR' as EnterpriseRole,
  });

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [uRes, aRes] = await Promise.all([
        apiRequest<TeamUser[]>('/admin/users'),
        apiRequest<AuditLogEntry[]>('/admin/audit-logs?limit=80'),
      ]);
      setTeam(uRes);
      setAuditLogs(aRes);
    } catch {
      // Non-admin or transient error
    }
  };

  useEffect(() => {
    if (isAdmin && (subView === 'team' || subView === 'audit')) {
      loadAdminData();
    }
  }, [isAdmin, subView]);

  const handleGeneratePdf = async (deviceCode: string, format: 'pdf' | 'json') => {
    setBusy(`${format}-${deviceCode}`);
    try {
      const report = await apiRequest<ExecutiveReport>(
        `/devices/${encodeURIComponent(deviceCode)}/executive-report`
      );
      if (format === 'pdf') {
        openPrintableExecutivePdf(report);
        onToast(`Executive PDF Report ready (${report.reportId})`);
      } else {
        downloadExecutiveJson(report);
        onToast(`Exported signed JSON dossier (${report.reportId}.json)`);
      }
      if (isAdmin) loadAdminData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to generate report');
    } finally {
      setBusy(null);
    }
  };

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('provision');
    try {
      const created = await apiRequest<ProvisionedDeviceResult>('/fleet/devices', {
        method: 'POST',
        body: JSON.stringify({
          houseName: provisionForm.houseName,
          locationLabel: provisionForm.locationLabel,
          cityId: provisionForm.cityId,
          siteTier: provisionForm.siteTier,
          batteryCapacityWh: Number(provisionForm.batteryCapacityWh),
          utilityRatePhp: Number(provisionForm.utilityRatePhp),
        }),
      });
      setShowProvisionModal(false);
      setProvisionForm({
        houseName: '',
        locationLabel: '',
        cityId: 'tacloban',
        siteTier: 'COMMERCIAL',
        batteryCapacityWh: '2560',
        utilityRatePhp: '12.80',
      });
      setRevealedKey({
        deviceCode: created.deviceCode,
        apiKey: created.oneTimeApiKey,
        title: `New Site Provisioned: ${created.houseName}`,
      });
      await onFleetChanged();
      onToast(`Provisioned ${created.deviceCode} with SHA-256 hardware key.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Provisioning failed');
    } finally {
      setBusy(null);
    }
  };

  const handleRotateKey = async (deviceCode: string) => {
    if (
      !window.confirm(
        `Rotate ESP32 API key for ${deviceCode}? Any hardware using the previous key will immediately disconnect until updated.`
      )
    ) {
      return;
    }
    setBusy(`rotate-${deviceCode}`);
    try {
      const res = await apiRequest<{ deviceCode: string; oneTimeApiKey: string }>(
        `/fleet/devices/${encodeURIComponent(deviceCode)}/rotate-key`,
        { method: 'POST' }
      );
      setRevealedKey({
        deviceCode: res.deviceCode,
        apiKey: res.oneTimeApiKey,
        title: `API Key Rotated: ${res.deviceCode}`,
      });
      onToast(`Rotated hardware API key for ${deviceCode}.`);
      loadAdminData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Key rotation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('create-user');
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUserForm),
      });
      setNewUserForm({ fullName: '', email: '', password: '', role: 'OPERATOR' });
      await loadAdminData();
      onToast('New enterprise team member added.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setBusy(null);
    }
  };

  const handleToggleUser = async (u: TeamUser) => {
    setBusy(`user-${u.id}`);
    try {
      await apiRequest(`/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      await loadAdminData();
      onToast(`${u.email}: ${!u.isActive ? 'Activated' : 'Suspended'}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  };

  const copyOneTimeKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Fallback
    }
  };

  const filteredLogs = auditLogs.filter((l) => {
    if (!auditQuery.trim()) return true;
    const q = auditQuery.toLowerCase();
    return (
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.entityId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Top Enterprise Sub-Nav + Executive Export Bar */}
      <section className="rounded-2xl sg-glass px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['fleet', t('Multi-Site Fleet', 'Multi-Site Fleet'), Building2],
              ['team', t('Team & RBAC', 'Team & RBAC'), Users],
              ['audit', t('Security Audit Log', 'Security Audit Log'), ScrollText],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubView(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-display text-xs font-semibold transition-all cursor-pointer ${
                subView === id
                  ? 'bg-[#DAF1DE] text-[#051F20]'
                  : 'bg-[#051F20]/70 text-[#8EB69B] border border-[#8EB69B]/20 hover:text-[#DAF1DE]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {id !== 'fleet' && !isAdmin && <Lock className="h-3 w-3 opacity-60" />}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleGeneratePdf(activeDeviceCode, 'pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#DAF1DE] hover:bg-white px-3 py-1.5 font-display text-xs font-bold text-[#051F20] cursor-pointer transition-colors"
          >
            <FileDown className="h-3.5 w-3.5" />
            {busy === `pdf-${activeDeviceCode}`
              ? 'Generating...'
              : t('Executive PDF Report', 'Executive PDF Report')}
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleGeneratePdf(activeDeviceCode, 'json')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/75 hover:bg-[#163832] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#DAF1DE] cursor-pointer transition-colors"
          >
            <FileJson className="h-3.5 w-3.5 text-[#8EB69B]" />
            JSON
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowProvisionModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#235347] hover:bg-[#8EB69B] hover:text-[#051F20] border border-[#8EB69B]/40 px-3 py-1.5 font-display text-xs font-semibold text-[#DAF1DE] cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('Provision New Site', 'Provision New Site')}
            </button>
          )}
        </div>
      </section>

      {/* ==================== SUB-VIEW 1: MULTI-SITE FLEET ==================== */}
      {subView === 'fleet' && fleet && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <div className="rounded-2xl sg-glass px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                Managed Fleet Sites
              </div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE] mt-1">
                {fleet.totals.onlineSites}/{fleet.totals.totalSites}
                <span className="ml-1.5 text-xs font-medium text-[#8EB69B]">ONLINE</span>
              </div>
              <div className="font-mono text-[10.5px] text-[#8EB69B]/80">
                {fleet.totals.totalCapacityWh.toLocaleString()} Wh total storage
              </div>
            </div>

            <div className="rounded-2xl sg-glass px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                Fleet Solar Harvest
              </div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE] mt-1">
                {fleet.totals.totalSolarKwh.toFixed(2)}
                <span className="ml-1 text-xs font-medium text-[#8EB69B]">kWh</span>
              </div>
              <div className="font-mono text-[10.5px] text-[#8EB69B]/80">
                Verified PostgreSQL telemetry
              </div>
            </div>

            <div className="rounded-2xl sg-glass px-4 py-3">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                <span>CO₂ Emissions Avoided</span>
                <Leaf className="h-3.5 w-3.5 text-[#DAF1DE]" />
              </div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE] mt-1">
                {fleet.totals.totalCo2AvoidedKg.toFixed(2)}
                <span className="ml-1 text-xs font-medium text-[#8EB69B]">kg</span>
              </div>
              <div className="font-mono text-[10.5px] text-[#8EB69B]/80">
                PH DOE Factor (0.7122)
              </div>
            </div>

            <div className="rounded-2xl sg-glass-accent px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                Portfolio Bill Savings
              </div>
              <div className="font-mono text-2xl font-bold text-[#DAF1DE] mt-1">
                ₱{fleet.totals.totalSavingsPhp.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="font-mono text-[10.5px] text-[#8EB69B]">
                {fleet.totals.totalOpenAlerts} open alert(s) across fleet
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
              {fleet.sites.map((site) => {
                const isSelected = site.deviceCode === activeDeviceCode;
                return (
                  <div
                    key={site.id}
                    className={`rounded-2xl p-4 transition-all ${
                      isSelected ? 'sg-glass-accent' : 'sg-glass'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10.5px] font-bold rounded-md bg-[#DAF1DE] text-[#051F20] px-2 py-0.5">
                            {site.deviceCode}
                          </span>
                          <span className="font-mono text-[10px] font-semibold rounded-md bg-[#051F20]/80 border border-[#8EB69B]/30 text-[#8EB69B] px-2 py-0.5">
                            {site.siteTier}
                          </span>
                          {isSelected && (
                            <span className="font-mono text-[10px] font-bold text-[#DAF1DE]">
                              ● ACTIVE VIEW
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-[15px] font-bold text-[#DAF1DE] mt-1.5">
                          {site.houseName}
                        </h3>
                        <p className="text-[11px] text-[#8EB69B]">{site.locationLabel}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-xl font-bold text-[#DAF1DE]">
                          {site.latest ? `${Math.round(site.latest.batterySocPct)}%` : '--'}
                        </div>
                        <div className="font-mono text-[10px] text-[#8EB69B]">
                          {site.batteryCapacityWh} Wh Bank
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-[#051F20]/70 border border-[#8EB69B]/15 p-2.5 font-mono text-[11px]">
                      <div>
                        <span className="block text-[9px] text-[#8EB69B]">SOLAR</span>
                        <strong className="text-[#DAF1DE]">
                          {site.latest ? `${site.latest.solarPowerW.toFixed(1)}W` : '0W'}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#8EB69B]">LOAD</span>
                        <strong className="text-[#DAF1DE]">
                          {site.latest ? `${site.latest.loadPowerW.toFixed(1)}W` : '0W'}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#8EB69B]">ZONES</span>
                        <strong className="text-[#DAF1DE]">
                          {site.activeZones}/{site.totalZones} ON
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#8EB69B]">SAVED</span>
                        <strong className="text-[#DAF1DE]">₱{site.estimatedSavingsPhp.toFixed(0)}</strong>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectSite(site.deviceCode)}
                          className={`rounded-xl px-3 py-1.5 font-display text-xs font-bold cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#DAF1DE]/20 border border-[#DAF1DE]/40 text-[#DAF1DE]'
                              : 'bg-[#DAF1DE] hover:bg-white text-[#051F20]'
                          }`}
                        >
                          {isSelected ? t('Active Site', 'Active Site') : t('Switch to Site', 'Switch to Site')}
                        </button>

                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleGeneratePdf(site.deviceCode, 'pdf')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/75 hover:bg-[#163832] px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#DAF1DE] cursor-pointer"
                        >
                          <FileDown className="h-3 w-3" />
                          PDF
                        </button>
                      </div>

                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleRotateKey(site.deviceCode)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/60 hover:bg-[#163832] px-2.5 py-1.5 font-mono text-[10px] font-medium text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" />
                          Rotate ESP32 Key
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-VIEW 2: TEAM & RBAC ==================== */}
      {subView === 'team' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start lg:overflow-y-auto">
          {!isAdmin ? (
            <div className="lg:col-span-12 rounded-2xl sg-glass p-6 flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DAF1DE] text-[#051F20] shrink-0">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#DAF1DE]">
                  Administrator Access Required (RBAC Enforced)
                </h3>
                <p className="text-xs text-[#8EB69B] mt-0.5">
                  Your current role is <strong className="font-mono text-[#DAF1DE]">{user.role}</strong>. Team
                  management and hardware provisioning are restricted to{' '}
                  <strong className="font-mono text-[#DAF1DE]">ADMIN</strong> accounts.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="lg:col-span-8 rounded-2xl sg-glass overflow-hidden">
                <div className="px-4 py-3 border-b border-[#8EB69B]/15 flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#DAF1DE]">
                      Enterprise Team Directory ({team.length})
                    </h3>
                    <p className="text-[11px] text-[#8EB69B]">
                      Role-Based Access Control enforced on every API mutation
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadAdminData}
                    className="rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/70 hover:bg-[#163832] p-1.5 text-[#DAF1DE] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-[#8EB69B]/10">
                  {team.map((m) => (
                    <div
                      key={m.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-[#DAF1DE]">{m.fullName}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                              m.role === 'ADMIN'
                                ? 'bg-[#DAF1DE] text-[#051F20]'
                                : m.role === 'OPERATOR'
                                ? 'bg-[#235347] text-[#DAF1DE]'
                                : 'bg-[#051F20] text-[#8EB69B] border border-[#8EB69B]/30'
                            }`}
                          >
                            {m.role}
                          </span>
                          {!m.isActive && (
                            <span className="rounded bg-red-500/20 border border-red-400/40 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-red-200">
                              SUSPENDED
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10.5px] text-[#8EB69B] mt-0.5">
                          {m.email} · {m.organizationName}
                        </div>
                      </div>

                      {m.id !== user.id && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleToggleUser(m)}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                            m.isActive
                              ? 'border border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                              : 'bg-[#DAF1DE] text-[#051F20]'
                          }`}
                        >
                          {m.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCreateUser} className="lg:col-span-4 rounded-2xl sg-glass p-4 space-y-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <UserPlus className="h-4 w-4 text-[#DAF1DE]" />
                  <h3 className="font-display text-sm font-bold text-[#DAF1DE]">
                    Add Enterprise User
                  </h3>
                </div>

                <div>
                  <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Full Name</label>
                  <input
                    required
                    value={newUserForm.fullName}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Engr. Maria Santos"
                    className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 px-3 py-2 text-xs text-[#DAF1DE] focus:border-[#DAF1DE] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Work Email</label>
                  <input
                    type="email"
                    required
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="maria@company.ph"
                    className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 px-3 py-2 text-xs text-[#DAF1DE] focus:border-[#DAF1DE] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">
                    Temporary Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="StrongPass@2026!"
                    className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 px-3 py-2 text-xs text-[#DAF1DE] focus:border-[#DAF1DE] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Access Role</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) =>
                      setNewUserForm((f) => ({ ...f, role: e.target.value as EnterpriseRole }))
                    }
                    className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 px-3 py-2 text-xs font-semibold text-[#DAF1DE]"
                  >
                    <option value="OPERATOR">OPERATOR (Relays, Weather &amp; Settings)</option>
                    <option value="VIEWER">VIEWER (Read-Only Executive Audit)</option>
                    <option value="ADMIN">ADMIN (Full Fleet &amp; Security)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'create-user'}
                  className="w-full rounded-xl bg-[#DAF1DE] hover:bg-white py-2 font-display text-xs font-bold text-[#051F20] cursor-pointer"
                >
                  {busy === 'create-user' ? 'Creating...' : 'Create Account'}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* ==================== SUB-VIEW 3: IMMUTABLE AUDIT LOG ==================== */}
      {subView === 'audit' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {!isAdmin ? (
            <div className="rounded-2xl sg-glass p-6 flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DAF1DE] text-[#051F20] shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#DAF1DE]">
                  Audit Trail Restricted to Administrators
                </h3>
                <p className="text-xs text-[#8EB69B] mt-0.5">
                  Sign in as an <strong className="font-mono text-[#DAF1DE]">ADMIN</strong> account to inspect the
                  immutable PostgreSQL security &amp; hardware command log.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl sg-glass flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-[#8EB69B]/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#DAF1DE]">
                    Immutable Security &amp; Operations Audit Trail
                  </h3>
                  <p className="text-[11px] text-[#8EB69B]">
                    Tracks logins, hardware provisioning, API key rotations, weather syncs &amp; PDF exports
                  </p>
                </div>
                <input
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter by email, action, or site..."
                  className="rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 px-3 py-1.5 text-xs text-[#DAF1DE] placeholder:text-[#8EB69B]/60 w-60 focus:border-[#DAF1DE] focus:outline-none"
                />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#051F20] border-b border-[#8EB69B]/20 font-mono text-[10px] uppercase text-[#8EB69B]">
                    <tr>
                      <th className="px-4 py-2">Timestamp</th>
                      <th className="px-4 py-2">Actor</th>
                      <th className="px-4 py-2">Action</th>
                      <th className="px-4 py-2">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#8EB69B]/10 font-mono text-[11px]">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#163832]/45">
                        <td className="px-4 py-2 text-[#8EB69B] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-PH', {
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-2 text-[#DAF1DE] font-semibold">{log.actorEmail}</td>
                        <td className="px-4 py-2">
                          <span className="rounded bg-[#DAF1DE]/15 border border-[#DAF1DE]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#DAF1DE]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-[#8EB69B]">
                          {log.entityType}:{log.entityId.slice(0, 18)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== PROVISION NEW SITE MODAL ==================== */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleProvisionSubmit}
            className="w-full max-w-md rounded-2xl sg-glass p-5 space-y-3.5 text-xs text-[#DAF1DE]"
          >
            <div className="flex items-center justify-between border-b border-[#8EB69B]/20 pb-2.5">
              <div>
                <h3 className="font-display text-base font-bold text-[#DAF1DE]">
                  Provision New ESP32 Microgrid Site
                </h3>
                <p className="text-[11px] text-[#8EB69B]">
                  Generates a cryptographic one-time hardware API key
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProvisionModal(false)}
                className="rounded-lg p-1 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Site Name</label>
              <input
                required
                value={provisionForm.houseName}
                onChange={(e) => setProvisionForm((f) => ({ ...f, houseName: e.target.value }))}
                placeholder="Tacloban LGU Command Node / Ormoc Solar Villa"
                className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-3 py-2 text-xs text-[#DAF1DE]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">
                Location &amp; Hardware Note
              </label>
              <input
                required
                value={provisionForm.locationLabel}
                onChange={(e) => setProvisionForm((f) => ({ ...f, locationLabel: e.target.value }))}
                placeholder="Leyte · 2.56 kWh LiFePO4 + ESP32 Controller"
                className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-3 py-2 text-xs text-[#DAF1DE]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Weather City</label>
                <select
                  value={provisionForm.cityId}
                  onChange={(e) => setProvisionForm((f) => ({ ...f, cityId: e.target.value }))}
                  className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-2.5 py-2 text-xs text-[#DAF1DE]"
                >
                  {CITIES.map(([id, name]) => (
                    <option key={id} value={id} className="bg-[#051F20]">
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Site Tier</label>
                <select
                  value={provisionForm.siteTier}
                  onChange={(e) =>
                    setProvisionForm((f) => ({
                      ...f,
                      siteTier: e.target.value as 'RESIDENTIAL' | 'COMMERCIAL' | 'ENTERPRISE',
                    }))
                  }
                  className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-2.5 py-2 text-xs text-[#DAF1DE]"
                >
                  <option value="RESIDENTIAL" className="bg-[#051F20]">RESIDENTIAL</option>
                  <option value="COMMERCIAL" className="bg-[#051F20]">COMMERCIAL</option>
                  <option value="ENTERPRISE" className="bg-[#051F20]">ENTERPRISE</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">
                  Battery Capacity (Wh)
                </label>
                <input
                  type="number"
                  required
                  min="10"
                  value={provisionForm.batteryCapacityWh}
                  onChange={(e) =>
                    setProvisionForm((f) => ({ ...f, batteryCapacityWh: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-2.5 py-2 font-mono text-xs text-[#DAF1DE]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">
                  Utility Rate (₱/kWh)
                </label>
                <input
                  type="number"
                  step="0.10"
                  required
                  value={provisionForm.utilityRatePhp}
                  onChange={(e) =>
                    setProvisionForm((f) => ({ ...f, utilityRatePhp: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-2.5 py-2 font-mono text-xs text-[#DAF1DE]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy === 'provision'}
              className="w-full rounded-xl bg-[#DAF1DE] hover:bg-white py-2.5 font-display text-xs font-bold text-[#051F20] cursor-pointer"
            >
              {busy === 'provision' ? 'Provisioning...' : 'Generate Device Code & ESP32 API Key'}
            </button>
          </form>
        </div>
      )}

      {/* ==================== ONE-TIME HARDWARE API KEY REVEAL MODAL ==================== */}
      {revealedKey && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl sg-glass p-5 space-y-3.5 text-xs text-[#DAF1DE]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#DAF1DE]">
                {revealedKey.title}
              </h3>
              <button
                type="button"
                onClick={() => setRevealedKey(null)}
                className="rounded-lg p-1 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-[11.5px] text-amber-100">
              <strong>Copy this ESP32 API Key now.</strong> Only its SHA-256 hash is stored in
              PostgreSQL — it cannot be retrieved again.
            </div>

            <div className="rounded-xl bg-[#051F20] border border-[#8EB69B]/25 p-3.5 text-[#DAF1DE] font-mono text-[11px] space-y-1.5">
              <div>
                <span className="text-[#8EB69B]">DEVICE_CODE:</span> {revealedKey.deviceCode}
              </div>
              <div className="break-all">
                <span className="text-[#8EB69B]">X_DEVICE_KEY:</span> {revealedKey.apiKey}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  copyOneTimeKey(`DEVICE_CODE=${revealedKey.deviceCode}\nAPI_KEY=${revealedKey.apiKey}`)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DAF1DE] hover:bg-white px-4 py-2 font-display text-xs font-bold text-[#051F20] cursor-pointer"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? 'Copied Credentials!' : 'Copy ESP32 Credentials'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
