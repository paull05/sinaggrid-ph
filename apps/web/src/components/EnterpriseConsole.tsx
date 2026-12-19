import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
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
import { GlassStage } from './GlassStage';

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
  onSelectSite,
  onFleetChanged,
  onToast,
}: Props) {
  const isAdmin = user.role === 'ADMIN';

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
      // ignore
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
    const houseName = provisionForm.houseName.trim();
    const locationLabel = provisionForm.locationLabel.trim();
    if (houseName.length < 2 || locationLabel.length < 2) {
      onToast('Site Name and Location must each be at least 2 characters.');
      return;
    }
    setBusy('provision');
    try {
      const created = await apiRequest<ProvisionedDeviceResult>('/fleet/devices', {
        method: 'POST',
        body: JSON.stringify({
          houseName,
          locationLabel,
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
      onToast(`Provisioned ${created.deviceCode} with SHA-256 key.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Provisioning failed');
    } finally {
      setBusy(null);
    }
  };

  const handleRotateKey = async (deviceCode: string) => {
    if (!window.confirm(`Rotate ESP32 API key for ${deviceCode}? Previous credentials will be revoked immediately.`)) {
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
      onToast(`Rotated API key for ${deviceCode}.`);
      loadAdminData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Key rotation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = newUserForm.fullName.trim();
    const email = newUserForm.email.trim();
    if (fullName.length < 2) {
      onToast('Full Name must be at least 2 characters.');
      return;
    }
    setBusy('create-user');
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ ...newUserForm, fullName, email }),
      });
      setNewUserForm({ fullName: '', email: '', password: '', role: 'OPERATOR' });
      await loadAdminData();
      onToast('New enterprise user added.');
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
      // ignore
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
    <GlassStage>
      <div className="flex-1 min-h-0 max-w-7xl w-full mx-auto flex flex-col gap-3.5 lg:gap-4">
      <section className="rounded-2xl sg-glass px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['fleet', 'Multi-Site Fleet', Building2],
              ['team', 'Team & RBAC', Users],
              ['audit', 'Audit Log', ScrollText],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubView(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                subView === id
                  ? 'bg-white text-[#090C0B] font-semibold'
                  : 'bg-[#090C0B] text-[#7C8883] border border-white/[0.08] hover:text-white'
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-[#E6ECE9] px-3 py-1.5 text-xs font-semibold text-[#090C0B] cursor-pointer transition-colors"
          >
            <FileDown className="h-3.5 w-3.5" />
            {busy === `pdf-${activeDeviceCode}` ? 'Generating...' : 'Executive PDF Report'}
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleGeneratePdf(activeDeviceCode, 'json')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#161B19] hover:border-white/25 px-2.5 py-1.5 font-mono text-[11px] text-white cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5 text-[#7C8883]" />
            JSON
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowProvisionModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#34D399]/15 hover:bg-[#34D399]/25 border border-[#34D399]/35 px-3 py-1.5 text-xs font-medium text-[#34D399] cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Provision New Site
            </button>
          )}
        </div>
      </section>

      {subView === 'fleet' && fleet && (
        <div className="flex-1 min-h-0 flex flex-col gap-3.5 lg:gap-4">
          <div className="rounded-2xl sg-glass grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] shrink-0">
            <div className="px-5 py-3.5">
              <div className="text-[11px] text-[#7C8883]">Managed Fleet Sites</div>
              <div className="text-3xl font-light tracking-tight text-white mt-1">
                {fleet.totals.onlineSites}
                <span className="text-base text-[#7C8883]">/{fleet.totals.totalSites}</span>
              </div>
              <div className="font-mono text-[10px] text-[#7C8883] mt-0.5">
                {fleet.totals.totalCapacityWh.toLocaleString()} Wh total storage
              </div>
            </div>

            <div className="px-5 py-3.5">
              <div className="text-[11px] text-[#7C8883]">Fleet Solar Harvest</div>
              <div className="text-3xl font-light tracking-tight text-white mt-1">
                {fleet.totals.totalSolarKwh.toFixed(2)}
                <span className="text-sm text-[#7C8883] ml-1">kWh</span>
              </div>
              <div className="font-mono text-[10px] text-[#7C8883] mt-0.5">Verified PostgreSQL telemetry</div>
            </div>

            <div className="px-5 py-3.5">
              <div className="flex items-center justify-between text-[11px] text-[#7C8883]">
                <span>CO₂ Emissions Avoided</span>
                <Leaf className="h-3.5 w-3.5 text-[#34D399]" />
              </div>
              <div className="text-3xl font-light tracking-tight text-white mt-1">
                {fleet.totals.totalCo2AvoidedKg.toFixed(2)}
                <span className="text-sm text-[#7C8883] ml-1">kg</span>
              </div>
              <div className="font-mono text-[10px] text-[#7C8883] mt-0.5">PH DOE Factor (0.7122)</div>
            </div>

            <div className="px-5 py-3.5">
              <div className="text-[11px] text-[#7C8883]">Portfolio Bill Savings</div>
              <div className="text-3xl font-light tracking-tight text-white mt-1">
                ₱{fleet.totals.totalSavingsPhp.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="font-mono text-[10px] text-[#34D399] mt-0.5">
                {fleet.totals.totalOpenAlerts} open alert(s) across fleet
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 lg:gap-4 items-stretch">
              {fleet.sites.map((site) => {
                const isSelected = site.deviceCode === activeDeviceCode;
                return (
                  <div
                    key={site.id}
                    className={`rounded-2xl p-4 sm:p-5 sg-glass transition-colors ${
                      isSelected ? 'border-[#34D399]/35' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10.5px] font-semibold rounded bg-white text-[#090C0B] px-2 py-0.5">
                            {site.deviceCode}
                          </span>
                          <span className="font-mono text-[10px] rounded bg-white/[0.06] text-[#9AA8A2] px-2 py-0.5">
                            {site.siteTier}
                          </span>
                          {isSelected && (
                            <span className="font-mono text-[10px] text-[#34D399]">● ACTIVE</span>
                          )}
                        </div>
                        <h3 className="text-[15px] font-medium text-white mt-2">{site.houseName}</h3>
                        <p className="text-[11px] text-[#7C8883]">{site.locationLabel}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-2xl font-light text-white">
                          {site.latest ? `${Math.round(site.latest.batterySocPct)}%` : '--'}
                        </div>
                        <div className="font-mono text-[10px] text-[#7C8883]">{site.batteryCapacityWh} Wh</div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-[#090C0B] border border-white/[0.06] p-2.5 font-mono text-[11px]">
                      <div>
                        <span className="block text-[9px] text-[#7C8883]">SOLAR</span>
                        <span className="text-white">{site.latest ? `${site.latest.solarPowerW.toFixed(1)}W` : '0W'}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#7C8883]">LOAD</span>
                        <span className="text-white">{site.latest ? `${site.latest.loadPowerW.toFixed(1)}W` : '0W'}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#7C8883]">ZONES</span>
                        <span className="text-white">{site.activeZones}/{site.totalZones} ON</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-[#7C8883]">SAVED</span>
                        <span className="text-[#34D399]">₱{site.estimatedSavingsPhp.toFixed(0)}</span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectSite(site.deviceCode)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-white/[0.08] text-white'
                              : 'bg-white hover:bg-[#E6ECE9] text-[#090C0B] font-semibold'
                          }`}
                        >
                          {isSelected ? 'Active Site' : 'Switch Site'}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleGeneratePdf(site.deviceCode, 'pdf')}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#090C0B] hover:border-white/25 px-2.5 py-1.5 font-mono text-[10.5px] text-white cursor-pointer"
                        >
                          <FileDown className="h-3 w-3 text-[#7C8883]" />
                          PDF
                        </button>
                      </div>

                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleRotateKey(site.deviceCode)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#090C0B] hover:border-white/25 px-2.5 py-1.5 font-mono text-[10px] text-[#7C8883] hover:text-white cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" />
                          Rotate Key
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

      {subView === 'team' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:items-stretch lg:overflow-hidden">
          {!isAdmin ? (
            <div className="lg:col-span-12 rounded-2xl sg-card p-6 flex items-center gap-4 self-start">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.08] text-white shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-white">Administrator Access Required</h3>
                <p className="text-xs text-[#7C8883] mt-0.5">
                  Current role: <span className="font-mono text-white">{user.role}</span>. User management is restricted to ADMIN accounts.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="lg:col-span-8 rounded-2xl sg-glass overflow-hidden flex flex-col min-h-0">
                <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between shrink-0">
                  <div>
                    <h3 className="text-sm font-medium text-white">Enterprise Team ({team.length})</h3>
                    <p className="text-[11px] text-[#7C8883]">RBAC enforced on UI and API layers</p>
                  </div>
                  <button
                    type="button"
                    onClick={loadAdminData}
                    className="rounded-lg border border-white/[0.08] bg-[#090C0B] hover:border-white/20 p-1.5 text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]">
                  {team.map((m) => (
                    <div key={m.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-white">{m.fullName}</span>
                          <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[9.5px] text-white">
                            {m.role}
                          </span>
                          {!m.isActive && (
                            <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-mono text-[9.5px] text-red-300">
                              SUSPENDED
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10.5px] text-[#7C8883] mt-0.5">
                          {m.email} · {m.organizationName}
                        </div>
                      </div>

                      {m.id !== user.id && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleToggleUser(m)}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[10px] cursor-pointer ${
                            m.isActive
                              ? 'border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                              : 'bg-white text-[#090C0B] font-semibold'
                          }`}
                        >
                          {m.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCreateUser} className="lg:col-span-4 rounded-2xl sg-card p-4 space-y-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <UserPlus className="h-4 w-4 text-white" />
                  <h3 className="text-sm font-medium text-white">Add Enterprise User</h3>
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Full Name</label>
                  <input
                    required
                    minLength={2}
                    value={newUserForm.fullName}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Engr. Maria Santos"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] px-3 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Work Email</label>
                  <input
                    type="email"
                    required
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="maria@company.ph"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] px-3 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Password (min 8 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="StrongPass@2026!"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] px-3 py-2 text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Role</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm((f) => ({ ...f, role: e.target.value as EnterpriseRole }))}
                    className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] px-3 py-2 text-xs text-white"
                  >
                    <option value="OPERATOR">OPERATOR</option>
                    <option value="VIEWER">VIEWER (Read-Only)</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'create-user'}
                  className="w-full rounded-lg bg-white hover:bg-[#E6ECE9] py-2 text-xs font-semibold text-[#090C0B] cursor-pointer"
                >
                  {busy === 'create-user' ? 'Creating...' : 'Create Account'}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {subView === 'audit' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {!isAdmin ? (
            <div className="rounded-2xl sg-card p-6 flex items-center gap-4">
              <ShieldCheck className="h-5 w-5 text-white shrink-0" />
              <div>
                <h3 className="text-sm font-medium text-white">Audit Log Restricted to Administrators</h3>
                <p className="text-xs text-[#7C8883] mt-0.5">Sign in as ADMIN to inspect the immutable audit trail.</p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl sg-glass flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-medium text-white">Security &amp; Operations Audit Trail</h3>
                  <p className="text-[11px] text-[#7C8883]">Immutable PostgreSQL log of logins, keys, weather &amp; reports</p>
                </div>
                <input
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter actor, action, or site..."
                  className="rounded-lg border border-white/[0.09] bg-[#090C0B] px-3 py-1.5 text-xs text-white placeholder:text-[#5B6661] w-60 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="sticky top-0 bg-[#090C0B] border-b border-white/[0.08] font-mono text-[10px] uppercase text-[#7C8883]">
                    <tr>
                      <th className="px-4 py-2">Timestamp</th>
                      <th className="px-4 py-2">Actor</th>
                      <th className="px-4 py-2">Action</th>
                      <th className="px-4 py-2">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-[#7C8883]">
                          No matching audit events yet.
                        </td>
                      </tr>
                    ) : filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-2 text-[#7C8883] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-PH', {
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-2 text-white">{log.actorEmail}</td>
                        <td className="px-4 py-2">
                          <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-[#34D399]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-[#9AA8A2]">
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

      {/* Provision New Site Modal */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4">
          <form onSubmit={handleProvisionSubmit} className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl sg-card-elevated p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <div>
                <h3 className="text-sm font-medium text-white">Provision New ESP32 Site</h3>
                <p className="text-[11px] text-[#7C8883]">Generates a one-time SHA-256 hardware API key</p>
              </div>
              <button type="button" onClick={() => setShowProvisionModal(false)} className="text-[#7C8883] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Site Name</label>
              <input
                required
                minLength={2}
                value={provisionForm.houseName}
                onChange={(e) => setProvisionForm((f) => ({ ...f, houseName: e.target.value }))}
                placeholder="Tacloban LGU Command Node"
                className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Location &amp; Hardware</label>
              <input
                required
                minLength={2}
                value={provisionForm.locationLabel}
                onChange={(e) => setProvisionForm((f) => ({ ...f, locationLabel: e.target.value }))}
                placeholder="Leyte · 2.56 kWh LiFePO4 + ESP32"
                className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] text-[#7C8883] mb-1">City</label>
                <select
                  value={provisionForm.cityId}
                  onChange={(e) => setProvisionForm((f) => ({ ...f, cityId: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-2.5 py-2 text-xs text-white"
                >
                  {CITIES.map(([id, name]) => (
                    <option key={id} value={id} className="bg-[#111514]">
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Tier</label>
                <select
                  value={provisionForm.siteTier}
                  onChange={(e) =>
                    setProvisionForm((f) => ({
                      ...f,
                      siteTier: e.target.value as 'RESIDENTIAL' | 'COMMERCIAL' | 'ENTERPRISE',
                    }))
                  }
                  className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-2.5 py-2 text-xs text-white"
                >
                  <option value="RESIDENTIAL" className="bg-[#111514]">RESIDENTIAL</option>
                  <option value="COMMERCIAL" className="bg-[#111514]">COMMERCIAL</option>
                  <option value="ENTERPRISE" className="bg-[#111514]">ENTERPRISE</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Battery (Wh)</label>
                <input
                  type="number"
                  required
                  min="10"
                  value={provisionForm.batteryCapacityWh}
                  onChange={(e) => setProvisionForm((f) => ({ ...f, batteryCapacityWh: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Rate (₱/kWh)</label>
                <input
                  type="number"
                  step="0.10"
                  required
                  value={provisionForm.utilityRatePhp}
                  onChange={(e) => setProvisionForm((f) => ({ ...f, utilityRatePhp: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy === 'provision'}
              className="w-full rounded-lg bg-white hover:bg-[#E6ECE9] py-2.5 text-xs font-semibold text-[#090C0B] cursor-pointer"
            >
              {busy === 'provision' ? 'Provisioning...' : 'Generate Device Code & API Key'}
            </button>
          </form>
        </div>
      )}

      {/* One-Time Key Modal */}
      {revealedKey && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl sg-card-elevated p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-white">{revealedKey.title}</h3>
              <button type="button" onClick={() => setRevealedKey(null)} className="text-[#7C8883] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11.5px] text-amber-200">
              <strong>Copy this ESP32 API Key now.</strong> Only its SHA-256 hash is stored in PostgreSQL.
            </div>
            <div className="rounded-lg bg-[#090C0B] border border-white/[0.08] p-3.5 font-mono text-[11px] space-y-1.5 text-white">
              <div><span className="text-[#7C8883]">DEVICE_CODE:</span> {revealedKey.deviceCode}</div>
              <div className="break-all"><span className="text-[#7C8883]">X_DEVICE_KEY:</span> {revealedKey.apiKey}</div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => copyOneTimeKey(`DEVICE_CODE=${revealedKey.deviceCode}\nAPI_KEY=${revealedKey.apiKey}`)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-[#E6ECE9] px-4 py-2 text-xs font-semibold text-[#090C0B] cursor-pointer"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? 'Copied!' : 'Copy Credentials'}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </GlassStage>
  );
}
