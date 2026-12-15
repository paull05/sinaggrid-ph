import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  RefreshCw,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';
import { API_BASE, type AuthUser, type DashboardSnapshot, type WeatherIntelligenceReport } from '../lib/api';

const PINOUT_ROWS = [
  ['2.4" TFT SPI (ILI9341)', 'SCK 18 · MOSI 23 · MISO 19 · CS 5 · DC 16 · RST 17'],
  ['Relay 1 (Tier 2 Essential)', 'GPIO 26 (Living Room / Mini Fan)'],
  ['Relay 2 (Tier 3 Comfort)', 'GPIO 27 (Porch / Outdoor Light)'],
  ['Solar & Battery Voltage', 'GPIO 34 & GPIO 35 (ADC1 · Wi-Fi Safe)'],
  ['LDR & DHT11/22 Temp', 'GPIO 32 (ADC1) & GPIO 33'],
  ['Buzzer & Screen Button', 'GPIO 25 & GPIO 14 (or Built-in BOOT GPIO 0)'],
  ['Reserved I2C (INA219)', 'GPIO 21 (SDA) & GPIO 22 (SCL)'],
];

interface HealthState {
  status: string;
  dbEngine: string;
  latencyMs: number;
  checkedAt: string;
}

interface Props {
  open: boolean;
  user: AuthUser;
  data: DashboardSnapshot;
  weather: WeatherIntelligenceReport | null;
  onClose: () => void;
}

export function SystemHealthModal({ open, user, data, weather, onClose }: Props) {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  const runHealthCheck = async () => {
    setChecking(true);
    setCheckError(null);
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_BASE}/api/v1/health`, { credentials: 'include' });
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      if (!res.ok) throw new Error(`Health endpoint returned HTTP ${res.status}`);
      const json = (await res.json()) as { status?: string; dbEngine?: string };
      setHealth({
        status: json.status || 'ok',
        dbEngine: json.dbEngine || 'postgresql',
        latencyMs,
        checkedAt: new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Connectivity check failed');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (open) runHealthCheck();
  }, [open]);

  if (!open) return null;

  const checks = [
    {
      label: 'API & Database Health',
      ok: Boolean(health && health.status === 'ok' && !checkError),
      detail: health
        ? `${health.dbEngine.toUpperCase()} · ${health.latencyMs}ms RTT`
        : checking
        ? 'Checking...'
        : checkError || 'Unavailable',
    },
    {
      label: 'Workspace Isolation & RBAC',
      ok: Boolean(user.activeWorkspaceId),
      detail: `${user.role} · ${user.activeWorkspaceName}`,
    },
    {
      label: 'Weather Guard Intelligence',
      ok: Boolean(weather),
      detail: weather
        ? `${weather.source} · ${weather.city.name}`
        : 'Pending forecast sync',
    },
    {
      label: 'ESP32 Edge Sync & Hysteresis',
      ok: data.zones.length >= 3,
      detail: `${data.device.deviceCode} · ${data.zones.length} priority tiers active`,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90dvh] rounded-2xl sg-card-elevated overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#34D399]/12 border border-[#34D399]/30 flex items-center justify-center">
              <Cpu className="h-4 w-4 text-[#34D399]" />
            </div>
            <div>
              <h2 className="text-sm font-medium text-white">System Diagnostics &amp; ESP32 Pinout</h2>
              <p className="text-[11px] font-mono text-[#7C8883]">
                {data.device.deviceCode} · {data.device.firmwareVersion}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7C8883] hover:text-white cursor-pointer"
            aria-label="Close system diagnostics"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Live Defense Self-Test */}
          <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#9AA8A2]">
                <Activity className="h-3.5 w-3.5 text-[#34D399]" />
                Live Readiness Check {health ? `· ${health.checkedAt}` : ''}
              </span>
              <button
                type="button"
                disabled={checking}
                onClick={runHealthCheck}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#111514] hover:border-white/25 px-2.5 py-1 font-mono text-[10px] text-white cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
                Re-test
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {checks.map((c) => (
                <div
                  key={c.label}
                  className="rounded-lg border border-white/[0.06] bg-[#111514] px-3 py-2 flex items-start gap-2"
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                      c.ok ? 'text-[#34D399]' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-white">{c.label}</div>
                    <div className="font-mono text-[9.5px] text-[#7C8883] truncate">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Hardware Pinout Map */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#7C8883]">
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="h-3 w-3 text-[#34D399]" />
                ESP32 Wiring &amp; GPIO Assignment
              </span>
              <span className="inline-flex items-center gap-1 text-[#9AA8A2]">
                <ShieldCheck className="h-3 w-3 text-[#34D399]" />
                ADC1 Wi-Fi Safe
              </span>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#090C0B] divide-y divide-white/[0.05]">
              {PINOUT_ROWS.map(([part, pins]) => (
                <div key={part} className="px-3.5 py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <span className="text-white">{part}</span>
                  <span className="font-mono text-[11px] text-[#7C8883]">{pins}</span>
                </div>
              ))}
            </div>
          </div>

          {/* API Endpoints */}
          <div className="rounded-xl bg-[#090C0B] border border-white/[0.07] p-3 font-mono text-[10.5px] text-[#9AA8A2] space-y-1">
            <div className="flex items-center gap-1.5 text-white mb-1">
              <Database className="h-3 w-3 text-[#34D399]" />
              <span>Hardware &amp; Cloud Ingestion Endpoints</span>
            </div>
            <div>POST /api/v1/iot/telemetry (X-Device-Key SHA-256)</div>
            <div>POST /api/v1/iot/sync-batch (LittleFS Offline Sync)</div>
            <div>POST /api/v1/devices/:code/simulate-custom (Interactive Lab)</div>
          </div>
        </div>
      </div>
    </div>
  );
}
