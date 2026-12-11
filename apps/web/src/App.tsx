import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  CloudRain,
  Cpu,
  Flame,
  LayoutDashboard,
  Power,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sun,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { PowerChart } from './components/PowerChart';
import { SolarHouseVisual } from './components/SolarHouseVisual';
import { TftHudSimulator } from './components/TftHudSimulator';
import { apiRequest, type DashboardSnapshot, type LoadZone, type SimulationScenario } from './lib/api';

type ActiveTab = 'overview' | 'controls' | 'telemetry';
type AlertFilter = 'all' | 'open' | 'resolved';

const CARD =
  'rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)]';

const PINOUT_ROWS = [
  ['2.4" TFT SPI (ILI9341)', 'SCK 18 · MOSI 23 · MISO 19 · CS 5 · DC 16 · RST 17'],
  ['Relay 1 (Tier 2 Essential)', 'GPIO 26 (Living Room / Mini Fan)'],
  ['Relay 2 (Tier 3 Comfort)', 'GPIO 27 (Porch / Outdoor Light)'],
  ['Solar & Battery Voltage', 'GPIO 34 & GPIO 35 (ADC1 · Wi-Fi Safe)'],
  ['LDR & DHT11/22 Temp', 'GPIO 32 (ADC1) & GPIO 33'],
  ['Buzzer & Screen Button', 'GPIO 25 & GPIO 14 (INPUT_PULLUP)'],
  ['Reserved I2C (INA219)', 'GPIO 21 (SDA) & GPIO 22 (SCL)'],
];

