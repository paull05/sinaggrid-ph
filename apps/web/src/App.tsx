import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Building2,
  CheckCircle2,
  ChevronDown,
  CloudLightning,
  CloudRain,
  Cpu,
  Flame,
  FlaskConical,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { EnterpriseConsole } from './components/EnterpriseConsole';
import { LoginGate } from './components/LoginGate';
import { PowerChart } from './components/PowerChart';
import { SolarHouseVisual } from './components/SolarHouseVisual';
import { TftHudSimulator } from './components/TftHudSimulator';
import { WeatherGuardPanel } from './components/WeatherGuardPanel';
import {
  ApiError,
  apiRequest,
  type AuthUser,
  type DashboardSnapshot,
  type FleetResponse,
  type LoadZone,
  type SimulationScenario,
  type WeatherIntelligenceReport,
} from './lib/api';

type ActiveTab = 'overview' | 'controls' | 'weather' | 'telemetry' | 'enterprise';
type RightPanelMode = 'alerts' | 'esp32';

const PINOUT_ROWS = [
  ['2.4" TFT SPI (ILI9341)', 'SCK 18 · MOSI 23 · MISO 19 · CS 5 · DC 16 · RST 17'],
  ['Relay 1 (Tier 2 Essential)', 'GPIO 26 (Living Room / Mini Fan)'],
  ['Relay 2 (Tier 3 Comfort)', 'GPIO 27 (Porch / Outdoor Light)'],
  ['Solar & Battery Voltage', 'GPIO 34 & GPIO 35 (ADC1 · Wi-Fi Safe)'],
  ['LDR & DHT11/22 Temp', 'GPIO 32 (ADC1) & GPIO 33'],
  ['Buzzer & Screen Button', 'GPIO 25 & GPIO 14 (or Built-in BOOT GPIO 0)'],
  ['Reserved I2C (INA219)', 'GPIO 21 (SDA) & GPIO 22 (SCL)'],
];

