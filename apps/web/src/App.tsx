import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  CloudRain,
  Flame,
  LayoutDashboard,
  Power,
  RefreshCw,
  Sliders,
  Sun,
  Wifi,
  Zap,
} from 'lucide-react';
import { PowerChart } from './components/PowerChart';
import { SolarHouseVisual } from './components/SolarHouseVisual';
import { TftHudSimulator } from './components/TftHudSimulator';
import { apiRequest, type DashboardSnapshot, type LoadZone, type SimulationScenario } from './lib/api';

type ActiveTab = 'overview' | 'controls' | 'telemetry';

export function App() {
  const [lang, setLang] = useState<'fil' | 'en'>('fil');
  const [tab, setTab] = useState<ActiveTab>('overview');
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSim, setActiveSim] = useState<SimulationScenario | null>('SUNNY_NOON');
  const [rateInput, setRateInput] = useState('12.50');
  const [toast, setToast] = useState<string | null>(null);

  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  const load = async () => {
    const snap = await apiRequest<DashboardSnapshot>('/dashboard?device=SG-HOUSE-01');
    setData(snap);
    setRateInput(String(snap.device.utilityRatePhp));
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 6000);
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
      await load();
      setToast(`${label} · ${t('Na-update ang House & 2.4" TFT HUD', 'House & 2.4" TFT HUD updated')}`);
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
      await load();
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
      await load();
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
    await load();
  };

  const saveUtilityRate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/devices/SG-HOUSE-01/settings', {
      method: 'PATCH',
      body: JSON.stringify({ utilityRatePhp: Number(rateInput) }),
    });
    await load();
    setToast(t('Na-save ang bagong ₱/kWh rate.', 'Saved updated ₱/kWh utility rate.'));
  };

  const handleResolveAlert = async (id: string) => {
    await apiRequest(`/alerts/${id}/resolve`, { method: 'POST' });
    await load();
  };

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4FAF5] text-xs font-mono text-[#235347]">
        INITIALIZING SINAGGRID PH...
      </div>
    );
  }

  const { device, latest, analytics, zones, history, alerts } = data;
  const openAlerts = alerts.filter((a) => !a.resolved);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAF5] text-[#051F20]">
      {/* Deep Obsidian Forest Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#051F20] text-[#DAF1DE] border-b border-[#163832]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#163832] border border-[#235347] text-[#DAF1DE]">
              <Sun className="h-4.5 w-4.5" />
            </div>
            <div className="leading-none">
              <span className="text-[15px] font-bold tracking-[-0.02em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="ml-1.5 rounded bg-[#235347] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#DAF1DE]">
                PH
              </span>
            </div>
          </div>

          {/* Clean Segmented Navigation (Eliminates Page Clutter!) */}
          <nav className="hidden md:flex items-center gap-1 rounded-xl bg-[#0B2B26] border border-[#163832] p-1">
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  tab === key
                    ? 'bg-[#DAF1DE] text-[#051F20]'
                    : 'text-[#8EB69B] hover:text-[#DAF1DE] hover:bg-[#163832]/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {key === 'telemetry' && openAlerts.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-[#235347] px-1.5 text-[10px] text-[#DAF1DE]">
                    {openAlerts.length}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Right Status + FIL | EN */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#0B2B26] border border-[#235347] px-3 py-1 font-mono text-[10px] text-[#DAF1DE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8EB69B] animate-pulse" />
              {device.deviceCode}
            </span>

            <div className="inline-flex rounded-lg bg-[#0B2B26] border border-[#163832] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setLang('fil')}
                className={`rounded-md px-2 py-1 cursor-pointer transition-all ${
                  lang === 'fil' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                FIL
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-2 py-1 cursor-pointer transition-all ${
                  lang === 'en' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Segmented Tabs */}
        <div className="md:hidden border-t border-[#163832] px-4 py-2 flex gap-1.5 bg-[#0B2B26]">
          {(
            [
              ['overview', t('Overview', 'Overview')],
              ['controls', t('Relays', 'Relays')],
              ['telemetry', `${t('Charts', 'Charts')} (${openAlerts.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                tab === key ? 'bg-[#DAF1DE] text-[#051F20]' : 'text-[#8EB69B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 sg-canvas-glow">
        <div className="mx-auto max-w-6xl px-5 py-8 space-y-7">
          {/* Sleek Monochrome Scenario Bar (Zero Rainbow Clutter) */}
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#8EB69B]/40 bg-white px-4 py-3">
            <div className="flex items-center gap-2 shrink-0">
              <span className="h-2 w-2 rounded-full bg-[#235347]" />
              <span className="text-xs font-semibold text-[#051F20]">
                {t('Simulate:', 'Simulate:')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['SUNNY_NOON', t('Sunny 88%', 'Sunny 88%'), Sun],
                  ['CLOUDY_AFTERNOON', t('Cloudy · Shed T3', 'Cloudy · Shed T3'), CloudRain],
                  ['TYPHOON_BROWNOUT', t('Brownout · Shed T2/T3', 'Brownout · Shed T2/T3'), AlertTriangle],
                  ['THERMAL_OVERHEAT', t('Overheat 48°C', 'Overheat 48°C'), Flame],
                  ['OFFLINE_BURST_SYNC', t('LittleFS Sync', 'LittleFS Sync'), Wifi],
                ] as const
              ).map(([sc, lbl, Icon]) => {
                const isSelected = activeSim === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => triggerSim(sc, lbl)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[#0B2B26] text-[#DAF1DE]'
                        : 'bg-[#F4FAF5] text-[#163832] border border-[#8EB69B]/40 hover:bg-[#DAF1DE]'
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
            <div className="flex items-center justify-between rounded-xl bg-[#0B2B26] text-[#DAF1DE] px-4 py-2.5 text-xs font-medium">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-[#8EB69B] hover:text-white text-[11px] font-mono cursor-pointer"
              >
                DISMISS
              </button>
            </div>
          )}

          {/* ===================== TAB 1: OVERVIEW (ULTRA-CLEAN) ===================== */}
          {tab === 'overview' && (
            <div className="space-y-7">
              {/* 4 Clean Minimalist KPI Cards */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-[#8EB69B]/40 bg-white p-5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('Solar Input', 'Solar Input')}</span>
                    <Sun className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {latest.solarPowerW.toFixed(2)}<span className="text-base font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[11px] font-mono text-[#235347]/80 mt-1">
                    {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                  </p>
                </div>

                <div className="rounded-2xl border border-[#8EB69B]/40 bg-white p-5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('Battery SoC', 'Battery SoC')}</span>
                    <BatteryCharging className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {Math.round(latest.batterySocPct)}<span className="text-base font-medium text-[#235347] ml-0.5">%</span>
                  </p>
                  <p className="text-[11px] text-[#235347]/80 mt-1">
                    {analytics.estimatedRuntimeHours !== null
                      ? t(`${analytics.estimatedRuntimeHours} oras natitira`, `${analytics.estimatedRuntimeHours} hrs left`)
                      : analytics.estimatedTimeToFullHours !== null
                      ? t(`Puno sa ${analytics.estimatedTimeToFullHours} hrs`, `Full in ${analytics.estimatedTimeToFullHours} hrs`)
                      : t('Fully Balanced', 'Fully Balanced')}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#8EB69B]/40 bg-white p-5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('House Load', 'House Load')}</span>
                    <Zap className="h-4 w-4 text-[#235347]" />
                  </div>
                  <p className="text-3xl font-bold font-mono tracking-tight text-[#051F20] mt-2">
                    {latest.loadPowerW.toFixed(2)}<span className="text-base font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[11px] font-mono text-[#235347]/80 mt-1">
                    Net {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W · {latest.tempCelsius.toFixed(1)}°C
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-5 text-[#DAF1DE]">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#8EB69B]">
                    <span>{t('Est. Peso Savings', 'Est. Peso Savings')}</span>
                    <span className="font-mono text-[10px]">₱{device.utilityRatePhp}/kWh</span>
                  </div>
                  <p className="text-3xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-2">
                    ₱{analytics.estimatedSavingsPhp.toFixed(2)}
                  </p>
                  <p className="text-[11px] font-mono text-[#8EB69B] mt-1">
                    {device.totalSolarKwh.toFixed(3)} kWh harvested
                  </p>
                </div>
              </section>

              {/* Main Visual Stage: Smart Solar House + 2.4" TFT Hardware Simulator */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8">
                  <SolarHouseVisual data={data} lang={lang} />
                </div>

                <div className="lg:col-span-4 rounded-2xl border border-[#8EB69B]/40 bg-white p-6 flex flex-col items-center space-y-4">
                  <div className="text-center">
                    <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#235347]">
                      Hardware HUD Preview
                    </p>
                    <h2 className="text-sm font-bold text-[#051F20] mt-0.5">
                      2.4&quot; TFT SPI · 240×320
                    </h2>
                  </div>
                  <TftHudSimulator data={data} />
                </div>
              </section>
            </div>
          )}

          {/* ===================== TAB 2: RELAYS & PRIORITY RULES ===================== */}
          {tab === 'controls' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 rounded-2xl border border-[#8EB69B]/40 bg-white p-6 space-y-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#235347]">
                    Autonomous Edge Rules
                  </p>
                  <h2 className="text-base font-bold text-[#051F20] mt-0.5">
                    {t('3-Tier Priority Relay Control & Hysteresis', '3-Tier Priority Relay Control & Hysteresis')}
                  </h2>
                </div>

                <div className="space-y-3">
                  {zones.map((z) => (
                    <div
                      key={z.id}
                      className="rounded-xl border border-[#8EB69B]/40 bg-[#F4FAF5] p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#051F20]">{z.zoneName}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                z.currentState
                                  ? 'bg-[#0B2B26] text-[#DAF1DE]'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {z.currentState ? 'ON' : z.shedByAutomation ? 'AUTO SHED' : 'OFF'}
                            </span>
                            {z.manualOverride && (
                              <span className="rounded-full bg-[#DAF1DE] border border-[#8EB69B] px-2 py-0.5 text-[10px] font-semibold text-[#051F20]">
                                MANUAL
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#235347] mt-0.5">{z.applianceHint}</p>
                        </div>

                        {z.priorityTier > 1 ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => toggleZoneManual(z)}
                              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-semibold transition-all cursor-pointer ${
                                z.currentState
                                  ? 'bg-[#163832] text-[#DAF1DE] hover:bg-[#051F20]'
                                  : 'bg-[#235347] text-[#DAF1DE] hover:bg-[#0B2B26]'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {z.currentState ? t('Force OFF', 'Force OFF') : t('Force ON', 'Force ON')}
                            </button>
                            {z.manualOverride && (
                              <button
                                type="button"
                                onClick={() => restoreZoneAuto(z)}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#8EB69B] bg-white px-2.5 py-1.5 font-semibold text-[#051F20] hover:bg-[#DAF1DE] cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Auto
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-[10px] font-bold text-[#235347]">
                            PROTECTED BUS
                          </span>
                        )}
                      </div>

                      {z.priorityTier > 1 && (
                        <div className="pt-2.5 border-t border-[#8EB69B]/30 flex flex-wrap items-center justify-between gap-3">
                          <span className="text-[11px] text-[#163832]">
                            Auto-Shed <strong className="font-mono">&lt; {z.shedBelowSocPct}%</strong> · Restore{' '}
                            <strong className="font-mono">≥ {z.restoreAboveSocPct}%</strong>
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
                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-6 text-[#DAF1DE] space-y-3 text-xs">
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8EB69B]">
                    Capstone Defense Metric
                  </p>
                  <h3 className="text-sm font-bold">
                    {t('Brownout Runtime Advantage', 'Brownout Runtime Advantage')}
                  </h3>
                  <div className="space-y-2 pt-2 border-t border-[#163832]">
                    <div className="flex justify-between text-[#8EB69B]">
                      <span>{t('Normal (All ON)', 'Normal (All ON)')}</span>
                      <strong className="font-mono text-[#DAF1DE]">{analytics.unoptimizedRuntimeHrs} hrs</strong>
                    </div>
                    <div className="flex justify-between text-[#DAF1DE]">
                      <span>{t('SinagGrid Priority', 'SinagGrid Priority')}</span>
                      <strong className="font-mono text-[#DAF1DE]">{analytics.protectedRuntimeHrs} hrs</strong>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#163832] px-3 py-2 font-mono text-[11px] text-[#DAF1DE] text-center">
                    +{analytics.runtimeBonusPct}% Emergency Power Extension
                  </div>
                </div>

                {/* Utility Rate Config */}
                <form
                  onSubmit={saveUtilityRate}
                  className="rounded-2xl border border-[#8EB69B]/40 bg-white p-6 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-[#051F20]">
                    {t('Philippine Electric Rate (₱/kWh)', 'Philippine Electric Rate (₱/kWh)')}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="flex-1 rounded-xl border border-[#8EB69B]/60 px-3 py-2 font-mono text-[#051F20] focus:border-[#0B2B26] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#0B2B26] px-4 py-2 font-semibold text-[#DAF1DE] hover:bg-[#163832] cursor-pointer"
                    >
                      {t('Save', 'Save')}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#235347]/80">
                    {t(
                      'Base sa singil ng Meralco o Electric Coop sa lugar ninyo.',
                      'Matches your local Meralco or Electric Coop billing rate.'
                    )}
                  </p>
                </form>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: TELEMETRY CHARTS & ALERTS ===================== */}
          {tab === 'telemetry' && (
            <div className="space-y-6">
              <PowerChart history={history} lang={lang} />

              <div className="rounded-2xl border border-[#8EB69B]/40 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#235347]">
                      Edge Protection Log
                    </p>
                    <h2 className="text-base font-bold text-[#051F20] mt-0.5">
                      {t('Fault, Thermal & Offline Sync Alerts', 'Fault, Thermal & Offline Sync Alerts')} ({openAlerts.length})
                    </h2>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {alerts.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                        a.resolved
                          ? 'border-[#DAF1DE] bg-[#F4FAF5] text-[#8EB69B]'
                          : a.severity === 'CRITICAL'
                          ? 'border-red-200 bg-red-50/70 text-red-950'
                          : 'border-[#8EB69B]/60 bg-[#DAF1DE]/40 text-[#051F20]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <span className="font-mono text-[10px] font-bold">{a.alert_type}</span>
                        <p className="leading-relaxed">{a.message}</p>
                      </div>
                      {!a.resolved && (
                        <button
                          type="button"
                          onClick={() => handleResolveAlert(a.id)}
                          className="shrink-0 rounded-lg border border-current/25 px-2.5 py-1 text-[10px] font-semibold hover:bg-white/70 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#8EB69B]/35 bg-white py-5 text-xs text-[#235347]">
        <div className="mx-auto max-w-6xl px-5 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-[#051F20]">SinagGrid PH</strong> · Autonomous ESP32 Smart Solar Microgrid
          </span>
          <span className="font-mono text-[11px] text-[#235347]/80">
            2.4&quot; TFT SPI (ILI9341) · Arduino IDE + PlatformIO Ready
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
