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

const CARD =
  'rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)]';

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

  // 1. Verify active enterprise JWT HttpOnly session on boot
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
    setToast(`Switched active command view to ${deviceCode}`);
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
    if (z.priorityTier === 1) return t('Priority 1 · Emergency Light & Wi-Fi', 'Priority 1 · Emergency Light & Wi-Fi');
    if (z.priorityTier === 2) return t('Priority 2 · Sala / Electric Fan', 'Priority 2 · Living Room / Fan');
    return t('Priority 3 · Ilaw sa Labas / Porch', 'Priority 3 · Outdoor / Porch Light');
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
      <div className="min-h-screen flex items-center justify-center bg-[#051F20] text-xs font-mono text-[#DAF1DE]">
        VERIFYING ENTERPRISE SESSION...
      </div>
    );
  }

  if (!user) {
    return <LoginGate onAuthenticated={(authenticatedUser) => setUser(authenticatedUser)} />;
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EDF5EF] text-xs font-mono text-[#235347]">
        LOADING SINAGGRID PH TELEMETRY...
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
          sub: t(`Umabot sa ${latest.tempCelsius.toFixed(1)}°C — naka-protect mode ang relays`, `Reached ${latest.tempCelsius.toFixed(1)}°C — relays auto-protected`),
          critical: true,
        }
      : latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? {
          title: t('Brownout Tipid Mode Active', 'Brownout Saver Mode Active'),
          sub: t('Pinoprotektahan ang Emergency Light & Wi-Fi', 'Preserving Emergency Light & Wi-Fi runtime'),
          critical: true,
        }
      : latest.operatingMode === 'ECO_SHED'
      ? {
          title: t('Maulap · Auto-Tipid sa Porch', 'Cloudy · Auto-Saving Power'),
          sub: t('Pinatay muna ang Porch Light para tumagal ang battery', 'Porch Light auto-paused to stretch battery life'),
          critical: false,
        }
      : {
          title: t('Malakas ang Solar · Nagcha-charge', 'Strong Solar · Charging Healthy'),
          sub: t(`Sobrang lakas ng solar (+${Math.max(0, analytics.netPowerW).toFixed(1)}W net surplus)`, `Harvesting surplus solar (+${Math.max(0, analytics.netPowerW).toFixed(1)}W net)`),
          critical: false,
        };

  const navItems = [
    ['overview', t('Overview', 'Overview'), LayoutDashboard],
    ['controls', t('Power Control', 'Power Control'), Sliders],
    ['weather', t('Weather Guard', 'Weather Guard'), CloudLightning],
    ['telemetry', t('Insights & Alerts', 'Insights & Alerts'), Activity],
    ['enterprise', t('Fleet & Security', 'Fleet & Security'), Building2],
  ] as const;

  const activeTabMeta = {
    overview: {
      title: t('Microgrid Overview', 'Microgrid Overview'),
      sub: `${device.houseName} · ${device.deviceCode}`,
    },
    controls: {
      title: t('Power Control', 'Power Control'),
      sub: t('Priority load-shedding, smart presets & battery calibration', 'Priority load-shedding, smart presets & battery calibration'),
    },
    weather: {
      title: t('Weather Guard', 'Weather Guard'),
      sub: t('Live Philippine Open-Meteo 12-hour typhoon intelligence', 'Live Philippine Open-Meteo 12-hour typhoon intelligence'),
    },
    telemetry: {
      title: t('Insights & Alerts', 'Insights & Alerts'),
      sub: t('Live wattage telemetry, alert logs & ESP32 command queue', 'Live wattage telemetry, alert logs & ESP32 command queue'),
    },
    enterprise: {
      title: t('Fleet & Security', 'Fleet & Security'),
      sub: t('Multi-site provisioning, executive PDF ESG reports & audit trail', 'Multi-site provisioning, executive PDF ESG reports & audit trail'),
    },
  }[tab];

  return (
    /* Full-Width Edge-to-Edge Architectural Sidebar Layout (Zero Wasted Side Margins, Zero Scroll on Laptop!) */
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[#EDF5EF] text-[#051F20]">
      {/* Desktop Left Sidebar Rail (#051F20 Deep Emerald) */}
      <aside className="hidden lg:flex w-[236px] shrink-0 flex-col bg-[#051F20] text-[#DAF1DE] border-r border-[#163832]">
        {/* Brand Lockup */}
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#163832] shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0B2B26] border border-[#235347] text-[#DAF1DE]">
            <Sun className="h-4 w-4" />
          </div>
          <div className="leading-none">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[15px] font-bold tracking-[-0.03em] text-[#DAF1DE]">
                SinagGrid
              </span>
              <span className="rounded bg-[#235347] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#DAF1DE]">
                PH
              </span>
            </div>
            <span className="block font-mono text-[9px] text-[#8EB69B] mt-1 tracking-wider">
              MICROGRID OS v2.0
            </span>
          </div>
        </div>

        {/* Active Site Switcher */}
        <div className="px-3 pt-3 pb-2 shrink-0">
          <label className="block font-mono text-[9px] uppercase tracking-[0.14em] text-[#8EB69B] px-1 mb-1">
            {t('Active Site Node', 'Active Site Node')}
          </label>
          {fleet && fleet.sites.length > 0 ? (
            <select
              value={selectedDeviceCode}
              onChange={(e) => handleSelectSite(e.target.value)}
              aria-label="Select Microgrid Site"
              className="w-full rounded-xl bg-[#0B2B26] border border-[#235347] px-2.5 py-2 font-mono text-[11px] font-semibold text-[#DAF1DE] focus:border-[#8EB69B] focus:outline-none cursor-pointer"
            >
              {fleet.sites.map((s) => (
                <option key={s.id} value={s.deviceCode}>
                  {s.deviceCode} · {s.houseName.slice(0, 18)}
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-xl bg-[#0B2B26] border border-[#235347] px-2.5 py-2 font-mono text-[11px] font-semibold text-[#DAF1DE]">
              {device.deviceCode}
            </div>
          )}
        </div>

        {/* Main Vertical Navigation */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#8EB69B]/75 px-1.5 pb-1">
            Workspace
          </div>
          {navItems.map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#DAF1DE] text-[#051F20] font-semibold'
                    : 'text-[#8EB69B] hover:bg-[#0B2B26] hover:text-[#DAF1DE] font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {key === 'weather' && weather?.assessment.riskLevel === 'STORM_ALERT' && (
                  <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-pulse shrink-0" />
                )}
                {key === 'telemetry' && openAlerts.length > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${
                      active ? 'bg-[#051F20] text-[#DAF1DE]' : 'bg-[#163832] text-[#DAF1DE]'
                    }`}
                  >
                    {openAlerts.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Subtle Weather + ESP32 Hardware Dock */}
        <div className="px-3 pb-3 space-y-1.5 shrink-0">
          {weather && (
            <button
              type="button"
              onClick={() => setTab('weather')}
              className="w-full rounded-xl bg-[#0B2B26] hover:bg-[#163832] border border-[#163832] px-3 py-2 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between font-mono text-[9.5px] text-[#8EB69B]">
                <span className="truncate">{weather.city.name}</span>
                <CloudLightning className="h-3 w-3 shrink-0" />
              </div>
              <div className="font-mono text-xs font-bold text-[#DAF1DE] mt-0.5">
                {weather.current.tempC.toFixed(0)}°C · {weather.next12h.peakRainProbPct}% Rain
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHardwareModal(true)}
            className="w-full flex items-center justify-between rounded-xl bg-[#0B2B26] hover:bg-[#163832] border border-[#163832] px-3 py-2 font-mono text-[10.5px] text-[#8EB69B] hover:text-[#DAF1DE] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5" />
              ESP32 Pinout
            </span>
            <span className="text-[9.5px] text-[#DAF1DE]">{device.isOnline ? 'LIVE' : 'OFF'}</span>
          </button>
        </div>

        {/* User Profile & Sign Out Footer */}
        <div className="border-t border-[#163832] p-3 flex items-center justify-between gap-2 shrink-0 bg-[#04191A]">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#DAF1DE] truncate">{user.fullName}</div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="inline-flex items-center gap-1 rounded bg-[#163832] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#DAF1DE]">
                {!canOperate && <Lock className="h-2.5 w-2.5 text-[#8EB69B]" />}
                {user.role}
              </span>
              <span className="font-mono text-[9.5px] text-[#8EB69B] truncate">{user.email}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="rounded-lg bg-[#0B2B26] hover:bg-[#163832] border border-[#235347] p-2 text-[#8EB69B] hover:text-[#DAF1DE] cursor-pointer transition-colors shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header (Visible < lg) */}
      <header className="lg:hidden shrink-0 z-30 bg-[#051F20] text-[#DAF1DE] border-b border-[#163832]">
        <div className="flex h-12 items-center justify-between px-3.5 gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0B2B26] border border-[#235347]">
              <Sun className="h-3.5 w-3.5" />
            </div>
            <span className="font-display text-sm font-bold">SinagGrid PH</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-[#163832] px-1.5 py-0.5 font-mono text-[9.5px] font-bold">
              {user.role}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg bg-[#0B2B26] p-1.5 text-[#DAF1DE]"
              aria-label="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="border-t border-[#163832] px-3 py-1.5 flex gap-1 overflow-x-auto">
          {navItems.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                tab === key ? 'bg-[#DAF1DE] text-[#051F20] font-semibold' : 'text-[#8EB69B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Right Full-Width Fluid Workspace (ZERO Wasted Side Margins!) */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        {/* Ultra-Clean Single 56px Minimal Top Bar (Zero Clutter!) */}
        <div className="h-14 shrink-0 bg-white border-b border-[#D4E6D9] px-4 sm:px-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base font-bold text-[#051F20] truncate">
                {activeTabMeta.title}
              </h1>
              {!canOperate && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#0B2B26] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#DAF1DE] shrink-0">
                  <Lock className="h-2.5 w-2.5" />
                  READ-ONLY
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#235347]/80 truncate">{activeTabMeta.sub}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {toast && (
              <span className="hidden md:inline-block rounded-lg bg-[#DAF1DE] border border-[#8EB69B]/60 px-2.5 py-1 text-[11px] font-semibold text-[#051F20]">
                {toast}
              </span>
            )}

            {/* Single Clean Live Test Scenario Dropdown (Replaces Cluttered Top Row!) */}
            {canOperate && (
              <div className="relative">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setSimMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#8EB69B]/80 bg-[#F2F8F4] hover:bg-[#DAF1DE] px-3 py-1.5 font-display text-xs font-semibold text-[#051F20] transition-colors cursor-pointer"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-[#235347]" />
                  <span>{t('Live Test', 'Live Test')}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#235347]" />
                </button>

                {simMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setSimMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-56 rounded-2xl border border-[#8EB69B] bg-white p-1.5 shadow-[0_8px_24px_rgba(5,31,32,0.12)] z-40">
                      <div className="px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-wider text-[#235347]">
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
                                ? 'bg-[#0B2B26] text-[#DAF1DE]'
                                : 'text-[#051F20] hover:bg-[#F2F8F4]'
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
            )}

            {/* Clean Compact FIL | EN Switcher */}
            <div className="inline-flex rounded-xl bg-[#F2F8F4] border border-[#DCE8E0] p-0.5 text-[10.5px] font-semibold">
              <button
                type="button"
                onClick={() => setLang('fil')}
                className={`rounded-lg px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'fil' ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347]'
                }`}
              >
                FIL
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-lg px-2 py-1 cursor-pointer transition-colors ${
                  lang === 'en' ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        {/* Full-Width Edge-to-Edge Stage (No max-w-6xl Empty Side Margins!) */}
        <main className="flex-1 lg:min-h-0 lg:overflow-hidden p-4 flex flex-col gap-3">

          {/* ===================== TAB 1: OVERVIEW (ZERO SCROLL ON LAPTOP!) ===================== */}
          {tab === 'overview' && (
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              {/* Compact 4 KPI Row */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
                <div className={`${CARD} px-4 py-3`}>
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('Solar Input', 'Solar Input')}</span>
                    <Sun className="h-3.5 w-3.5 text-[#235347]" />
                  </div>
                  <p className="text-2xl font-bold font-mono tracking-tight text-[#051F20] mt-1">
                    {latest.solarPowerW.toFixed(2)}
                    <span className="text-xs font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[10.5px] font-mono text-[#235347]/80">
                    {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                  </p>
                </div>

                <div className={`${CARD} px-4 py-3`}>
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('Battery Charge', 'Battery Charge')}</span>
                    <BatteryCharging className="h-3.5 w-3.5 text-[#235347]" />
                  </div>
                  <p className="text-2xl font-bold font-mono tracking-tight text-[#051F20] mt-1">
                    {Math.round(latest.batterySocPct)}
                    <span className="text-xs font-medium text-[#235347] ml-0.5">%</span>
                  </p>
                  <p className="text-[10.5px] text-[#235347]/85">
                    {analytics.estimatedRuntimeHours !== null
                      ? t(`${analytics.estimatedRuntimeHours} oras natitira`, `${analytics.estimatedRuntimeHours} hrs left`)
                      : analytics.estimatedTimeToFullHours !== null
                      ? t(`Puno sa ${analytics.estimatedTimeToFullHours} hrs`, `Full in ${analytics.estimatedTimeToFullHours} hrs`)
                      : t('Balanced / Full', 'Balanced / Full')}
                  </p>
                </div>

                <div className={`${CARD} px-4 py-3`}>
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#235347]">
                    <span>{t('Gamit ng Bahay', 'House Usage')}</span>
                    <Zap className="h-3.5 w-3.5 text-[#235347]" />
                  </div>
                  <p className="text-2xl font-bold font-mono tracking-tight text-[#051F20] mt-1">
                    {latest.loadPowerW.toFixed(2)}
                    <span className="text-xs font-medium text-[#235347] ml-0.5">W</span>
                  </p>
                  <p className="text-[10.5px] font-mono text-[#235347]/80">
                    Net {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W · {latest.tempCelsius.toFixed(1)}°C
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] px-4 py-3 text-[#DAF1DE]">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#8EB69B]">
                    <span>{t('Natipid sa Bill', 'Est. Bill Saved')}</span>
                    <span className="font-mono text-[9.5px]">₱{device.utilityRatePhp}/kWh</span>
                  </div>
                  <p className="text-2xl font-bold font-mono tracking-tight text-[#DAF1DE] mt-1">
                    ₱{analytics.estimatedSavingsPhp.toFixed(2)}
                  </p>
                  <p className="text-[10.5px] font-mono text-[#8EB69B]">
                    {device.totalSolarKwh.toFixed(3)} kWh solar harvest
                  </p>
                </div>
              </section>

              {/* Main Stage Fills Exact Remaining Laptop Height */}
              <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-8 min-h-0">
                  <SolarHouseVisual data={data} lang={lang} />
                </div>

                <div className={`lg:col-span-4 ${CARD} p-3.5 flex flex-col items-center justify-between min-h-0 overflow-hidden`}>
                  <div className="w-full flex items-center justify-between border-b border-[#D4E6D9] pb-2 shrink-0">
                    <div>
                      <h2 className="text-xs font-semibold text-[#051F20]">2.4&quot; TFT Hardware HUD</h2>
                      <p className="text-[10px] font-mono text-[#235347]/80">ILI9341 · 240×320 SPI</p>
                    </div>
                    <span className="rounded bg-[#DAF1DE] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#051F20]">
                      LIVE
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 flex items-center justify-center origin-center lg:scale-[0.80] xl:scale-[0.92]">
                    <TftHudSimulator data={data} />
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ===================== TAB 2: POWER CONTROL (ZERO-GAP PRECISION CONSOLE) ===================== */}
          {tab === 'controls' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start lg:overflow-y-auto pr-0.5">
              {/* Left 8 Cols: Live Bus Strip + 3 Tight, Zero-Gap Appliance Priority Cards */}
              <div className="lg:col-span-8 flex flex-col gap-2.5">
                {/* Architectural Dark Emerald Bus Header */}
                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] px-4 py-3 text-[#DAF1DE] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[15px] font-bold tracking-tight text-[#DAF1DE]">
                      {t('Smart Appliance Priority Control', 'Smart Appliance Priority Control')}
                    </h2>
                    <p className="text-[11px] text-[#8EB69B] mt-0.5">
                      {t(
                        'I-set kung anong battery % kusang papatayin ang bawat zone — o i-switch nang manual anytime.',
                        'Set automatic low-battery cutoffs per zone — or manually toggle relays anytime.'
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl bg-[#051F20] border border-[#163832] px-3 py-1.5">
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[#8EB69B]">
                        {t('Active', 'Active')}
                      </div>
                      <div className="font-mono text-xs font-bold text-[#DAF1DE]">
                        {zones.filter((z) => z.currentState).length}/{zones.length} ON
                      </div>
                    </div>
                    <div className="h-6 w-px bg-[#163832]" />
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[#8EB69B]">
                        {t('Est. Load', 'Est. Load')}
                      </div>
                      <div className="font-mono text-xs font-bold text-[#DAF1DE]">
                        {zones
                          .filter((z) => z.currentState)
                          .reduce((sum, z) => sum + z.estimatedWatts, 0)
                          .toFixed(1)}
                        W
                      </div>
                    </div>
                    <div className="h-6 w-px bg-[#163832]" />
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[#8EB69B]">
                        {t('Battery', 'Battery')}
                      </div>
                      <div className="font-mono text-xs font-bold text-[#DAF1DE]">
                        {Math.round(latest.batterySocPct)}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Crisp, Self-Contained Zone Cards (Zero Empty Internal Gaps) */}
                <div className="flex flex-col gap-2.5">
                  {zones.map((z) => {
                    const isBelowCutoff = z.priorityTier > 1 && latest.batterySocPct < z.shedBelowSocPct;
                    const headroomPct = Math.max(0, Math.round(latest.batterySocPct - device.reserveSocPct));
                    return (
                      <div key={z.id} className={`${CARD} px-4 py-3.5 transition-colors`}>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ${
                                z.priorityTier === 1
                                  ? 'bg-[#0B2B26] text-[#DAF1DE]'
                                  : z.currentState
                                  ? 'bg-[#DAF1DE] text-[#051F20] border border-[#8EB69B]'
                                  : 'bg-[#F2F8F4] text-[#235347] border border-[#DCE8E0]'
                              }`}
                            >
                              P{z.priorityTier}
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-[14px] font-bold text-[#051F20] leading-tight">
                                  {humanZoneTitle(z).replace(/^Priority \d · /, '')}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                    z.currentState
                                      ? 'bg-[#DAF1DE] text-[#051F20]'
                                      : 'bg-[#FEF2F2] text-[#B91C1C]'
                                  }`}
                                >
                                  {z.currentState
                                    ? 'ON'
                                    : z.shedByAutomation
                                    ? t('AUTO-OFF · TIPID', 'AUTO-OFF · SAVED')
                                    : 'OFF'}
                                </span>
                                {z.manualOverride && (
                                  <button
                                    type="button"
                                    onClick={() => restoreZoneAuto(z)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#8EB69B] bg-[#F2F8F4] hover:bg-[#DAF1DE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#051F20] cursor-pointer transition-colors"
                                  >
                                    <RefreshCw className="h-2.5 w-2.5" />
                                    {t('Balik sa Auto', 'Reset Auto')}
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-[#235347] mt-0.5">{humanZoneDesc(z)}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="hidden sm:inline-block rounded-lg bg-[#F2F8F4] border border-[#DCE8E0] px-2 py-1 font-mono text-[10.5px] font-semibold text-[#163832]">
                              ~{z.estimatedWatts.toFixed(1)}W
                            </span>

                            {z.priorityTier > 1 ? (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={z.currentState}
                                disabled={busy !== null}
                                onClick={() => toggleZoneManual(z)}
                                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                                  z.currentState ? 'bg-[#0B2B26]' : 'bg-[#D4E6D9]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                                    z.currentState ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#0B2B26] px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#DAF1DE] shrink-0">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                PROTECTED
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Flush Control / Headroom Strip Inside Card */}
                        {z.priorityTier === 1 ? (
                          <div className="mt-2.5 rounded-xl bg-[#F2F8F4] border border-[#D4E6D9] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#163832]">
                              {t(
                                `Critical Backup Line · Reserve Floor: ${device.reserveSocPct}% SoC`,
                                `Critical Backup Line · Reserve Floor: ${device.reserveSocPct}% SoC`
                              )}
                            </span>
                            <span className="font-mono text-[10.5px] font-semibold text-[#0B2B26]">
                              {t(`Safety Margin: +${headroomPct}% SoC`, `Safety Margin: +${headroomPct}% SoC`)}
                            </span>
                          </div>
                        ) : (
                          <div className="mt-2.5 rounded-xl bg-[#F2F8F4] border border-[#D4E6D9] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#163832]">
                              <span>
                                {t('Auto-OFF <', 'Auto-OFF <')}{' '}
                                <strong className="font-mono text-[#051F20]">{z.shedBelowSocPct}%</strong>
                              </span>
                              <span className="text-[#8EB69B]">·</span>
                              <span className="font-mono text-[10.5px] text-[#235347]">
                                {t('Auto-ON ≥', 'Auto-ON ≥')} {z.restoreAboveSocPct}%
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                                  isBelowCutoff
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : 'bg-[#DAF1DE] text-[#051F20]'
                                }`}
                              >
                                {isBelowCutoff ? t('BELOW CUTOFF', 'BELOW CUTOFF') : t('ARMED', 'ARMED')}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[9.5px] text-[#235347]/70">20%</span>
                              <input
                                type="range"
                                min={20}
                                max={80}
                                step={5}
                                value={z.shedBelowSocPct}
                                onChange={(e) => updateZoneShed(z, Number(e.target.value))}
                                className="sg-slider w-32 sm:w-36"
                              />
                              <span className="font-mono text-[9.5px] text-[#235347]/70">80%</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Live Priority Load-Shedding Battery Timeline (Visualizes Exact Auto-Cutoff Zones & Balances Column Height) */}
                {(() => {
                  const t2Cut = zones.find((z) => z.priorityTier === 2)?.shedBelowSocPct ?? 40;
                  const t3Cut = zones.find((z) => z.priorityTier === 3)?.shedBelowSocPct ?? 65;
                  const resFloor = Math.round(device.reserveSocPct);
                  const socNow = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
                  return (
                    <div className={`${CARD} px-4 py-3 text-xs`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="font-display text-[12.5px] font-bold text-[#051F20]">
                          {t('Auto-Tipid Battery Map (Kailan Papatayin ang Bawat Zone)', 'Priority Shedding Battery Map')}
                        </span>
                        <span className="font-mono text-[10.5px] font-bold text-[#0B2B26] rounded-md bg-[#DAF1DE] px-2 py-0.5">
                          {t('Now:', 'Now:')} {socNow}% SoC
                        </span>
                      </div>

                      <div className="relative h-3 w-full rounded-full overflow-hidden flex border border-[#8EB69B]/60">
                        <div
                          className="h-full bg-[#B91C1C]/80"
                          style={{ width: `${resFloor}%` }}
                          title={`0%-${resFloor}%: Reserve Floor`}
                        />
                        <div
                          className="h-full bg-[#0B2B26]"
                          style={{ width: `${Math.max(0, t2Cut - resFloor)}%` }}
                          title={`${resFloor}%-${t2Cut}%: P1 Critical Only`}
                        />
                        <div
                          className="h-full bg-[#235347]"
                          style={{ width: `${Math.max(0, t3Cut - t2Cut)}%` }}
                          title={`${t2Cut}%-${t3Cut}%: P1 + P2 Active (Porch OFF)`}
                        />
                        <div
                          className="h-full bg-[#8EB69B]"
                          style={{ width: `${Math.max(0, 100 - t3Cut)}%` }}
                          title={`${t3Cut}%-100%: All 3 Zones Active`}
                        />
                        {/* Live Battery Position Marker */}
                        <div
                          className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_0_1.5px_#051F20]"
                          style={{ left: `calc(${socNow}% - 2px)` }}
                        />
                      </div>

                      <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] text-[#235347]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#B91C1C]/80 shrink-0" />
                          0–{resFloor}% Reserve
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#0B2B26] shrink-0" />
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

              {/* Right 4 Cols: Tightly Stacked Modes, Runtime Visual & Calibration (Zero Empty Gaps) */}
              <div className="lg:col-span-4 flex flex-col gap-2.5">
                {/* 1-Tap Smart Modes */}
                <div className={`${CARD} p-3.5`}>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#235347]" />
                      <h3 className="font-display text-[13px] font-bold text-[#051F20]">
                        {t('1-Tap Smart Modes', '1-Tap Smart Modes')}
                      </h3>
                    </div>
                    <span className="font-mono text-[9.5px] text-[#235347]/80">PRESETS</span>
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
                          disabled={busy !== null}
                          onClick={() => applySmartPreset(id)}
                          className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isActive
                              ? 'bg-[#0B2B26] border-[#0B2B26] text-[#DAF1DE]'
                              : 'bg-[#F2F8F4] border-[#DCE8E0] text-[#051F20] hover:bg-[#DAF1DE]/70'
                          }`}
                        >
                          <div>
                            <div className="font-display text-xs font-bold leading-tight">{title}</div>
                            <div className={`font-mono text-[10px] mt-0.5 ${isActive ? 'text-[#8EB69B]' : 'text-[#235347]'}`}>
                              {desc}
                            </div>
                          </div>
                          {isActive && (
                            <span className="rounded-md bg-[#235347] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#DAF1DE]">
                              ACTIVE
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Brownout Runtime Bonus with Visual Comparison Bars */}
                <div className="rounded-2xl bg-[#0B2B26] border border-[#163832] p-3.5 text-[#DAF1DE] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[13px] font-bold">
                      {t('Dagdag Tagal sa Brownout', 'Brownout Runtime Gain')}
                    </span>
                    <span className="rounded-md bg-[#235347] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#DAF1DE]">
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
                          <div className="h-2 w-full rounded-full bg-[#051F20] overflow-hidden">
                            <div className="h-full rounded-full bg-[#8EB69B]/55 transition-all" style={{ width: `${baseW}%` }} />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[10.5px] text-[#DAF1DE] mb-1">
                            <span>{t('Gamit ang SinagGrid', 'With SinagGrid Priority')}</span>
                            <strong className="font-mono text-[#DAF1DE]">{analytics.protectedRuntimeHrs} hrs</strong>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#051F20] overflow-hidden">
                            <div className="h-full rounded-full bg-[#DAF1DE] transition-all" style={{ width: `${protW}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Tightly Packed Utility & Battery Setup (No Stretched Gap!) */}
                <form onSubmit={saveMicrogridSettings} className={`${CARD} p-3.5 text-xs`}>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="font-display text-[13px] font-bold text-[#051F20]">
                      {t('Kuryente & Battery Setup', 'Utility & Battery Setup')}
                    </h3>
                    <span className="font-mono text-[9.5px] text-[#235347]/80">CALIBRATE</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-mono text-[10px] text-[#235347] mb-1">₱ / kWh</label>
                      <input
                        type="number"
                        step="0.10"
                        min="0"
                        required
                        value={settingsForm.utilityRatePhp}
                        onChange={(e) => setSettingsForm((s) => ({ ...s, utilityRatePhp: e.target.value }))}
                        className="w-full rounded-lg border border-[#8EB69B]/75 bg-[#F6FAF7] focus:bg-white focus:border-[#0B2B26] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#051F20]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-[#235347] mb-1">Batt (Wh)</label>
                      <input
                        type="number"
                        step="1"
                        min="5"
                        required
                        value={settingsForm.batteryCapacityWh}
                        onChange={(e) => setSettingsForm((s) => ({ ...s, batteryCapacityWh: e.target.value }))}
                        className="w-full rounded-lg border border-[#8EB69B]/75 bg-[#F6FAF7] focus:bg-white focus:border-[#0B2B26] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#051F20]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-[#235347] mb-1">Reserve %</label>
                      <input
                        type="number"
                        step="1"
                        min="5"
                        max="40"
                        required
                        value={settingsForm.reserveSocPct}
                        onChange={(e) => setSettingsForm((s) => ({ ...s, reserveSocPct: e.target.value }))}
                        className="w-full rounded-lg border border-[#8EB69B]/75 bg-[#F6FAF7] focus:bg-white focus:border-[#0B2B26] focus:outline-none px-2.5 py-1.5 font-mono text-xs font-semibold text-[#051F20]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy === 'settings'}
                    className="mt-2.5 w-full rounded-xl bg-[#0B2B26] hover:bg-[#163832] py-2 font-display text-xs font-semibold text-[#DAF1DE] cursor-pointer transition-colors"
                  >
                    {busy === 'settings' ? 'Saving...' : t('I-Save ang Settings', 'Save Settings')}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: WEATHER GUARD (LIVE PH TYPHOON INTELLIGENCE) ===================== */}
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

          {/* ===================== TAB 5: ENTERPRISE FLEET, PDF REPORTS & SECURITY ===================== */}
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

          {/* ===================== TAB 4: INSIGHTS & ALERTS (PLAIN LANGUAGE + ZERO SCROLL!) ===================== */}
          {tab === 'telemetry' && (
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              {/* Plain-Language Energy Verdict Strip (3 Easy-to-Read Cards) */}
              <section className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0">
                <div
                  className={`rounded-2xl border px-4 py-3 ${
                    statusVerdict.critical
                      ? 'border-red-300 bg-[#FEF2F2] text-[#051F20]'
                      : 'border-[#163832] bg-[#0B2B26] text-[#DAF1DE]'
                  }`}
                >
                  <p className={`text-[10px] font-mono uppercase ${statusVerdict.critical ? 'text-[#B91C1C]' : 'text-[#8EB69B]'}`}>
                    {t('Lagay ng Bahay Ngayon', 'Current System Verdict')}
                  </p>
                  <p className="text-sm font-bold mt-0.5">{statusVerdict.title}</p>
                  <p className={`text-[11px] mt-0.5 ${statusVerdict.critical ? 'text-[#7F1D1D]' : 'text-[#8EB69B]'}`}>
                    {statusVerdict.sub}
                  </p>
                </div>

                <div className={`${CARD} px-4 py-3`}>
                  <p className="text-[10px] font-mono uppercase text-[#235347]">
                    {t('Peak Solar vs. Average Gamit', 'Peak Solar vs. Avg Usage')}
                  </p>
                  <p className="text-sm font-bold font-mono text-[#051F20] mt-0.5">
                    {peakSolar.toFixed(2)}W <span className="font-sans text-xs font-normal text-[#235347]">peak</span> ·{' '}
                    {avgLoad.toFixed(2)}W <span className="font-sans text-xs font-normal text-[#235347]">avg</span>
                  </p>
                  <p className="text-[11px] text-[#235347]/80 mt-0.5">
                    {t(`Base sa huling ${history.length} readings ng ESP32`, `Calculated from latest ${history.length} ESP32 snapshots`)}
                  </p>
                </div>

                <div className={`${CARD} px-4 py-3`}>
                  <p className="text-[10px] font-mono uppercase text-[#235347]">
                    {t('Proteksyon Kapag Walang Wi-Fi', 'Offline Wi-Fi Safety (LittleFS)')}
                  </p>
                  <p className="text-sm font-bold font-mono text-[#051F20] mt-0.5">
                    {offlineSyncedCount} {t('recovered readings', 'recovered readings')}
                  </p>
                  <p className="text-[11px] text-[#235347]/80 mt-0.5">
                    {t('Walang nawawalang data kahit mag-brownout ang Wi-Fi', 'Zero data loss even when home Wi-Fi drops')}
                  </p>
                </div>
              </section>

              {/* Fixed Split Cockpit: Chart (Left 7) + Unified Notifications / ESP32 Sync (Right 5) */}
              <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-7 min-h-0">
                  <PowerChart history={history} lang={lang} />
                </div>

                <div className={`lg:col-span-5 ${CARD} overflow-hidden flex flex-col min-h-0`}>
                  <div className="px-4 py-3 border-b border-[#D4E6D9] flex items-center justify-between gap-2 shrink-0">
                    <div className="inline-flex rounded-lg bg-[#F4FAF5] border border-[#DCE8E0] p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setRightPanel('alerts')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          rightPanel === 'alerts' ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347]'
                        }`}
                      >
                        {t('Alerts', 'Alerts')} ({openAlerts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPanel('esp32')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          rightPanel === 'esp32' ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347]'
                        }`}
                      >
                        {t('ESP32 Sync', 'ESP32 Sync')}
                      </button>
                    </div>

                    {rightPanel === 'alerts' && openAlerts.length > 0 && (
                      <button
                        type="button"
                        disabled={busy === 'resolve-all'}
                        onClick={handleResolveAllAlerts}
                        className="rounded-lg border border-[#8EB69B]/75 bg-white hover:bg-[#F4FAF5] px-2.5 py-1 text-[10.5px] font-medium text-[#0B2B26] cursor-pointer"
                      >
                        {t('Clear All', 'Clear All')}
                      </button>
                    )}
                  </div>

                  {rightPanel === 'alerts' ? (
                    <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#EAF2EC]">
                      {alerts.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-1.5">
                          <ShieldCheck className="h-5 w-5 text-[#235347]" />
                          <p className="text-xs font-medium text-[#051F20]">
                            {t('Lahat ay maayos — walang problema sa bahay.', 'All systems healthy — no alerts.')}
                          </p>
                        </div>
                      ) : (
                        alerts.map((a) => (
                          <div
                            key={a.id}
                            className={`px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                              a.resolved ? 'bg-[#F6FAF7]/70 text-[#235347]/65' : 'bg-white text-[#051F20]'
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full shrink-0 ${
                                    a.resolved
                                      ? 'bg-[#8EB69B]'
                                      : a.severity === 'CRITICAL'
                                      ? 'bg-[#B91C1C]'
                                      : 'bg-[#235347]'
                                  }`}
                                />
                                <span className="font-mono text-[10px] font-bold text-[#0B2B26]">
                                  {humanAlertLabel(a.alert_type)}
                                </span>
                                <span className="font-mono text-[10px] text-[#235347]/70">
                                  {formatTimestamp(a.created_at)}
                                </span>
                              </div>
                              <p className="leading-snug text-[11.5px] pl-4">{a.message}</p>
                            </div>

                            {!a.resolved ? (
                              <button
                                type="button"
                                onClick={() => handleResolveAlert(a.id)}
                                className="shrink-0 rounded-md border border-[#DCE8E0] hover:bg-[#DAF1DE]/60 p-1 text-[#235347] cursor-pointer"
                                title="Mark as Read / Resolved"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <span className="shrink-0 font-mono text-[9.5px] text-[#8EB69B]">OK</span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                      <div className="rounded-xl border border-[#DCE8E0] divide-y divide-[#EAF2EC] font-mono text-[11px]">
                        <div className="px-3 py-2 flex justify-between">
                          <span className="text-[#235347]">DEVICE ID</span>
                          <span className="font-semibold text-[#051F20]">{device.deviceCode}</span>
                        </div>
                        <div className="px-3 py-2 flex justify-between">
                          <span className="text-[#235347]">SECURITY</span>
                          <span className="text-[#051F20]">SHA-256 Device Key</span>
                        </div>
                        <div className="px-3 py-2 flex justify-between">
                          <span className="text-[#235347]">STORAGE</span>
                          <span className="text-[#051F20]">Neon PostgreSQL 16</span>
                        </div>
                        <div className="px-3 py-2 flex justify-between">
                          <span className="text-[#235347]">OFFLINE LOG</span>
                          <span className="text-[#051F20]">ESP32 LittleFS Flash</span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-mono text-[10px] uppercase text-[#235347]">
                          {t('Mga Command Papuntang ESP32', 'Recent Cloud → ESP32 Commands')}
                        </p>
                        {recentCommands.length === 0 ? (
                          <p className="text-[11px] text-[#235347]/80">
                            {t('Wala pang remote command.', 'No remote commands yet.')}
                          </p>
                        ) : (
                          recentCommands.slice(0, 6).map((cmd) => (
                            <div
                              key={cmd.id}
                              className="rounded-lg border border-[#DCE8E0] bg-[#F6FAF7] px-3 py-1.5 flex items-center justify-between font-mono text-[10px]"
                            >
                              <span>{cmd.command_type}</span>
                              <span className="rounded bg-[#DAF1DE] px-1.5 py-0.5 text-[9px] font-semibold text-[#051F20]">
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
        </main>
      </div>

      {/* Hardware Pinout & API Modal */}
      {showHardwareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#051F20]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#8EB69B] bg-white overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B2B26] text-[#DAF1DE] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">ESP32 Hardware &amp; API Reference</h2>
                <p className="text-[11px] font-mono text-[#8EB69B]">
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

            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-xl border border-[#DCE8E0] divide-y divide-[#EAF2EC]">
                {PINOUT_ROWS.map(([part, pins]) => (
                  <div key={part} className="px-3.5 py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="font-semibold text-[#051F20]">{part}</span>
                    <span className="font-mono text-[11px] text-[#235347]">{pins}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#F6FAF7] border border-[#DCE8E0] p-3 font-mono text-[11px] text-[#0B2B26] space-y-1">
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