export function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [selectedDeviceCode, setSelectedDeviceCode] = useState('SG-HOUSE-01');
  const [fleet, setFleet] = useState<FleetResponse | null>(null);

  const [lang, setLang] = useState<'fil' | 'en'>('fil');
  const [tab, setTab] = useState<ActiveTab>('overview');
  const [rightPanel, setRightPanel] = useState<RightPanelMode>('alerts');
  const [showHardwareModal, setShowHardwareModal] = useState(false);
  const [simMenuOpen, setSimMenuOpen] = useState(false);

  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [weather, setWeather] = useState<WeatherIntelligenceReport | null>(null);
  const [cityId, setCityId] = useState('tacloban');
  const [simulateTyphoon, setSimulateTyphoon] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSim, setActiveSim] = useState<SimulationScenario | null>('SUNNY_NOON');
  const [activePreset, setActivePreset] = useState<'normal' | 'typhoon' | 'comfort'>('normal');
  const [toast, setToast] = useState<string | null>(null);

  const [settingsForm, setSettingsForm] = useState({
    utilityRatePhp: '12.50',
    batteryCapacityWh: '37',
    reserveSocPct: '15',
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const canOperate = user?.role === 'ADMIN' || user?.role === 'OPERATOR';
  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      setUser(null);
      setData(null);
      return;
    }
    setToast(err instanceof Error ? err.message : 'Action failed.');
  };

  useEffect(() => {
    apiRequest<{ user: AuthUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadFleet = async () => {
    try {
      const f = await apiRequest<FleetResponse>('/fleet');
      setFleet(f);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUser(null);
    }
  };

  const load = async (syncForm = false, deviceCode = selectedDeviceCode) => {
    try {
      const snap = await apiRequest<DashboardSnapshot>(
        `/dashboard?device=${encodeURIComponent(deviceCode)}`
      );
      setData(snap);
      if (syncForm || !settingsLoaded) {
        setSettingsForm({
          utilityRatePhp: String(snap.device.utilityRatePhp),
          batteryCapacityWh: String(snap.device.batteryCapacityWh),
          reserveSocPct: String(snap.device.reserveSocPct),
        });
        setSettingsLoaded(true);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setData(null);
      }
    }
  };

  const loadWeather = async (city = cityId, sim = simulateTyphoon) => {
    try {
      const w = await apiRequest<WeatherIntelligenceReport>(
        `/weather?city=${encodeURIComponent(city)}&simulateTyphoon=${sim ? 'true' : 'false'}`
      );
      setWeather(w);
    } catch {
      // ignore transient weather errors
    }
  };

  useEffect(() => {
    if (!user) return;
    load(true, selectedDeviceCode);
    loadFleet();
    loadWeather(cityId, simulateTyphoon);
    const timer = setInterval(() => {
      load(false, selectedDeviceCode);
    }, 5000);
    return () => clearInterval(timer);
  }, [user, selectedDeviceCode]);

  const handleSelectSite = (deviceCode: string) => {
    setSelectedDeviceCode(deviceCode);
    setSettingsLoaded(false);
    const site = fleet?.sites.find((s) => s.deviceCode === deviceCode);
    if (site?.cityId) {
      setCityId(site.cityId);
      loadWeather(site.cityId, simulateTyphoon);
    }
    setToast(`Switched active node to ${deviceCode}`);
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setData(null);
    setFleet(null);
    setTab('overview');
  };

  const handleCityChange = (nextCity: string) => {
    setCityId(nextCity);
    loadWeather(nextCity, simulateTyphoon);
  };

  const handleToggleTyphoonSim = (nextSim: boolean) => {
    setSimulateTyphoon(nextSim);
    loadWeather(cityId, nextSim);
  };

  const handleApplyWeatherPolicy = async () => {
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setBusy('weather-policy');
    try {
      const res = await apiRequest<{ applied: boolean; weather: WeatherIntelligenceReport }>(
        `/devices/${encodeURIComponent(selectedDeviceCode)}/apply-weather-policy`,
        {
          method: 'POST',
          body: JSON.stringify({ city: cityId, simulateTyphoon }),
        }
      );
      setWeather(res.weather);
      await load(true, selectedDeviceCode);
      setToast(
        res.weather.assessment.riskLevel === 'STORM_ALERT'
          ? t('Storm Reserve Mode ACTIVE — na-sync na sa ESP32!', 'Storm Reserve Mode ACTIVE — synced to ESP32!')
          : t('Na-apply ang live weather rules sa ESP32!', 'Applied live weather policy to ESP32!')
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  const triggerSim = async (scenario: SimulationScenario, label: string) => {
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setBusy(scenario);
    setActiveSim(scenario);
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
      setToast(`${label} — ${t('na-update na ang live display!', 'live display updated!')}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const toggleZoneManual = async (z: LoadZone) => {
    if (z.priorityTier === 1) return;
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setBusy(`zone-${z.channelNum}`);
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/zones/${z.channelNum}`, {
        method: 'PATCH',
        body: JSON.stringify({ currentState: !z.currentState, manualOverride: true }),
      });
      await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
      setToast(`${z.zoneName}: ${!z.currentState ? 'ON (Manual)' : 'OFF (Manual)'}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const restoreZoneAuto = async (z: LoadZone) => {
    if (!canOperate) return;
    setBusy(`auto-${z.channelNum}`);
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/zones/${z.channelNum}`, {
        method: 'PATCH',
        body: JSON.stringify({ manualOverride: false }),
      });
      await load(false, selectedDeviceCode);
      setToast(`${z.zoneName}: ${t('balik sa Smart Auto Mode', 'back to Smart Auto Mode')}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const updateZoneShed = async (z: LoadZone, shedBelowSocPct: number) => {
    if (!canOperate) return;
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/zones/${z.channelNum}`, {
        method: 'PATCH',
        body: JSON.stringify({
          shedBelowSocPct,
          restoreAboveSocPct: Math.min(95, shedBelowSocPct + 10),
        }),
      });
      await load(false, selectedDeviceCode);
    } catch (err) {
      handleApiError(err);
    }
  };

  const applySmartPreset = async (preset: 'normal' | 'typhoon' | 'comfort') => {
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setBusy(`preset-${preset}`);
    setActivePreset(preset);
    const map = {
      normal: { t2: 40, t3: 65, msg: t('Normal Day Mode (Balanced)', 'Normal Day Mode (Balanced)') },
      typhoon: { t2: 55, t3: 80, msg: t('Bagyo / Tipid Mode (Max Emergency Life)', 'Typhoon Saver Mode (Max Emergency Life)') },
      comfort: { t2: 25, t3: 45, msg: t('Max Comfort Mode (Mas Matagal Nakabukas)', 'Max Comfort Mode (Longer Appliance Use)') },
    }[preset];
    try {
      await Promise.all([
        apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/zones/1`, {
          method: 'PATCH',
          body: JSON.stringify({ manualOverride: false, shedBelowSocPct: map.t2, restoreAboveSocPct: map.t2 + 10 }),
        }),
        apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/zones/2`, {
          method: 'PATCH',
          body: JSON.stringify({ manualOverride: false, shedBelowSocPct: map.t3, restoreAboveSocPct: Math.min(95, map.t3 + 10) }),
        }),
      ]);
      await load(false, selectedDeviceCode);
      setToast(`Preset active: ${map.msg}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const saveMicrogridSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setBusy('settings');
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          utilityRatePhp: Number(settingsForm.utilityRatePhp),
          batteryCapacityWh: Number(settingsForm.batteryCapacityWh),
          reserveSocPct: Number(settingsForm.reserveSocPct),
        }),
      });
      await Promise.all([load(true, selectedDeviceCode), loadFleet()]);
      setToast(t('Na-save ang bill & battery settings.', 'Saved utility & battery calibration.'));
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleResolveAlert = async (id: string) => {
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    try {
      await apiRequest(`/alerts/${id}/resolve`, { method: 'POST' });
      await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleResolveAllAlerts = async () => {
    if (!data || !canOperate) return;
    const open = data.alerts.filter((a) => !a.resolved);
    if (open.length === 0) return;
    setBusy('resolve-all');
    try {
      await Promise.all(open.map((a) => apiRequest(`/alerts/${a.id}/resolve`, { method: 'POST' })));
      await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
      setToast(t(`Na-clear ang ${open.length} alert(s).`, `Cleared ${open.length} alert(s).`));
    } catch (err) {
      handleApiError(err);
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

  const humanZoneTitle = (z: LoadZone) => {
    if (z.priorityTier === 1) return t('Emergency Light & Wi-Fi', 'Emergency Light & Wi-Fi');
    if (z.priorityTier === 2) return t('Sala / Electric Fan', 'Living Room / Fan');
    return t('Ilaw sa Labas / Porch', 'Outdoor / Porch Light');
  };

  const humanZoneDesc = (z: LoadZone) => {
    if (z.priorityTier === 1)
      return t('Laging protektado — huling papatayin kapag kritikal na ang battery', 'Always protected — stays ON longest during brownouts');
    if (z.priorityTier === 2)
      return t('Relay 1 (GPIO 26) · Mahahalagang gamit sa loob ng bahay', 'Relay 1 (GPIO 26) · Essential indoor appliances');
    return t('Relay 2 (GPIO 27) · Unang papatayin pag low-batt para makatipid', 'Relay 2 (GPIO 27) · First to auto-off to save battery');
  };

  const humanAlertLabel = (alertType: string) => {
    const map: Record<string, { fil: string; en: string }> = {
      BROWNOUT_LOW_BATTERY: { fil: 'BROWNOUT · LOW BATT', en: 'BROWNOUT · LOW BATT' },
      THERMAL_OVERHEAT: { fil: 'OVERHEAT WARNING', en: 'OVERHEAT WARNING' },
      ECO_LOAD_SHED: { fil: 'AUTO-TIPID MODE', en: 'AUTO-SAVER MODE' },
      OFFLINE_BUFFER_SYNCED: { fil: 'OFFLINE SYNC OK', en: 'OFFLINE SYNC OK' },
      SOLAR_SHADING_FAULT: { fil: 'SOLAR SHADING CHECK', en: 'SOLAR SHADING CHECK' },
      SYSTEM_READY: { fil: 'SYSTEM READY', en: 'SYSTEM READY' },
    };
    return map[alertType]?.[lang] ?? alertType.replace(/_/g, ' ');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen sg-spatial-bg flex items-center justify-center text-xs font-mono text-[#DAF1DE]">
        VERIFYING ENTERPRISE SESSION...
      </div>
    );
  }

  if (!user) {
    return <LoginGate onAuthenticated={(authenticatedUser) => setUser(authenticatedUser)} />;
  }

  if (!data) {
    return (
      <div className="min-h-screen sg-spatial-bg flex items-center justify-center text-xs font-mono text-[#8EB69B]">
        INITIALIZING SINAGGRID SPATIAL OS...
      </div>
    );
  }

  const { device, latest, analytics, zones, history, alerts, recentCommands } = data;
  const openAlerts = alerts.filter((a) => !a.resolved);
  const peakSolar = history.length > 0 ? Math.max(...history.map((p) => p.solarPowerW)) : latest.solarPowerW;
  const avgLoad =
    history.length > 0 ? history.reduce((acc, p) => acc + p.loadPowerW, 0) / history.length : latest.loadPowerW;
  const offlineSyncedCount = history.filter((p) => p.syncedFromOffline).length;

  const statusVerdict =
    latest.operatingMode === 'THERMAL_PROTECT'
      ? {
          title: t('Babala: Mainit ang Battery', 'Warning: Battery Overheat'),
          sub: t(`Umabot sa ${latest.tempCelsius.toFixed(1)}°C — naka-protect mode`, `Reached ${latest.tempCelsius.toFixed(1)}°C — thermal protect active`),
          critical: true,
        }
      : latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? {
          title: t('Brownout Tipid Mode', 'Brownout Saver Active'),
          sub: t('Pinoprotektahan ang Emergency Light & Wi-Fi', 'Preserving Emergency Light & Wi-Fi runtime'),
          critical: true,
        }
      : latest.operatingMode === 'ECO_SHED'
      ? {
          title: t('Maulap · Auto-Tipid', 'Cloudy · Eco Shed'),
          sub: t('Pinatay muna ang Porch Light para tumagal ang battery', 'Porch Light auto-paused to stretch battery life'),
          critical: false,
        }
      : {
          title: t('Malakas ang Solar', 'Solar Surplus Active'),
          sub: t(`+${Math.max(0, analytics.netPowerW).toFixed(1)}W net charging`, `+${Math.max(0, analytics.netPowerW).toFixed(1)}W net surplus`),
          critical: false,
        };

  const dockItems = [
    ['overview', t('Overview', 'Overview'), LayoutDashboard],
    ['controls', t('Power Control', 'Power Control'), Sliders],
    ['weather', t('Weather Guard', 'Weather Guard'), CloudLightning],
    ['telemetry', t('Insights', 'Insights'), Activity],
    ['enterprise', t('Fleet & Security', 'Fleet & Security'), Building2],
  ] as const;

  const socPctClamped = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const ringCircumference = 2 * Math.PI * 19;
  const ringOffset = ringCircumference - (socPctClamped / 100) * ringCircumference;

  return (
    /* Signature Obsidian-Emerald Spatial Command OS (Zero Left Sidebar Clutter, Full-Width Edge-to-Edge, Floating Bottom Command Dock!) */
    <div className="min-h-screen lg:h-screen lg:overflow-hidden sg-spatial-bg text-[#DAF1DE] flex flex-col">
      {/* ==================== TOP FLOATING HORIZON TELEMETRY BAR ==================== */}
      <header className="shrink-0 z-30 px-4 pt-3 pb-1">
        <div className="h-13 rounded-2xl sg-glass px-3.5 sm:px-4 flex items-center justify-between gap-3">
          {/* Left: Luminous Brand + Inline Site Node Pill */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DAF1DE] text-[#051F20]">
              <Sun className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-display text-[15px] font-bold tracking-[-0.03em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="rounded-md bg-[#235347] border border-[#8EB69B]/35 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#DAF1DE]">
                PH
              </span>
            </div>

            {fleet && fleet.sites.length > 0 && (
              <select
                value={selectedDeviceCode}
                onChange={(e) => handleSelectSite(e.target.value)}
                aria-label="Select Microgrid Site"
                className="hidden sm:block rounded-xl bg-[#051F20]/85 border border-[#8EB69B]/25 hover:border-[#8EB69B]/55 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#DAF1DE] focus:outline-none cursor-pointer transition-colors"
              >
                {fleet.sites.map((s) => (
                  <option key={s.id} value={s.deviceCode} className="bg-[#051F20] text-[#DAF1DE]">
                    {s.deviceCode} · {s.houseName.slice(0, 22)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Center: Live Animated System Pulse Pill + Leyte Weather Telemetry */}
          <div className="hidden xl:flex items-center gap-2">
            {toast ? (
              <span className="rounded-xl bg-[#DAF1DE] px-3 py-1 text-[11px] font-bold text-[#051F20]">
                {toast}
              </span>
            ) : (
              <>
                <div
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-1 border font-mono text-[10.5px] ${
                    statusVerdict.critical
                      ? 'bg-red-500/20 border-red-400/45 text-red-200'
                      : 'bg-[#051F20]/70 border-[#8EB69B]/25 text-[#DAF1DE]'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span
                      className={`animate-radar absolute inline-flex h-full w-full rounded-full ${
                        statusVerdict.critical ? 'bg-red-400' : 'bg-[#DAF1DE]'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        statusVerdict.critical ? 'bg-red-400' : 'bg-[#DAF1DE]'
                      }`}
                    />
                  </span>
                  <span className="font-semibold">{statusVerdict.title}</span>
                  <span className="text-[#8EB69B]">·</span>
                  <span className="text-[#8EB69B]">{statusVerdict.sub}</span>
                </div>

                {weather && (
                  <button
                    type="button"
                    onClick={() => setTab('weather')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#051F20]/70 hover:bg-[#163832] border border-[#8EB69B]/25 px-3 py-1 font-mono text-[10.5px] text-[#8EB69B] hover:text-[#DAF1DE] transition-colors cursor-pointer"
                  >
                    <CloudLightning className="h-3.5 w-3.5 text-[#DAF1DE]" />
                    <span>
                      {weather.city.name}: <strong className="text-[#DAF1DE]">{weather.current.tempC.toFixed(0)}°C</strong> ·{' '}
                      {weather.next12h.peakRainProbPct}% Rain
                    </span>
                  </button>
                )}
              </>
            )}
          </div>

          {/* Right: Clean Simulate Popover + FIL/EN + Role & Sign Out */}
          <div className="flex items-center gap-1.5 shrink-0">
            {canOperate ? (
              <div className="relative">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setSimMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DAF1DE] hover:bg-white px-2.5 sm:px-3 py-1.5 font-display text-xs font-bold text-[#051F20] transition-colors cursor-pointer"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Live Test</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {simMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setSimMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl sg-dock p-1.5 z-40">
                      <div className="px-2.5 py-1.5 font-mono text-[9.5px] uppercase tracking-wider text-[#8EB69B]">
                        {t('Hardware Scenarios', 'Hardware Scenarios')}
                      </div>
                      {(
                        [
                          ['SUNNY_NOON', t('Sunny 88% (Full Charge)', 'Sunny 88% (Full Charge)'), Sun],
                          ['CLOUDY_AFTERNOON', t('Maulap · Auto-Off Porch', 'Cloudy · Auto-Off Porch'), CloudRain],
                          ['TYPHOON_BROWNOUT', t('Brownout 32% (Critical)', 'Brownout 32% (Critical)'), AlertTriangle],
                          ['THERMAL_OVERHEAT', t('Overheat 48°C Protect', 'Overheat 48°C Protect'), Flame],
                          ['OFFLINE_BURST_SYNC', t('LittleFS Offline Sync', 'LittleFS Offline Sync'), Wifi],
                        ] as const
                      ).map(([sc, lbl, Icon]) => {
                        const selected = activeSim === sc;
                        return (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => {
                              setSimMenuOpen(false);
                              triggerSim(sc, lbl);
                            }}
                            className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#DAF1DE] text-[#051F20] font-semibold'
                                : 'text-[#DAF1DE] hover:bg-[#163832]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{lbl}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/30 px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#DAF1DE]">
                <Lock className="h-3 w-3 text-[#8EB69B]" />
                READ-ONLY
              </span>
            )}

            <div className="inline-flex rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/20 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setLang('fil')}
                className={`rounded-lg px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'fil' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                FIL
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-lg px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'en' ? 'bg-[#235347] text-[#DAF1DE]' : 'text-[#8EB69B]'
                }`}
              >
                EN
              </button>
            </div>

            <span
              title={`${user.fullName} (${user.email})`}
              className="hidden md:inline-flex items-center rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/25 px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#8EB69B]"
            >
              {user.role}
            </span>

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="rounded-xl bg-[#051F20]/80 hover:bg-[#163832] border border-[#8EB69B]/25 p-1.5 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ==================== EDGE-TO-EDGE ANIMATED SPATIAL BENTO STAGE ==================== */}
      <main
        key={tab}
        className="animate-stage-in flex-1 lg:min-h-0 lg:overflow-hidden px-4 py-2.5 flex flex-col gap-3"
      >
        {/* ===================== TAB 1: OVERVIEW ===================== */}
        {tab === 'overview' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* 4 Luminous Bento KPI Cards (With Live Radial Battery Arc Ring!) */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
              <div className="rounded-2xl sg-glass px-4 py-3">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                  <span>Solar Input</span>
                  <Sun className="h-3.5 w-3.5 text-[#DAF1DE]" />
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-1">
                  {latest.solarPowerW.toFixed(2)}
                  <span className="text-xs font-medium text-[#8EB69B] ml-1">W</span>
                </p>
                <p className="text-[10.5px] font-mono text-[#8EB69B]/85">
                  {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                </p>
              </div>

              <div className="rounded-2xl sg-glass px-4 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                    <BatteryCharging className="h-3.5 w-3.5 text-[#DAF1DE]" />
                    <span>Battery Charge</span>
                  </div>
                  <p className="text-2xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-0.5">
                    {socPctClamped}
                    <span className="text-xs font-medium text-[#8EB69B] ml-0.5">%</span>
                  </p>
                  <p className="text-[10.5px] text-[#8EB69B]">
                    {analytics.estimatedRuntimeHours !== null
                      ? t(`${analytics.estimatedRuntimeHours} hrs left`, `${analytics.estimatedRuntimeHours} hrs left`)
                      : analytics.estimatedTimeToFullHours !== null
                      ? t(`Full in ${analytics.estimatedTimeToFullHours} hrs`, `Full in ${analytics.estimatedTimeToFullHours} hrs`)
                      : t('Balanced / Full', 'Balanced / Full')}
                  </p>
                </div>

                {/* Live Animated SVG Radial Arc Gauge */}
                <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0 -rotate-90">
                  <circle cx="24" cy="24" r="19" fill="none" stroke="rgba(142,182,155,0.18)" strokeWidth="4.5" />
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke={socPctClamped <= 35 ? '#F87171' : '#DAF1DE'}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-700"
                  />
                </svg>
              </div>

              <div className="rounded-2xl sg-glass px-4 py-3">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                  <span>{t('Gamit ng Bahay', 'House Usage')}</span>
                  <Zap className="h-3.5 w-3.5 text-[#DAF1DE]" />
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-1">
                  {latest.loadPowerW.toFixed(2)}
                  <span className="text-xs font-medium text-[#8EB69B] ml-1">W</span>
                </p>
                <p className="text-[10.5px] font-mono text-[#8EB69B]/85">
                  Net {analytics.netPowerW >= 0 ? '+' : ''}
                  {analytics.netPowerW.toFixed(1)}W · {latest.tempCelsius.toFixed(1)}°C
                </p>
              </div>

              <div className="rounded-2xl sg-glass-accent px-4 py-3">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#8EB69B]">
                  <span>{t('Natipid sa Bill', 'Est. Bill Saved')}</span>
                  <span>₱{device.utilityRatePhp}/kWh</span>
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-1">
                  ₱{analytics.estimatedSavingsPhp.toFixed(2)}
                </p>
                <p className="text-[10.5px] font-mono text-[#8EB69B]">
                  {device.totalSolarKwh.toFixed(3)} kWh harvested
                </p>
              </div>
            </section>

            {/* Main Spatial Stage */}
            <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-8 min-h-0">
                <SolarHouseVisual data={data} lang={lang} />
              </div>

              <div className="lg:col-span-4 rounded-2xl sg-glass p-3.5 flex flex-col items-center justify-between min-h-0 overflow-hidden">
                <div className="w-full flex items-center justify-between border-b border-[#8EB69B]/15 pb-2 shrink-0">
                  <div>
                    <h2 className="font-display text-xs font-bold text-[#DAF1DE]">2.4&quot; TFT Hardware HUD</h2>
                    <p className="text-[10px] font-mono text-[#8EB69B]">ILI9341 · 240×320 SPI</p>
                  </div>
                  <span className="rounded-md bg-[#DAF1DE] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#051F20]">
                    LIVE
                  </span>
                </div>
                <div className="flex-1 min-h-0 flex items-center justify-center origin-center lg:scale-[0.78] xl:scale-[0.90]">
                  <TftHudSimulator data={data} />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ===================== TAB 2: POWER CONTROL (ZERO-GAP SPATIAL CONSOLE) ===================== */}
        {tab === 'controls' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start lg:overflow-y-auto pr-0.5">
            {/* Left 8 Cols */}
            <div className="lg:col-span-8 flex flex-col gap-2.5">
              <div className="rounded-2xl sg-glass-accent px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[15px] font-bold text-[#DAF1DE]">
                    {t('Smart Appliance Priority Control', 'Smart Appliance Priority Control')}
                  </h2>
                  <p className="text-[11px] text-[#8EB69B] mt-0.5">
                    {t(
                      'I-set kung anong battery % kusang papatayin ang bawat zone — o i-switch nang manual anytime.',
                      'Set automatic low-battery cutoffs per zone — or manually toggle relays anytime.'
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/25 px-3 py-1.5">
                  <div>
                    <div className="font-mono text-[9px] uppercase text-[#8EB69B]">Active</div>
                    <div className="font-mono text-xs font-bold text-[#DAF1DE]">
                      {zones.filter((z) => z.currentState).length}/{zones.length} ON
                    </div>
                  </div>
                  <div className="h-6 w-px bg-[#8EB69B]/20" />
                  <div>
                    <div className="font-mono text-[9px] uppercase text-[#8EB69B]">Est. Load</div>
                    <div className="font-mono text-xs font-bold text-[#DAF1DE]">
                      {zones
                        .filter((z) => z.currentState)
                        .reduce((sum, z) => sum + z.estimatedWatts, 0)
                        .toFixed(1)}
                      W
                    </div>
                  </div>
                  <div className="h-6 w-px bg-[#8EB69B]/20" />
                  <div>
                    <div className="font-mono text-[9px] uppercase text-[#8EB69B]">Battery</div>
                    <div className="font-mono text-xs font-bold text-[#DAF1DE]">{socPctClamped}%</div>
                  </div>
                </div>
              </div>

              {/* 3 Luminous Glass Zone Cards */}
              <div className="flex flex-col gap-2.5">
                {zones.map((z) => {
                  const isBelowCutoff = z.priorityTier > 1 && latest.batterySocPct < z.shedBelowSocPct;
                  const headroomPct = Math.max(0, Math.round(latest.batterySocPct - device.reserveSocPct));
                  return (
                    <div key={z.id} className="rounded-2xl sg-glass px-4 py-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ${
                              z.priorityTier === 1
                                ? 'bg-[#DAF1DE] text-[#051F20]'
                                : z.currentState
                                ? 'bg-[#235347] text-[#DAF1DE] border border-[#8EB69B]/50'
                                : 'bg-[#051F20] text-[#8EB69B] border border-[#8EB69B]/20'
                            }`}
                          >
                            P{z.priorityTier}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-[14px] font-bold text-[#DAF1DE] leading-tight">
                                {humanZoneTitle(z)}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                                  z.currentState
                                    ? 'bg-[#DAF1DE]/15 border border-[#DAF1DE]/35 text-[#DAF1DE]'
                                    : 'bg-red-500/20 border border-red-400/40 text-red-200'
                                }`}
                              >
                                {z.currentState
                                  ? 'ON'
                                  : z.shedByAutomation
                                  ? t('AUTO-OFF · TIPID', 'AUTO-OFF · SAVED')
                                  : 'OFF'}
                              </span>
                              {z.manualOverride && canOperate && (
                                <button
                                  type="button"
                                  onClick={() => restoreZoneAuto(z)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#8EB69B]/40 bg-[#051F20]/80 hover:bg-[#163832] px-2 py-0.5 font-mono text-[10px] text-[#DAF1DE] cursor-pointer"
                                >
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  {t('Balik sa Auto', 'Reset Auto')}
                                </button>
                              )}
                            </div>
                            <p className="text-[11px] text-[#8EB69B] mt-0.5">{humanZoneDesc(z)}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="hidden sm:inline-block rounded-lg bg-[#051F20]/80 border border-[#8EB69B]/20 px-2 py-1 font-mono text-[10.5px] font-semibold text-[#8EB69B]">
                            ~{z.estimatedWatts.toFixed(1)}W
                          </span>

                          {z.priorityTier > 1 ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={z.currentState}
                              disabled={busy !== null || !canOperate}
                              onClick={() => toggleZoneManual(z)}
                              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-all cursor-pointer disabled:opacity-45 ${
                                z.currentState
                                  ? 'bg-[#DAF1DE] shadow-[0_0_14px_rgba(218,241,222,0.4)]'
                                  : 'bg-[#051F20] border border-[#8EB69B]/35'
                              }`}
                            >
                              <span
                                className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                                  z.currentState
                                    ? 'translate-x-6 bg-[#051F20]'
                                    : 'translate-x-1 bg-[#8EB69B]'
                                }`}
                              />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#DAF1DE] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#051F20] shrink-0">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              PROTECTED
                            </span>
                          )}
                        </div>
                      </div>

                      {z.priorityTier === 1 ? (
                        <div className="mt-2.5 rounded-xl bg-[#051F20]/65 border border-[#8EB69B]/15 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#8EB69B]">
                            Critical Backup Line · Reserve Floor: <strong className="font-mono text-[#DAF1DE]">{device.reserveSocPct}% SoC</strong>
                          </span>
                          <span className="font-mono text-[10.5px] font-bold text-[#DAF1DE]">
                            Safety Margin: +{headroomPct}% SoC
                          </span>
                        </div>
                      ) : (
                        <div className="mt-2.5 rounded-xl bg-[#051F20]/65 border border-[#8EB69B]/15 px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8EB69B]">
                            <span>
                              Auto-OFF &lt; <strong className="font-mono text-[#DAF1DE]">{z.shedBelowSocPct}%</strong>
                            </span>
                            <span className="opacity-40">·</span>
                            <span className="font-mono text-[10.5px]">Auto-ON ≥ {z.restoreAboveSocPct}%</span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                                isBelowCutoff
                                  ? 'bg-red-500/20 text-red-200'
                                  : 'bg-[#DAF1DE]/15 text-[#DAF1DE]'
                              }`}
                            >
                              {isBelowCutoff ? 'BELOW CUTOFF' : 'ARMED'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[9.5px] text-[#8EB69B]/70">20%</span>
                            <input
                              type="range"
                              min={20}
                              max={80}
                              step={5}
                              disabled={!canOperate}
                              value={z.shedBelowSocPct}
                              onChange={(e) => updateZoneShed(z, Number(e.target.value))}
                              className="sg-slider w-32 sm:w-36"
                            />
                            <span className="font-mono text-[9.5px] text-[#8EB69B]/70">80%</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Priority Shedding Battery Map */}
              {(() => {
                const t2Cut = zones.find((z) => z.priorityTier === 2)?.shedBelowSocPct ?? 40;
                const t3Cut = zones.find((z) => z.priorityTier === 3)?.shedBelowSocPct ?? 65;
                const resFloor = Math.round(device.reserveSocPct);
                return (
                  <div className="rounded-2xl sg-glass px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="font-display text-[12.5px] font-bold text-[#DAF1DE]">
                        {t('Auto-Tipid Battery Map', 'Priority Shedding Battery Map')}
                      </span>
                      <span className="font-mono text-[10.5px] font-bold text-[#051F20] rounded-md bg-[#DAF1DE] px-2 py-0.5">
                        Now: {socPctClamped}% SoC
                      </span>
                    </div>

                    <div className="relative h-3 w-full rounded-full overflow-hidden flex border border-[#8EB69B]/35 bg-[#051F20]">
                      <div className="h-full bg-red-500/80" style={{ width: `${resFloor}%` }} />
                      <div className="h-full bg-[#163832]" style={{ width: `${Math.max(0, t2Cut - resFloor)}%` }} />
                      <div className="h-full bg-[#235347]" style={{ width: `${Math.max(0, t3Cut - t2Cut)}%` }} />
                      <div className="h-full bg-[#8EB69B]" style={{ width: `${Math.max(0, 100 - t3Cut)}%` }} />
                      <div
                        className="absolute top-0 bottom-0 w-1.5 rounded-full bg-[#DAF1DE] shadow-[0_0_10px_#DAF1DE]"
                        style={{ left: `calc(${socPctClamped}% - 3px)` }}
                      />
                    </div>

                    <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] text-[#8EB69B]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                        0–{resFloor}% Reserve
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#163832] border border-[#8EB69B]/50 shrink-0" />
                        {resFloor}–{t2Cut}% P1 Only
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#235347] shrink-0" />
                        {t2Cut}–{t3Cut}% P1+P2
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#8EB69B] shrink-0" />
                        {t3Cut}–100% All ON
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Right 4 Cols */}
            <div className="lg:col-span-4 flex flex-col gap-2.5">
              <div className="rounded-2xl sg-glass p-3.5">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#DAF1DE]" />
                    <h3 className="font-display text-[13px] font-bold text-[#DAF1DE]">1-Tap Smart Modes</h3>
                  </div>
                  <span className="font-mono text-[9.5px] text-[#8EB69B]">PRESETS</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {(
                    [
                      ['normal', t('Normal Day', 'Normal Day'), 'Porch 65% · Fan 40%'],
                      ['typhoon', t('Bagyo / Tipid Mode', 'Typhoon Saver'), 'Porch 80% · Fan 55%'],
                      ['comfort', t('Max Comfort', 'Max Comfort'), 'Porch 45% · Fan 25%'],
                    ] as const
                  ).map(([id, title, desc]) => {
                    const isActive = activePreset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={busy !== null || !canOperate}
                        onClick={() => applySmartPreset(id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 disabled:opacity-50 ${
                          isActive
                            ? 'bg-[#DAF1DE] border-[#DAF1DE] text-[#051F20]'
                            : 'bg-[#051F20]/70 border-[#8EB69B]/20 text-[#DAF1DE] hover:border-[#8EB69B]/50'
                        }`}
                      >
                        <div>
                          <div className="font-display text-xs font-bold leading-tight">{title}</div>
                          <div className={`font-mono text-[10px] mt-0.5 ${isActive ? 'text-[#163832]' : 'text-[#8EB69B]'}`}>
                            {desc}
                          </div>
                        </div>
                        {isActive && (
                          <span className="rounded-md bg-[#051F20] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#DAF1DE]">
                            ACTIVE
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl sg-glass-accent p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-bold text-[#DAF1DE]">
                    {t('Dagdag Tagal sa Brownout', 'Brownout Runtime Gain')}
                  </span>
                  <span className="rounded-md bg-[#DAF1DE] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#051F20]">
                    +{analytics.runtimeBonusPct}%
                  </span>
                </div>

                {(() => {
                  const maxHrs = Math.max(analytics.protectedRuntimeHrs, analytics.unoptimizedRuntimeHrs, 1);
                  const baseW = Math.max(12, Math.round((analytics.unoptimizedRuntimeHrs / maxHrs) * 100));
                  const protW = Math.max(12, Math.round((analytics.protectedRuntimeHrs / maxHrs) * 100));
                  return (
                    <div className="space-y-2">
                      <div>
                        <div className="flex justify-between text-[10.5px] text-[#8EB69B] mb-1">
                          <span>{t('Walang Auto-Tipid', 'Without Auto-Saver')}</span>
                          <strong className="font-mono text-[#DAF1DE]">{analytics.unoptimizedRuntimeHrs} hrs</strong>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#051F20]/90 overflow-hidden">
                          <div className="h-full rounded-full bg-[#8EB69B]/55 transition-all" style={{ width: `${baseW}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10.5px] text-[#DAF1DE] mb-1">
                          <span>{t('Gamit ang SinagGrid', 'With SinagGrid Priority')}</span>
                          <strong className="font-mono text-[#DAF1DE]">{analytics.protectedRuntimeHrs} hrs</strong>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#051F20]/90 overflow-hidden">
                          <div className="h-full rounded-full bg-[#DAF1DE] transition-all" style={{ width: `${protW}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <form onSubmit={saveMicrogridSettings} className="rounded-2xl sg-glass p-3.5 text-xs">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-display text-[13px] font-bold text-[#DAF1DE]">
                    {t('Kuryente & Battery Setup', 'Utility & Battery Setup')}
                  </h3>
                  <span className="font-mono text-[9.5px] text-[#8EB69B]">CALIBRATE</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">₱ / kWh</label>
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      required
                      disabled={!canOperate}
                      value={settingsForm.utilityRatePhp}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, utilityRatePhp: e.target.value }))}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 focus:border-[#DAF1DE] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#DAF1DE]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Batt (Wh)</label>
                    <input
                      type="number"
                      step="1"
                      min="5"
                      required
                      disabled={!canOperate}
                      value={settingsForm.batteryCapacityWh}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, batteryCapacityWh: e.target.value }))}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 focus:border-[#DAF1DE] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#DAF1DE]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#8EB69B] mb-1">Reserve %</label>
                    <input
                      type="number"
                      step="1"
                      min="5"
                      max="40"
                      required
                      disabled={!canOperate}
                      value={settingsForm.reserveSocPct}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, reserveSocPct: e.target.value }))}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#051F20]/80 focus:border-[#DAF1DE] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#DAF1DE]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'settings' || !canOperate}
                  className="mt-2.5 w-full rounded-xl bg-[#DAF1DE] hover:bg-white py-2 font-display text-xs font-bold text-[#051F20] cursor-pointer transition-colors disabled:opacity-45"
                >
                  {busy === 'settings' ? 'Saving...' : t('I-Save ang Settings', 'Save Settings')}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ===================== TAB 3: WEATHER GUARD ===================== */}
        {tab === 'weather' && (
          <WeatherGuardPanel
            weather={weather}
            data={data}
            cityId={cityId}
            simulateTyphoon={simulateTyphoon}
            applying={busy === 'weather-policy'}
            lang={lang}
            onCityChange={handleCityChange}
            onToggleTyphoonSim={handleToggleTyphoonSim}
            onApplyPolicy={handleApplyWeatherPolicy}
          />
        )}

        {/* ===================== TAB 4: INSIGHTS & ALERTS ===================== */}
        {tab === 'telemetry' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <section className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0">
              <div
                className={`rounded-2xl px-4 py-3 ${
                  statusVerdict.critical
                    ? 'bg-red-950/60 border border-red-400/50 text-red-100'
                    : 'sg-glass-accent text-[#DAF1DE]'
                }`}
              >
                <p className={`text-[10px] font-mono uppercase ${statusVerdict.critical ? 'text-red-300' : 'text-[#8EB69B]'}`}>
                  {t('Lagay ng Bahay Ngayon', 'Current System Verdict')}
                </p>
                <p className="font-display text-sm font-bold mt-0.5">{statusVerdict.title}</p>
                <p className={`text-[11px] mt-0.5 ${statusVerdict.critical ? 'text-red-200/85' : 'text-[#8EB69B]'}`}>
                  {statusVerdict.sub}
                </p>
              </div>

              <div className="rounded-2xl sg-glass px-4 py-3">
                <p className="text-[10px] font-mono uppercase text-[#8EB69B]">
                  {t('Peak Solar vs. Average Gamit', 'Peak Solar vs. Avg Usage')}
                </p>
                <p className="text-sm font-bold font-mono text-[#DAF1DE] mt-0.5">
                  {peakSolar.toFixed(2)}W <span className="font-sans text-xs font-normal text-[#8EB69B]">peak</span> ·{' '}
                  {avgLoad.toFixed(2)}W <span className="font-sans text-xs font-normal text-[#8EB69B]">avg</span>
                </p>
                <p className="text-[11px] text-[#8EB69B]/80 mt-0.5">
                  {t(`Base sa huling ${history.length} readings ng ESP32`, `Calculated from latest ${history.length} ESP32 snapshots`)}
                </p>
              </div>

              <div className="rounded-2xl sg-glass px-4 py-3">
                <p className="text-[10px] font-mono uppercase text-[#8EB69B]">
                  {t('Proteksyon Kapag Walang Wi-Fi', 'Offline Wi-Fi Safety (LittleFS)')}
                </p>
                <p className="text-sm font-bold font-mono text-[#DAF1DE] mt-0.5">
                  {offlineSyncedCount} recovered readings
                </p>
                <p className="text-[11px] text-[#8EB69B]/80 mt-0.5">
                  {t('Walang nawawalang data kahit mag-brownout ang Wi-Fi', 'Zero data loss even when home Wi-Fi drops')}
                </p>
              </div>
            </section>

            <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-7 min-h-0">
                <PowerChart history={history} lang={lang} />
              </div>

              <div className="lg:col-span-5 rounded-2xl sg-glass overflow-hidden flex flex-col min-h-0">
                <div className="px-4 py-3 border-b border-[#8EB69B]/15 flex items-center justify-between gap-2 shrink-0">
                  <div className="inline-flex rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/20 p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setRightPanel('alerts')}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        rightPanel === 'alerts' ? 'bg-[#DAF1DE] text-[#051F20] font-semibold' : 'text-[#8EB69B]'
                      }`}
                    >
                      Alerts ({openAlerts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightPanel('esp32')}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        rightPanel === 'esp32' ? 'bg-[#DAF1DE] text-[#051F20] font-semibold' : 'text-[#8EB69B]'
                      }`}
                    >
                      ESP32 Sync
                    </button>
                  </div>

                  {rightPanel === 'alerts' && openAlerts.length > 0 && canOperate && (
                    <button
                      type="button"
                      disabled={busy === 'resolve-all'}
                      onClick={handleResolveAllAlerts}
                      className="rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/70 hover:bg-[#163832] px-2.5 py-1 text-[10.5px] font-medium text-[#DAF1DE] cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {rightPanel === 'alerts' ? (
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#8EB69B]/10">
                    {alerts.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-1.5">
                        <ShieldCheck className="h-5 w-5 text-[#DAF1DE]" />
                        <p className="text-xs font-medium text-[#DAF1DE]">
                          {t('Lahat ay maayos — walang problema.', 'All systems healthy — no alerts.')}
                        </p>
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <div
                          key={a.id}
                          className={`px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                            a.resolved ? 'opacity-55' : ''
                          }`}
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  a.resolved
                                    ? 'bg-[#8EB69B]'
                                    : a.severity === 'CRITICAL'
                                    ? 'bg-red-400'
                                    : 'bg-[#DAF1DE]'
                                }`}
                              />
                              <span className="font-mono text-[10px] font-bold text-[#DAF1DE]">
                                {humanAlertLabel(a.alert_type)}
                              </span>
                              <span className="font-mono text-[10px] text-[#8EB69B]/75">
                                {formatTimestamp(a.created_at)}
                              </span>
                            </div>
                            <p className="leading-snug text-[11.5px] text-[#DAF1DE]/85 pl-4">{a.message}</p>
                          </div>

                          {!a.resolved && canOperate ? (
                            <button
                              type="button"
                              onClick={() => handleResolveAlert(a.id)}
                              className="shrink-0 rounded-lg border border-[#8EB69B]/25 hover:bg-[#163832] p-1 text-[#DAF1DE] cursor-pointer"
                              title="Mark as Read"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span className="shrink-0 font-mono text-[9.5px] text-[#8EB69B]">
                              {a.resolved ? 'OK' : ''}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                    <div className="rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/65 divide-y divide-[#8EB69B]/10 font-mono text-[11px]">
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#8EB69B]">DEVICE ID</span>
                        <span className="font-semibold text-[#DAF1DE]">{device.deviceCode}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#8EB69B]">SECURITY</span>
                        <span className="text-[#DAF1DE]">SHA-256 Device Key</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#8EB69B]">STORAGE</span>
                        <span className="text-[#DAF1DE]">Neon PostgreSQL 16</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#8EB69B]">OFFLINE LOG</span>
                        <span className="text-[#DAF1DE]">ESP32 LittleFS Flash</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase text-[#8EB69B]">
                        Recent Cloud → ESP32 Commands
                      </p>
                      {recentCommands.length === 0 ? (
                        <p className="text-[11px] text-[#8EB69B]/75">No pending commands.</p>
                      ) : (
                        recentCommands.slice(0, 6).map((cmd) => (
                          <div
                            key={cmd.id}
                            className="rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/65 px-3 py-1.5 flex items-center justify-between font-mono text-[10px]"
                          >
                            <span className="text-[#DAF1DE]">{cmd.command_type}</span>
                            <span className="rounded bg-[#DAF1DE] px-1.5 py-0.5 text-[9px] font-bold text-[#051F20]">
                              {cmd.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ===================== TAB 5: FLEET & SECURITY ===================== */}
        {tab === 'enterprise' && (
          <EnterpriseConsole
            user={user}
            fleet={fleet}
            activeDeviceCode={selectedDeviceCode}
            lang={lang}
            onSelectSite={handleSelectSite}
            onFleetChanged={loadFleet}
            onToast={setToast}
          />
        )}
      </main>

      {/* ==================== FLOATING BOTTOM SPATIAL COMMAND DOCK (MACOS / RIVIAN STYLE) ==================== */}
      <footer className="shrink-0 z-30 px-4 pb-3 pt-1 flex justify-center">
        <nav className="sg-dock rounded-2xl p-1.5 inline-flex items-center gap-1 max-w-full overflow-x-auto">
          {dockItems.map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 font-display text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#DAF1DE] text-[#051F20] font-bold shadow-[0_0_20px_rgba(218,241,222,0.3)] scale-[1.02]'
                    : 'text-[#8EB69B] hover:text-[#DAF1DE] hover:bg-[#163832]/80 font-medium'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
                {key === 'weather' && weather?.assessment.riskLevel === 'STORM_ALERT' && (
                  <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
                )}
                {key === 'telemetry' && openAlerts.length > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                      active ? 'bg-[#051F20] text-[#DAF1DE]' : 'bg-[#235347] text-[#DAF1DE]'
                    }`}
                  >
                    {openAlerts.length}
                  </span>
                )}
              </button>
            );
          })}

          <div className="hidden sm:block h-6 w-px bg-[#8EB69B]/20 mx-1" />

          <button
            type="button"
            onClick={() => setShowHardwareModal(true)}
            title="ESP32 Hardware Pinout & API"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-[10.5px] text-[#8EB69B] hover:text-[#DAF1DE] hover:bg-[#163832]/80 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>ESP32</span>
          </button>
        </nav>
      </footer>

      {/* Hardware Pinout & API Modal */}
      {showHardwareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl sg-glass overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#8EB69B]/20 flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#DAF1DE]">ESP32 Hardware &amp; API Reference</h2>
                <p className="text-[11px] font-mono text-[#8EB69B]">
                  {device.deviceCode} · {device.firmwareVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHardwareModal(false)}
                className="rounded-lg p-1 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/70 divide-y divide-[#8EB69B]/10">
                {PINOUT_ROWS.map(([part, pins]) => (
                  <div key={part} className="px-3.5 py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="font-semibold text-[#DAF1DE]">{part}</span>
                    <span className="font-mono text-[11px] text-[#8EB69B]">{pins}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#051F20] border border-[#8EB69B]/20 p-3 font-mono text-[11px] text-[#DAF1DE] space-y-1">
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
