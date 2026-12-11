import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  CloudRain,
  Cpu,
  Flame,
  Power,
  RefreshCw,
  ShieldCheck,
  Sun,
  Thermometer,
  Wifi,
  Zap,
} from 'lucide-react';
import { PowerChart } from './components/PowerChart';
import { SolarHouseVisual } from './components/SolarHouseVisual';
import { TftHudSimulator } from './components/TftHudSimulator';
import { apiRequest, type DashboardSnapshot, type LoadZone, type SimulationScenario } from './lib/api';

export function App() {
  const [lang, setLang] = useState<'fil' | 'en'>('fil');
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rateInput, setRateInput] = useState('12.50');
  const [statusNote, setStatusNote] = useState<string | null>(null);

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
    setStatusNote(null);
    try {
      await apiRequest('/devices/SG-HOUSE-01/simulate', {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      await load();
      setStatusNote(
        t(`Simulated: ${label} — tingnan ang 2.4" TFT HUD at House Relays!`, `Simulated: ${label} — watch the 2.4" TFT HUD & House Relays update!`)
      );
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
        body: JSON.stringify({
          currentState: !z.currentState,
          manualOverride: true,
        }),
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
    setStatusNote(t('Na-update ang Peso/kWh rate ng bahay!', 'Updated utility ₱/kWh rate!'));
  };

  const handleResolveAlert = async (id: string) => {
    await apiRequest(`/alerts/${id}/resolve`, { method: 'POST' });
    await load();
  };

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        Loading SinagGrid PH Microgrid Telemetry...
      </div>
    );
  }

  const { device, latest, analytics, zones, history, alerts } = data;
  const openAlerts = alerts.filter((a) => !a.resolved);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#0F3D2E] via-[#15803D] to-[#D97706]" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FBF9F5]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F3D2E] to-[#166534] text-white shadow-xs">
              <Sun className="h-4.5 w-4.5 text-amber-300" />
            </div>
            <div className="leading-none">
              <span className="text-[15px] font-bold tracking-[-0.02em] text-[#0F3D2E]">
                SinagGrid
              </span>
              <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                PH
              </span>
              <p className="text-[10px] text-stone-500 mt-0.5 hidden sm:block">
                {device.deviceCode} · ESP32 + 2.4&quot; TFT Smart Solar Microgrid
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-[#0F3D2E]">
              <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
              ESP32 Live
            </span>

            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLang('fil')}
                className={`rounded-lg px-2.5 py-1 ${lang === 'fil' ? 'bg-[#D97706] text-white' : 'text-stone-500'}`}
              >
                FIL
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-lg px-2.5 py-1 ${lang === 'en' ? 'bg-[#0F3D2E] text-white' : 'text-stone-500'}`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 hero-glow">
        <div className="mx-auto max-w-6xl px-5 py-8 space-y-7">
          {/* Interactive Real-Life Philippine Weather & Brownout Simulator Bar */}
          <section className="rounded-2xl border border-emerald-900/15 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#0F3D2E]" />
                <h1 className="text-sm font-bold text-stone-900">
                  {t(
                    'Interactive Hardware Simulator (Subukan Kahit Wala Pang Wiring!)',
                    'Interactive Hardware Simulator (Preview Before Wiring!)'
                  )}
                </h1>
              </div>
              <span className="text-[11px] text-stone-500">
                {t('I-click ang kahit anong scenario para makita ang auto load-shedding:', 'Click any scenario to test live load-shedding & 2.4" TFT HUD:')}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['SUNNY_NOON', t('Sunny Noon (88%)', 'Sunny Noon (88%)'), Sun, 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'],
                  ['CLOUDY_AFTERNOON', t('Maulap · Auto-Shed T3', 'Cloudy · Shed T3'), CloudRain, 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'],
                  ['TYPHOON_BROWNOUT', t('Bagyo Brownout · Shed T2 & T3', 'Typhoon Brownout · Shed T2 & T3'), AlertTriangle, 'bg-red-50 border-red-200 text-red-900 hover:bg-red-100'],
                  ['THERMAL_OVERHEAT', t('Overheat 48.6°C', 'Overheat 48.6°C'), Flame, 'bg-orange-50 border-orange-200 text-orange-900 hover:bg-orange-100'],
                  ['OFFLINE_BURST_SYNC', t('Offline Wi-Fi Sync (LittleFS)', 'Offline Wi-Fi Sync (LittleFS)'), Wifi, 'bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100'],
                ] as const
              ).map(([sc, lbl, Icon, cls]) => (
                <button
                  key={sc}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => triggerSim(sc, lbl)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${cls}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {lbl}
                </button>
              ))}
            </div>

            {statusNote && (
              <p className="text-xs font-medium text-[#0F3D2E] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {statusNote}
              </p>
            )}
          </section>

          {/* Top 4 KPI Metric Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>{t('Solar Input', 'Solar Input')}</span>
                <Sun className="h-4 w-4 text-[#D97706]" />
              </div>
              <p className="text-2xl font-bold font-mono text-[#B45309] mt-1.5">
                {latest.solarPowerW.toFixed(2)}W
              </p>
              <p className="text-[11px] text-stone-400 mt-0.5 font-mono">
                {latest.solarVoltageV.toFixed(2)}V · {latest.solarCurrentA.toFixed(2)}A · LDR {Math.round(latest.ldrLightPct)}%
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>{t('Battery & Runtime', 'Battery & Runtime')}</span>
                <BatteryCharging className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="text-2xl font-bold font-mono text-[#0F3D2E] mt-1.5">
                {Math.round(latest.batterySocPct)}%
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {analytics.estimatedRuntimeHours !== null
                  ? t(`Tinatayang ${analytics.estimatedRuntimeHours} oras pa`, `Est. ${analytics.estimatedRuntimeHours} hrs left`)
                  : analytics.estimatedTimeToFullHours !== null
                  ? t(`Puno sa ${analytics.estimatedTimeToFullHours} oras`, `Full in ${analytics.estimatedTimeToFullHours} hrs`)
                  : t('Balanced / Full', 'Balanced / Full')}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>{t('House Load', 'House Load')}</span>
                <Zap className="h-4 w-4 text-stone-700" />
              </div>
              <p className="text-2xl font-bold font-mono text-stone-900 mt-1.5">
                {latest.loadPowerW.toFixed(2)}W
              </p>
              <p className="text-[11px] text-stone-400 mt-0.5 font-mono">
                Net: {analytics.netPowerW >= 0 ? '+' : ''}
                {analytics.netPowerW.toFixed(2)}W · {latest.tempCelsius.toFixed(1)}°C
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-900/15 bg-gradient-to-br from-[#0F3D2E] to-[#166534] text-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-emerald-200">
                <span>{t('Natipid sa Kuryente', 'Est. Peso Savings')}</span>
                <ShieldCheck className="h-4 w-4 text-amber-300" />
              </div>
              <p className="text-2xl font-bold font-mono text-amber-300 mt-1.5">
                ₱{analytics.estimatedSavingsPhp.toFixed(2)}
              </p>
              <p className="text-[11px] text-emerald-100/80 mt-0.5 font-mono">
                {device.totalSolarKwh.toFixed(3)} kWh @ ₱{device.utilityRatePhp.toFixed(2)}/kWh
              </p>
            </div>
          </section>

          {/* CENTERPIECE: SMART SOLAR HOUSE VISUAL + LIVE 2.4" TFT 240x320 HARDWARE SIMULATOR */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-6">
              <SolarHouseVisual data={data} lang={lang} />
              <PowerChart history={history} lang={lang} />
            </div>

            <div className="lg:col-span-4 space-y-5">
              <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs space-y-3">
                <div className="text-center">
                  <h2 className="text-sm font-bold text-stone-900">
                    {t('Live 2.4" TFT Screen Preview', 'Live 2.4" TFT Screen Preview')}
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    {t(
                      'Eksaktong 240×320 HUD na lalabas sa physical SPI TFT mo! Pindutin ang NEXT SCREEN.',
                      'Exact 240×320 color HUD rendered on your physical ILI9341 TFT! Press NEXT SCREEN.'
                    )}
                  </p>
                </div>
                <TftHudSimulator data={data} />
              </div>

              {/* Runtime Comparison Card for Capstone Defense */}
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4 space-y-2 text-xs">
                <p className="font-bold text-[#0F3D2E] flex items-center gap-1.5">
                  <Thermometer className="h-4 w-4 text-[#D97706]" />
                  {t('Brownout Runtime Advantage', 'Brownout Runtime Advantage')}
                </p>
                <div className="flex justify-between text-stone-600">
                  <span>{t('Walang Load-Shedding (All ON):', 'Without Load-Shedding:')}</span>
                  <strong className="font-mono">{analytics.unoptimizedRuntimeHrs} hrs</strong>
                </div>
                <div className="flex justify-between text-[#0F3D2E]">
                  <span>{t('Gamit ang SinagGrid Priority:', 'With SinagGrid Priority:')}</span>
                  <strong className="font-mono">{analytics.protectedRuntimeHrs} hrs</strong>
                </div>
              </div>
            </div>
          </section>

          {/* PRIORITY LOAD ZONES & HYSTERESIS CONTROLS + ALERTS */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">
                  {t('3-Tier Priority Relay & Hysteresis Rules', '3-Tier Priority Relay & Hysteresis Rules')}
                </h2>
                <span className="text-[11px] font-mono text-stone-400">2-Relay + Protected Bus</span>
              </div>

              <div className="space-y-3">
                {zones.map((z) => (
                  <div
                    key={z.id}
                    className="rounded-xl border border-stone-200/80 bg-[#FAF9F6] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-900">{z.zoneName}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              z.currentState
                                ? 'bg-emerald-100 text-[#0F3D2E]'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {z.currentState ? 'ON' : z.shedByAutomation ? 'AUTO SHED' : 'OFF'}
                          </span>
                          {z.manualOverride && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              MANUAL
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">{z.applianceHint}</p>
                      </div>

                      {z.priorityTier > 1 ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => toggleZoneManual(z)}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold text-white transition-all cursor-pointer ${
                              z.currentState ? 'bg-stone-800 hover:bg-stone-700' : 'bg-[#0F3D2E] hover:bg-[#14532D]'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {z.currentState ? t('Patayin', 'Force OFF') : t('Buhayin', 'Force ON')}
                          </button>
                          {z.manualOverride && (
                            <button
                              type="button"
                              onClick={() => restoreZoneAuto(z)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Auto
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#0F3D2E]">
                          {t('Laging Protektado', 'Always Protected')}
                        </span>
                      )}
                    </div>

                    {z.priorityTier > 1 && (
                      <div className="pt-2 border-t border-stone-200/70 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-stone-600">
                          {t('Auto-Shed kapag Batt <', 'Auto-Shed below')}{' '}
                          <strong className="font-mono text-stone-900">{z.shedBelowSocPct}%</strong> ·{' '}
                          {t('Restore ≥', 'Restore ≥')}{' '}
                          <strong className="font-mono text-[#0F3D2E]">{z.restoreAboveSocPct}%</strong>
                        </span>
                        <input
                          type="range"
                          min={20}
                          max={80}
                          step={5}
                          value={z.shedBelowSocPct}
                          onChange={(e) => updateZoneShed(z, Number(e.target.value))}
                          className="w-36 accent-[#0F3D2E]"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              {/* Alerts & Events Log */}
              <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-stone-900">
                    {t('Fault & Protection Alerts', 'Fault & Protection Alerts')} ({openAlerts.length})
                  </h2>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {alerts.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-3 text-xs flex items-start justify-between gap-2 ${
                        a.resolved
                          ? 'border-stone-100 bg-stone-50 text-stone-400'
                          : a.severity === 'CRITICAL'
                          ? 'border-red-200 bg-red-50/70 text-red-950'
                          : a.severity === 'WARNING'
                          ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                          : 'border-emerald-200 bg-emerald-50/60 text-[#0F3D2E]'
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
                          className="shrink-0 rounded-md border border-current/20 px-2 py-1 text-[10px] font-semibold hover:bg-white/60 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Philippine Electric Rate Config */}
              <form
                onSubmit={saveUtilityRate}
                className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3 text-xs"
              >
                <h2 className="text-sm font-bold text-stone-900">
                  {t('Local Utility Rate (Para sa Peso Savings)', 'Philippine Utility Rate (₱/kWh)')}
                </h2>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    className="flex-1 rounded-lg border border-stone-200 px-3 py-2 font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0F3D2E] px-4 py-2 font-semibold text-white hover:bg-[#14532D] cursor-pointer"
                  >
                    {t('I-Save', 'Save')}
                  </button>
                </div>
                <p className="text-[11px] text-stone-400">
                  {t(
                    'I-adjust base sa totoong singil ng Meralco o local Electric Coop sa lugar ninyo.',
                    'Adjust based on your actual Meralco or local Electric Cooperative rate.'
                  )}
                </p>
              </form>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-stone-200/80 bg-white/70 py-5 text-xs text-stone-500">
        <div className="mx-auto max-w-6xl px-5 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-[#0F3D2E]">SinagGrid PH</strong> · Autonomous ESP32 Smart Solar Microgrid &amp; 2.4&quot; TFT HUD
          </span>
          <span className="font-mono text-[11px]">
            Firmware Ready: Arduino IDE (.ino) + VS Code PlatformIO
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