export function App() {
  const [lang, setLang] = useState<'fil' | 'en'>('fil');
  const [tab, setTab] = useState<ActiveTab>('overview');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [showHardwareModal, setShowHardwareModal] = useState(false);

  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSim, setActiveSim] = useState<SimulationScenario | null>('SUNNY_NOON');
  const [toast, setToast] = useState<string | null>(null);

  // Full editable Microgrid Settings (wired to PostgreSQL!)
  const [settingsForm, setSettingsForm] = useState({
    utilityRatePhp: '12.50',
    batteryCapacityWh: '37',
    reserveSocPct: '15',
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  const load = async (syncForm = false) => {
    const snap = await apiRequest<DashboardSnapshot>('/dashboard?device=SG-HOUSE-01');
    setData(snap);
    if (syncForm || !settingsLoaded) {
      setSettingsForm({
        utilityRatePhp: String(snap.device.utilityRatePhp),
        batteryCapacityWh: String(snap.device.batteryCapacityWh),
        reserveSocPct: String(snap.device.reserveSocPct),
      });
      setSettingsLoaded(true);
    }
  };

  useEffect(() => {
    load(true);
    const timer = setInterval(() => load(false), 6000);
    return () => clearInterval(timer);
  }, []);

  const triggerSim = async (scenario: SimulationScenario, label: string) => {
    setBusy(scenario);
    setActiveSim(scenario);
    try {
      await apiRequest('/devices/SG-HOUSE-01/simulate', {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      await load(false);
      setToast(`${label} — ${t('na-update na ang telemetry, relays, at 2.4" TFT HUD.', 'telemetry, relays, and 2.4" TFT HUD updated.')}`);
    } finally {
      setBusy(null);
    }
  };

  const toggleZoneManual = async (z: LoadZone) => {
    if (z.priorityTier === 1) return;
    setBusy(`zone-${z.channelNum}`);
    try {
      await apiRequest(`/devices/SG-HOUSE-01/zones/${z.channelNum}`, {
        method: 'PATCH',
        body: JSON.stringify({ currentState: !z.currentState, manualOverride: true }),
      });
      await load(false);
      setToast(`${z.zoneName}: ${!z.currentState ? 'FORCED ON' : 'FORCED OFF'} (queued to ESP32)`);
    } finally {
      setBusy(null);
    }
  };

  const restoreZoneAuto = async (z: LoadZone) => {
    setBusy(`auto-${z.channelNum}`);
    try {
      await apiRequest(`/devices/SG-HOUSE-01/zones/${z.channelNum}`, {
        method: 'PATCH',
        body: JSON.stringify({ manualOverride: false }),
      });
      await load(false);
      setToast(`${z.zoneName}: ${t('balik sa Auto Load-Shedding.', 'returned to Auto Load-Shedding.')}`);
    } finally {
      setBusy(null);
    }
  };

  const updateZoneShed = async (z: LoadZone, shedBelowSocPct: number) => {
    await apiRequest(`/devices/SG-HOUSE-01/zones/${z.channelNum}`, {
      method: 'PATCH',
      body: JSON.stringify({
        shedBelowSocPct,
        restoreAboveSocPct: Math.min(95, shedBelowSocPct + 10),
      }),
    });
    await load(false);
  };

  const saveMicrogridSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('settings');
    try {
      await apiRequest('/devices/SG-HOUSE-01/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          utilityRatePhp: Number(settingsForm.utilityRatePhp),
          batteryCapacityWh: Number(settingsForm.batteryCapacityWh),
          reserveSocPct: Number(settingsForm.reserveSocPct),
        }),
      });
      await load(true);
      setToast(t('Na-save ang microgrid parameters sa PostgreSQL.', 'Saved microgrid parameters to PostgreSQL.'));
    } finally {
      setBusy(null);
    }
  };

  const handleResolveAlert = async (id: string) => {
    await apiRequest(`/alerts/${id}/resolve`, { method: 'POST' });
    await load(false);
  };

  const handleResolveAllAlerts = async () => {
    if (!data) return;
    const open = data.alerts.filter((a) => !a.resolved);
    if (open.length === 0) return;
    setBusy('resolve-all');
    try {
      await Promise.all(open.map((a) => apiRequest(`/alerts/${a.id}/resolve`, { method: 'POST' })));
      await load(false);
      setToast(t(`Na-resolve ang ${open.length} alert(s).`, `Resolved ${open.length} alert(s).`));
    } finally {
      setBusy(null);
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6FAF7] text-xs font-mono text-[#235347]">
        LOADING SINAGGRID PH...
      </div>
    );
  }

  const { device, latest, analytics, zones, history, alerts, recentCommands } = data;
  const openAlerts = alerts.filter((a) => !a.resolved);
  const filteredAlerts =
    alertFilter === 'open'
      ? openAlerts
      : alertFilter === 'resolved'
      ? alerts.filter((a) => a.resolved)
      : alerts;

  return (
    <div className="min-h-screen flex flex-col bg-[#EDF5EF] text-[#051F20]">
      {/* Refined Deep Forest Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B2B26] text-[#DAF1DE] border-b border-[#163832]">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-5 gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#163832] border border-[#235347] text-[#DAF1DE]">
              <Sun className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <span className="text-[15px] font-bold tracking-[-0.02em] text-[#DAF1DE]">SinagGrid</span>
              <span className="ml-1.5 rounded bg-[#235347] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#DAF1DE]">
                PH
              </span>
            </div>
          </div>

          {/* Segmented Navigation */}
          <nav className="hidden md:flex items-center gap-1 rounded-lg bg-[#051F20] border border-[#163832] p-1">
            {(
              [
                ['overview', t('Overview', 'Overview'), LayoutDashboard],
                ['controls', t('Relays & Rules', 'Relays & Rules'), Sliders],
                ['telemetry', t('Charts & Alerts', 'Charts & Alerts'), Activity],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tab === key
                    ? 'bg-[#DAF1DE] text-[#051F20] font-semibold'
                    : 'text-[#8EB69B] hover:text-[#DAF1DE]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {key === 'telemetry' && openAlerts.length > 0 && (
                  <span
                    className={`ml-0.5 rounded px-1.5 text-[10px] font-mono ${
                      tab === key ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'bg-[#163832] text-[#DAF1DE]'
                    }`}
                  >
                    {openAlerts.length}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Right Controls: Hardware Pinout Modal + FIL | EN */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowHardwareModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#163832] hover:bg-[#235347] border border-[#235347] px-2.5 py-1.5 font-mono text-[10px] text-[#DAF1DE] transition-colors cursor-pointer"
            >
              <Cpu className="h-3.5 w-3.5 text-[#8EB69B]" />
              {device.deviceCode}
            </button>

            <div className="inline-flex rounded-lg bg-[#051F20] border border-[#163832] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setLang('fil')}
                className={`rounded px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'fil' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                FIL
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'en' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Tabs */}
        <div className="md:hidden border-t border-[#163832] px-4 py-2 flex gap-1.5 bg-[#051F20]">
          {(
            [
              ['overview', 'Overview'],
              ['controls', 'Relays'],
              ['telemetry', `Charts (${openAlerts.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
                tab === key ? 'bg-[#DAF1DE] text-[#051F20] font-semibold' : 'text-[#8EB69B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-5 py-7 space-y-6">
          {/* Clean Test Scenario Strip */}
          <section className={`${CARD} px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex items-center gap-2 shrink-0">
              <span className="h-2 w-2 rounded-full bg-[#235347]" />
              <span className="text-xs font-semibold text-[#051F20]">
                {t('Test Scenario:', 'Test Scenario:')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['SUNNY_NOON', 'Sunny 88%', Sun],
                  ['CLOUDY_AFTERNOON', 'Cloudy · Shed T3', CloudRain],
                  ['TYPHOON_BROWNOUT', 'Brownout · Shed T2/T3', AlertTriangle],
                  ['THERMAL_OVERHEAT', 'Overheat 48°C', Flame],
                  ['OFFLINE_BURST_SYNC', 'LittleFS Sync', Wifi],
                ] as const
              ).map(([sc, lbl, Icon]) => {
                const selected = activeSim === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => triggerSim(sc, lbl)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      selected
                        ? 'bg-[#0B2B26] text-[#DAF1DE]'
                        : 'bg-[#F6FAF7] text-[#163832] border border-[#DCE8E0] hover:bg-[#DAF1DE]/70'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {lbl}
                  </button>
                );
              })}
            </div>
          </section>

          {toast && (
            <div className="flex items-center justify-between rounded-xl border border-[#235347]/30 bg-[#DAF1DE]/70 text-[#051F20] px-4 py-2.5 text-xs font-medium">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-[#163832] hover:text-[#051F20] font-mono text-[10px] cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          )}

          {/* ===================== TAB 1: OVERVIEW ===================== */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* 4 Uniform Flat KPI Cards */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={`${CARD} p-5`}>
                  <div className="flex items-center justify-between text-xs text-[#235347]">
                    <span className="font-medium">{t('Solar Input', 'Solar Input')}</span>
                    <Sun className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {latest.solarPowerW.toFixed(2)}
                    <span className="text-sm font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[11px] font-mono text-[#235347]/80 mt-1">
                    {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                  </p>
                </div>

                <div className={`${CARD} p-5`}>
                  <div className="flex items-center justify-between text-xs text-[#235347]">
                    <span className="font-medium">{t('Battery SoC', 'Battery SoC')}</span>
                    <BatteryCharging className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {Math.round(latest.batterySocPct)}
                    <span className="text-sm font-medium text-[#235347] ml-0.5">%</span>
                  </p>
                  <p className="text-[11px] text-[#235347]/85 mt-1">
                    {analytics.estimatedRuntimeHours !== null
                      ? t(`${analytics.estimatedRuntimeHours} hrs natitira`, `${analytics.estimatedRuntimeHours} hrs remaining`)
                      : analytics.estimatedTimeToFullHours !== null
                      ? t(`Puno sa ${analytics.estimatedTimeToFullHours} hrs`, `Full in ${analytics.estimatedTimeToFullHours} hrs`)
                      : t('Balanced / Full', 'Balanced / Full')}
                  </p>
                </div>

                <div className={`${CARD} p-5`}>
                  <div className="flex items-center justify-between text-xs text-[#235347]">
                    <span className="font-medium">{t('House Load', 'House Load')}</span>
                    <Zap className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {latest.loadPowerW.toFixed(2)}
                    <span className="text-sm font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[11px] font-mono text-[#235347]/80 mt-1">
                    Net {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W · {latest.tempCelsius.toFixed(1)}°C
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-5 text-[#DAF1DE]">
                  <div className="flex items-center justify-between text-xs text-[#8EB69B]">
                    <span className="font-medium">{t('Est. Peso Savings', 'Est. Peso Savings')}</span>
                    <span className="font-mono text-[10px]">₱{device.utilityRatePhp}/kWh</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-2">
                    ₱{analytics.estimatedSavingsPhp.toFixed(2)}
                  </p>
                  <p className="text-[11px] font-mono text-[#8EB69B] mt-1">
                    {device.totalSolarKwh.toFixed(3)} kWh harvested
                  </p>
                </div>
              </section>

              {/* Main Stage: Light Blueprint House + Authentic Dark 2.4" TFT Hardware Bezel */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8">
                  <SolarHouseVisual data={data} lang={lang} />
                </div>

                <div className={`lg:col-span-4 ${CARD} p-5 flex flex-col items-center space-y-4`}>
                  <div className="w-full flex items-center justify-between border-b border-[#EAF2EC] pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[#051F20]">2.4&quot; TFT Hardware HUD</h2>
                      <p className="text-[11px] text-[#235347]/80">ILI9341 · 240×320 SPI</p>
                    </div>
                    <span className="rounded bg-[#DAF1DE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#051F20]">
                      LIVE
                    </span>
                  </div>
                  <TftHudSimulator data={data} />
                </div>
              </section>
            </div>
          )}

          {/* ===================== TAB 2: RELAYS & RULES ===================== */}
          {tab === 'controls' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className={`lg:col-span-8 ${CARD} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-[#EAF2EC] flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#051F20]">
                      {t('3-Tier Priority Relay Control & Hysteresis', '3-Tier Priority Relay Control & Hysteresis')}
                    </h2>
                    <p className="text-[11px] text-[#235347]/80 mt-0.5">
                      {t(
                        'Awtomatikong pinapatay ang non-essential relays kapag bumaba ang battery; may hysteresis para iwas rapid relay chatter.',
                        'Automatically sheds non-essential relays on low battery with hysteresis anti-chatter protection.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#EAF2EC]">
                  {zones.map((z) => (
                    <div key={z.id} className="p-5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#051F20]">{z.zoneName}</span>
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                z.currentState
                                  ? 'bg-[#DAF1DE] text-[#051F20]'
                                  : 'bg-[#FEF2F2] text-[#B91C1C]'
                              }`}
                            >
                              {z.currentState ? 'ON' : z.shedByAutomation ? 'AUTO SHED' : 'OFF'}
                            </span>
                            {z.manualOverride && (
                              <span className="rounded border border-[#8EB69B] px-2 py-0.5 font-mono text-[10px] text-[#163832]">
                                MANUAL
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#235347]/85 mt-0.5">{z.applianceHint}</p>
                        </div>

                        {z.priorityTier > 1 ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => toggleZoneManual(z)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                                z.currentState
                                  ? 'border border-[#DCE8E0] bg-white text-[#051F20] hover:bg-[#F6FAF7]'
                                  : 'bg-[#0B2B26] text-[#DAF1DE] hover:bg-[#163832]'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {z.currentState ? 'Force OFF' : 'Force ON'}
                            </button>
                            {z.manualOverride && (
                              <button
                                type="button"
                                onClick={() => restoreZoneAuto(z)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#DAF1DE] px-2.5 py-1.5 font-medium text-[#051F20] hover:bg-[#8EB69B]/40 cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Auto
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-[10px] font-semibold text-[#235347]">
                            PROTECTED BUS
                          </span>
                        )}
                      </div>

                      {z.priorityTier > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <span className="text-[11px] text-[#235347]">
                            Auto-Shed <strong className="font-mono text-[#051F20]">&lt; {z.shedBelowSocPct}%</strong> · Restore{' '}
                            <strong className="font-mono text-[#051F20]">≥ {z.restoreAboveSocPct}%</strong>
                          </span>
                          <input
                            type="range"
                            min={20}
                            max={80}
                            step={5}
                            value={z.shedBelowSocPct}
                            onChange={(e) => updateZoneShed(z, Number(e.target.value))}
                            className="w-40 accent-[#235347]"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-5">
                {/* Brownout Runtime Comparison */}
                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-5 text-[#DAF1DE] space-y-3 text-xs">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                    Brownout Runtime Metric
                  </p>
                  <div className="space-y-2 border-t border-[#163832] pt-3">
                    <div className="flex justify-between text-[#8EB69B]">
                      <span>Normal (All Loads ON)</span>
                      <strong className="font-mono text-[#DAF1DE]">{analytics.unoptimizedRuntimeHrs} hrs</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>SinagGrid Priority Mode</span>
                      <strong className="font-mono text-[#DAF1DE]">{analytics.protectedRuntimeHrs} hrs</strong>
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#163832] px-3 py-2 font-mono text-[11px] text-center text-[#DAF1DE]">
                    +{analytics.runtimeBonusPct}% Emergency Life Extension
                  </div>
                </div>

                {/* Complete Microgrid Parameters Form (Wired to PostgreSQL!) */}
                <form onSubmit={saveMicrogridSettings} className={`${CARD} p-5 space-y-3.5 text-xs`}>
                  <h3 className="text-sm font-semibold text-[#051F20]">
                    {t('Microgrid Calibration Settings', 'Microgrid Calibration Settings')}
                  </h3>

                  <div>
                    <label className="block text-[11px] font-medium text-[#235347] mb-1">
                      Utility Rate (₱/kWh)
                    </label>
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      required
                      value={settingsForm.utilityRatePhp}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, utilityRatePhp: e.target.value }))}
                      className="w-full rounded-lg border border-[#DCE8E0] px-3 py-2 font-mono text-[#051F20] focus:border-[#0B2B26] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#235347] mb-1">
                        Battery Pack (Wh)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="5"
                        required
                        value={settingsForm.batteryCapacityWh}
                        onChange={(e) => setSettingsForm((s) => ({ ...s, batteryCapacityWh: e.target.value }))}
                        className="w-full rounded-lg border border-[#DCE8E0] px-3 py-2 font-mono text-[#051F20] focus:border-[#0B2B26] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#235347] mb-1">
                        Reserve Floor (%)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="5"
                        max="40"
                        required
                        value={settingsForm.reserveSocPct}
                        onChange={(e) => setSettingsForm((s) => ({ ...s, reserveSocPct: e.target.value }))}
                        className="w-full rounded-lg border border-[#DCE8E0] px-3 py-2 font-mono text-[#051F20] focus:border-[#0B2B26] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy === 'settings'}
                    className="w-full rounded-lg bg-[#0B2B26] hover:bg-[#163832] py-2 font-semibold text-[#DAF1DE] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'settings' ? 'Saving...' : t('Save Calibration', 'Save Calibration')}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: CHARTS & ALERTS (ULTRA-CLEAN) ===================== */}
          {tab === 'telemetry' && (
            <div className="space-y-6">
              {/* Brand-New Clean White Precision Telemetry Chart + CSV Export */}
              <PowerChart history={history} lang={lang} />

              {/* Clean 2-Column Protection Alerts + ESP32 Edge Sync */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 7 cols: Uniform Flat Alerts List (Zero left stripes, zero AI shadows!) */}
                <div className={`lg:col-span-7 ${CARD} overflow-hidden`}>
                  <div className="px-6 py-4 border-b border-[#EAF2EC] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[#051F20]">
                        {t('Protection & Fault Events', 'Protection & Fault Events')}
                      </h2>
                      <p className="text-[11px] text-[#235347]/80 mt-0.5">
                        {openAlerts.length} {t('aktibong alert', 'active alert(s)')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-lg bg-[#F6FAF7] border border-[#DCE8E0] p-0.5 text-[11px] font-medium">
                        {(
                          [
                            ['all', 'All'],
                            ['open', `Active (${openAlerts.length})`],
                            ['resolved', 'Resolved'],
                          ] as const
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setAlertFilter(k)}
                            className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                              alertFilter === k ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>

                      {openAlerts.length > 0 && (
                        <button
                          type="button"
                          disabled={busy === 'resolve-all'}
                          onClick={handleResolveAllAlerts}
                          className="rounded-lg border border-[#DCE8E0] bg-white hover:bg-[#F6FAF7] px-2.5 py-1.5 text-[11px] font-medium text-[#0B2B26] cursor-pointer"
                        >
                          Resolve All
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredAlerts.length === 0 ? (
                    <div className="p-10 text-center space-y-1.5">
                      <ShieldCheck className="h-5 w-5 text-[#235347] mx-auto" />
                      <p className="text-xs font-medium text-[#051F20]">
                        {t('Walang nakalistang alert sa filter na ito.', 'No alerts in this view.')}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EAF2EC] max-h-[340px] overflow-y-auto">
                      {filteredAlerts.map((a) => (
                        <div
                          key={a.id}
                          className={`px-6 py-3.5 text-xs flex items-start justify-between gap-4 ${
                            a.resolved ? 'bg-[#F6FAF7]/60 text-[#235347]/65' : 'bg-white text-[#051F20]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  a.resolved
                                    ? 'bg-[#8EB69B]'
                                    : a.severity === 'CRITICAL'
                                    ? 'bg-[#B91C1C]'
                                    : a.severity === 'WARNING'
                                    ? 'bg-[#235347]'
                                    : 'bg-[#8EB69B]'
                                }`}
                              />
                              <span className="font-mono text-[10px] font-semibold text-[#0B2B26]">
                                {a.alert_type}
                              </span>
                              <span className="font-mono text-[10px] text-[#235347]/70">
                                {formatTimestamp(a.created_at)}
                              </span>
                            </div>
                            <p className="leading-relaxed text-[12px] pl-4">{a.message}</p>
                          </div>

                          {!a.resolved ? (
                            <button
                              type="button"
                              onClick={() => handleResolveAlert(a.id)}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#DCE8E0] bg-white hover:bg-[#DAF1DE]/60 px-2.5 py-1 text-[11px] font-medium text-[#0B2B26] cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#235347]" />
                              Resolve
                            </button>
                          ) : (
                            <span className="shrink-0 font-mono text-[10px] text-[#8EB69B]">DONE</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right 5 cols: Clean White ESP32 Sync & Command Queue */}
                <div className={`lg:col-span-5 ${CARD} overflow-hidden text-xs`}>
                  <div className="px-6 py-4 border-b border-[#EAF2EC] flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-[#051F20]">ESP32 Edge Sync</h2>
                      <p className="text-[11px] text-[#235347]/80 mt-0.5">
                        Bi-directional telemetry &amp; command queue
                      </p>
                    </div>
                    <span className="rounded bg-[#DAF1DE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#051F20]">
                      ONLINE
                    </span>
                  </div>

                  <div className="divide-y divide-[#EAF2EC] font-mono text-[11px]">
                    <div className="px-6 py-2.5 flex justify-between">
                      <span className="text-[#235347]">DEVICE CODE</span>
                      <span className="font-semibold text-[#051F20]">{device.deviceCode}</span>
                    </div>
                    <div className="px-6 py-2.5 flex justify-between">
                      <span className="text-[#235347]">FIRMWARE</span>
                      <span className="text-[#051F20]">{device.firmwareVersion}</span>
                    </div>
                    <div className="px-6 py-2.5 flex justify-between">
                      <span className="text-[#235347]">AUTH METHOD</span>
                      <span className="text-[#051F20]">SHA-256 API Key</span>
                    </div>
                    <div className="px-6 py-2.5 flex justify-between">
                      <span className="text-[#235347]">OFFLINE BUFFER</span>
                      <span className="text-[#051F20]">LittleFS Ring Log</span>
                    </div>
                  </div>

                  <div className="px-6 py-4 bg-[#F6FAF7] border-t border-[#EAF2EC] space-y-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#235347]">
                      Recent Cloud → ESP32 Commands
                    </p>
                    {recentCommands.length === 0 ? (
                      <p className="text-[11px] text-[#235347]/80">
                        {t(
                          'Wala pang queued commands. Mag-toggle ng relay sa Relays & Rules tab para ma-verify.',
                          'No commands queued yet. Toggle a relay in Relays & Rules to verify sync.'
                        )}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {recentCommands.slice(0, 5).map((cmd) => (
                          <div
                            key={cmd.id}
                            className="rounded-lg border border-[#DCE8E0] bg-white px-3 py-2 flex items-center justify-between font-mono text-[10px]"
                          >
                            <span className="text-[#051F20]">{cmd.command_type}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                                cmd.status === 'ACKED'
                                  ? 'bg-[#DAF1DE] text-[#051F20]'
                                  : 'bg-[#0B2B26] text-[#DAF1DE]'
                              }`}
                            >
                              {cmd.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#8EB69B]/60 bg-white py-4 text-xs text-[#235347]">
        <div className="mx-auto max-w-6xl px-5 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-[#051F20]">SinagGrid PH</strong> · Autonomous ESP32 Smart Solar Microgrid
          </span>
          <button
            type="button"
            onClick={() => setShowHardwareModal(true)}
            className="font-mono text-[11px] text-[#0B2B26] hover:underline cursor-pointer"
          >
            View ESP32 Pinout &amp; API Spec
          </button>
        </div>
      </footer>

      {/* Defense-Ready ESP32 Hardware Pinout & Integration Modal */}
      {showHardwareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#051F20]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE8E0] bg-white overflow-hidden">
            <div className="px-6 py-4 bg-[#0B2B26] text-[#DAF1DE] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">ESP32 Hardware &amp; API Reference</h2>
                <p className="text-[11px] font-mono text-[#8EB69B] mt-0.5">
                  {device.deviceCode} · {device.firmwareVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHardwareModal(false)}
                className="rounded-lg p-1 text-[#8EB69B] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-xl border border-[#DCE8E0] divide-y divide-[#EAF2EC]">
                {PINOUT_ROWS.map(([part, pins]) => (
                  <div key={part} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="font-semibold text-[#051F20]">{part}</span>
                    <span className="font-mono text-[11px] text-[#235347]">{pins}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#F6FAF7] border border-[#DCE8E0] p-3.5 font-mono text-[11px] text-[#0B2B26] space-y-1">
                <div>POST /api/v1/iot/telemetry (X-Device-Key SHA-256)</div>
                <div>POST /api/v1/iot/sync-batch (LittleFS Offline Sync)</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
