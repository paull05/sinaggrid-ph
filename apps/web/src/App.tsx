import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudLightning,
  CloudRain,
  Copy,
  Cpu,
  Download,
  Fingerprint,
  Flame,
  FlaskConical,
  FolderKanban,
  KeyRound,
  Lock,
  LogOut,
  Map as MapIcon,
  Menu,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Sun,
  Wifi,
  X,
} from 'lucide-react';
import { EnterpriseConsole } from './components/EnterpriseConsole';
import { GlassStage } from './components/GlassStage';
import { InstallAppModal } from './components/InstallAppModal';
import { LoginGate } from './components/LoginGate';
import { NotFoundPage } from './components/NotFoundPage';
import { PhilippineGridMap } from './components/PhilippineGridMap';
import { PowerChart } from './components/PowerChart';
import { SimulateLabModal } from './components/SimulateLabModal';
import { SystemGuideModal } from './components/SystemGuideModal';
import { SystemHealthModal } from './components/SystemHealthModal';
import { WeatherGuardPanel } from './components/WeatherGuardPanel';
import {
  ApiError,
  apiRequest,
  type AuthUser,
  type DashboardSnapshot,
  type FleetResponse,
  type LoadZone,
  type SimulationScenario,
  type StarterDevicePayload,
  type WeatherIntelligenceReport,
  type WorkspacePlanTier,
} from './lib/api';
import {
  buildOptimisticSnapshot,
  clearInstantBootCache,
  readInstantBootCache,
  writeInstantBootCache,
} from './lib/instantCache';
import { isPasskeySupported, registerPasskeyCredential } from './lib/passkey';
import { usePwaInstall } from './lib/pwa';

type ActiveTab = 'overview' | 'controls' | 'weather' | 'telemetry' | 'enterprise';
type RightPanelMode = 'alerts' | 'esp32';

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname || '/');
  const [initialCache] = useState(() => readInstantBootCache());
  const [user, setUser] = useState<AuthUser | null>(() => initialCache?.user ?? null);
  const manualAuthRef = React.useRef(false);
  const [selectedDeviceCode, setSelectedDeviceCode] = useState(
    () => initialCache?.selectedDeviceCode ?? ''
  );
  const [fleet, setFleet] = useState<FleetResponse | null>(() => initialCache?.fleet ?? null);

  const [lang, setLang] = useState<'fil' | 'en'>('en');
  const [tab, setTab] = useState<ActiveTab>('overview');
  const [rightPanel, setRightPanel] = useState<RightPanelMode>('alerts');
  const [showHardwareModal, setShowHardwareModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showSimLabModal, setShowSimLabModal] = useState(false);
  const [simMenuOpen, setSimMenuOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [timelapseActive, setTimelapseActive] = useState(false);
  const [timelapseStep, setTimelapseStep] = useState(0);
  const [sliderDrafts, setSliderDrafts] = useState<Record<number, number>>({});
  const [lastSyncedDevice, setLastSyncedDevice] = useState<string>('');
  const [showNewWorkspaceModal, setShowNewWorkspaceModal] = useState(false);
  const [newWorkspaceForm, setNewWorkspaceForm] = useState({
    name: '',
    description: '',
    cityId: 'tacloban',
    planTier: 'PRO_FLEET' as WorkspacePlanTier,
  });
  const [starterDeviceReveal, setStarterDeviceReveal] = useState<StarterDevicePayload | null>(null);
  const [copiedStarterKey, setCopiedStarterKey] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);

  const pwa = usePwaInstall();

  const [data, setData] = useState<DashboardSnapshot | null>(() =>
    initialCache?.data ??
    (initialCache?.user
      ? buildOptimisticSnapshot(initialCache.user, initialCache.selectedDeviceCode)
      : null)
  );
  const [weather, setWeather] = useState<WeatherIntelligenceReport | null>(
    () => initialCache?.weather ?? null
  );
  const [cityId, setCityId] = useState<string>(() => {
    try {
      return localStorage.getItem('sinaggrid_city_id') || 'tacloban';
    } catch {
      return 'tacloban';
    }
  });
  const [simulateTyphoon, setSimulateTyphoon] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSim, setActiveSim] = useState<SimulationScenario | null>('SUNNY_NOON');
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
      clearInstantBootCache();
      setUser(null);
      setData(null);
      return;
    }
    setToast(err instanceof Error ? err.message : 'Action failed.');
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (pathname === '/privacy' || pathname === '/terms') {
      window.location.replace(`${pathname}.html`);
    }
  }, [pathname]);

  useEffect(() => {
    apiRequest<{ user: AuthUser }>('/auth/me')
      .then((res) => {
        setUser(res.user);
        writeInstantBootCache({ user: res.user });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401 && !manualAuthRef.current) {
          clearInstantBootCache();
          setUser(null);
          setData(null);
        }
      });
  }, []);

  const loadFleet = async () => {
    try {
      const f = await apiRequest<FleetResponse>('/fleet');
      setFleet(f);
      if (user) writeInstantBootCache({ user, fleet: f });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearInstantBootCache();
        setUser(null);
      }
    }
  };

  const load = async (syncForm = false, deviceCode = selectedDeviceCode) => {
    try {
      const qs = deviceCode ? `?device=${encodeURIComponent(deviceCode)}` : '';
      const snap = await apiRequest<DashboardSnapshot>(`/dashboard${qs}`);
      setData(snap);
      const nextCode = snap.device.deviceCode;
      if (!deviceCode || deviceCode !== nextCode) {
        setSelectedDeviceCode(nextCode);
      }
      if (snap.device.cityId && lastSyncedDevice !== nextCode) {
        setLastSyncedDevice(nextCode);
        setCityId(snap.device.cityId);
        try {
          localStorage.setItem('sinaggrid_city_id', snap.device.cityId);
        } catch {
          // ignore
        }
        loadWeather(snap.device.cityId, simulateTyphoon);
      }
      if (user) {
        writeInstantBootCache({ user, selectedDeviceCode: nextCode, data: snap });
      }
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
        clearInstantBootCache();
        setUser(null);
        setData(null);
      } else if (err instanceof ApiError && err.status === 403 && deviceCode) {
        setSelectedDeviceCode('');
      }
    }
  };

  const loadWeather = async (city = cityId, sim = simulateTyphoon) => {
    try {
      const w = await apiRequest<WeatherIntelligenceReport>(
        `/weather?city=${encodeURIComponent(city)}&simulateTyphoon=${sim ? 'true' : 'false'}`
      );
      setWeather(w);
      if (user) writeInstantBootCache({ user, weather: w });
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
  }, [user?.id, user?.activeWorkspaceId, selectedDeviceCode]);

  const handleSelectSite = (deviceCode: string) => {
    setTimelapseActive(false);
    setSliderDrafts({});
    setSelectedDeviceCode(deviceCode);
    setSettingsLoaded(false);
    setToast(`Active node: ${deviceCode}`);
  };

  const handleSwitchWorkspace = async (workspaceId: string) => {
    setWorkspaceMenuOpen(false);
    if (!user || workspaceId === user.activeWorkspaceId) return;
    setBusy('switch-workspace');
    try {
      const res = await apiRequest<{ user: AuthUser }>(
        `/workspaces/${encodeURIComponent(workspaceId)}/switch`,
        { method: 'POST' }
      );
      setData(null);
      setFleet(null);
      setSelectedDeviceCode('');
      setSettingsLoaded(false);
      setUser(res.user);
      setToast(`Switched project: ${res.user.activeWorkspaceName}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newWorkspaceForm.name.trim();
    if (trimmedName.length < 2) {
      setToast('Project name must be at least 2 characters.');
      return;
    }
    setBusy('create-workspace');
    try {
      const res = await apiRequest<{
        user: AuthUser;
        workspaceId: string;
        slug: string;
        starterDevice: StarterDevicePayload;
      }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({
          ...newWorkspaceForm,
          name: trimmedName,
          description: newWorkspaceForm.description.trim(),
        }),
      });
      setShowNewWorkspaceModal(false);
      setNewWorkspaceForm({
        name: '',
        description: '',
        cityId: 'tacloban',
        planTier: 'PRO_FLEET',
      });
      setData(null);
      setFleet(null);
      setSelectedDeviceCode(res.starterDevice.deviceCode);
      setSettingsLoaded(false);
      setUser(res.user);
      setStarterDeviceReveal(res.starterDevice);
      setToast(`Project created: ${res.user.activeWorkspaceName}`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleInstallClick = async () => {
    if (pwa.canNativeInstall) {
      const outcome = await pwa.triggerNativeInstall();
      if (outcome === 'installed') {
        setToast('SinagGrid PH installed as an app!');
      } else if (outcome === 'manual') {
        setShowInstallModal(true);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  const handleSignOut = async () => {
    clearInstantBootCache();
    setUser(null);
    setData(null);
    setFleet(null);
    setSelectedDeviceCode('');
    setTab('overview');
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleLinkPasskey = async () => {
    setWorkspaceMenuOpen(false);
    setBusy('link-passkey');
    try {
      await registerPasskeyCredential();
      setToast('Biometric Passkey linked to this device!');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Passkey setup cancelled.');
    } finally {
      setBusy(null);
    }
  };

  const handleCityChange = (nextCity: string) => {
    setCityId(nextCity);
    try {
      localStorage.setItem('sinaggrid_city_id', nextCity);
    } catch {
      // ignore storage errors
    }
    loadWeather(nextCity, simulateTyphoon);
    if (canOperate && selectedDeviceCode) {
      apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({ cityId: nextCity }),
      }).catch(() => {
        // non-blocking sync
      });
    }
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
          ? t('Storm Reserve ACTIVE — synced to ESP32', 'Storm Reserve ACTIVE — synced to ESP32')
          : t('Weather policy synced to ESP32', 'Weather policy synced to ESP32')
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setSimMenuOpen(false);
      setWorkspaceMenuOpen(false);
      setMobileMenuOpen(false);
      setShowHardwareModal(false);
      setShowGuideModal(false);
      setShowSimLabModal(false);
      setShowNewWorkspaceModal(false);
      setShowInstallModal(false);
      setStarterDeviceReveal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!timelapseActive || !user || !selectedDeviceCode || !canOperate) return;
    const isLarge = (data?.device.batteryCapacityWh ?? 37) >= 500;
    const scale = isLarge ? 120 : 1;
    const steps = [
      { label: '09:00 Sunny Surplus (88%)', batterySocPct: 88, solarPowerW: 5.8 * scale, tempCelsius: 33.4, ldrLightPct: 92 },
      { label: '14:30 Storm Clouds · Porch Auto-OFF (58%)', batterySocPct: 58, solarPowerW: 1.5 * scale, tempCelsius: 31.8, ldrLightPct: 35 },
      { label: '18:00 Typhoon Brownout · Critical Mode (32%)', batterySocPct: 32, solarPowerW: 0.2 * scale, tempCelsius: 29.5, ldrLightPct: 10 },
      { label: '21:00 Hysteresis Hold Test (45% < 50%)', batterySocPct: 45, solarPowerW: 1.8 * scale, tempCelsius: 30.6, ldrLightPct: 45 },
      { label: '08:30 Morning Solar Recovery (78%)', batterySocPct: 78, solarPowerW: 5.2 * scale, tempCelsius: 32.8, ldrLightPct: 86 },
    ];
    let idx = 0;
    let cancelled = false;

    const runStep = async () => {
      if (cancelled) return;
      const step = steps[idx % steps.length];
      setTimelapseStep((idx % steps.length) + 1);
      try {
        await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/simulate-custom`, {
          method: 'POST',
          body: JSON.stringify({
            batterySocPct: step.batterySocPct,
            solarPowerW: Number(step.solarPowerW.toFixed(1)),
            tempCelsius: step.tempCelsius,
            ldrLightPct: step.ldrLightPct,
          }),
        });
        if (!cancelled) {
          await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
          setToast(`Cycle ${((idx % steps.length) + 1)}/5: ${step.label}`);
        }
      } catch (err) {
        if (!cancelled) {
          setTimelapseActive(false);
          handleApiError(err);
        }
      }
      idx += 1;
      if (!cancelled && idx >= steps.length) {
        setTimelapseActive(false);
        setToast('24h Defense Cycle complete!');
      }
    };

    runStep();
    const interval = setInterval(runStep, 3500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [timelapseActive, user?.id, selectedDeviceCode]);

  const applyCustomSimulation = async (values: {
    batterySocPct: number;
    solarPowerW: number;
    tempCelsius: number;
    ldrLightPct: number;
  }) => {
    if (!canOperate) {
      setToast('Read-Only Viewer Mode — Operator or Admin role required.');
      return;
    }
    setTimelapseActive(false);
    setBusy('custom-sim');
    try {
      await apiRequest(`/devices/${encodeURIComponent(selectedDeviceCode)}/simulate-custom`, {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await Promise.all([load(false, selectedDeviceCode), loadFleet()]);
      setToast(`Injected ${values.batterySocPct}% SoC · ${values.solarPowerW.toFixed(1)}W PV · ${values.tempCelsius.toFixed(1)}°C`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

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
      setToast(`${label} applied`);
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
      setToast(`${z.zoneName}: ${!z.currentState ? 'ON' : 'OFF'}`);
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
      setToast(`${z.zoneName}: Auto Mode restored`);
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
      setSliderDrafts((d) => {
        const next = { ...d };
        delete next[z.channelNum];
        return next;
      });
      await load(false, selectedDeviceCode);
      setToast(`${humanZoneTitle(z)}: shed below ${shedBelowSocPct}%`);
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
    const map = {
      normal: { t2: 40, t3: 65, msg: 'Normal Day (Balanced)' },
      typhoon: { t2: 55, t3: 80, msg: 'Typhoon Saver' },
      comfort: { t2: 25, t3: 45, msg: 'Max Comfort' },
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
      setSliderDrafts({});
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
      setToast('Calibration saved');
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleResolveAlert = async (id: string) => {
    if (!canOperate) return;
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
      setToast(`Cleared ${open.length} alert(s)`);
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
      return t('Laging protektado sa brownout', 'Always protected during grid outages');
    if (z.priorityTier === 2)
      return t('Relay 1 (GPIO 26) · Essential indoor bus', 'Relay 1 (GPIO 26) · Essential indoor bus');
    return t('Relay 2 (GPIO 27) · Comfort outdoor bus', 'Relay 2 (GPIO 27) · Comfort outdoor bus');
  };

  const humanAlertLabel = (alertType: string) => {
    const map: Record<string, string> = {
      BROWNOUT_LOW_BATTERY: 'BROWNOUT · LOW BATT',
      THERMAL_OVERHEAT: 'OVERHEAT WARNING',
      ECO_LOAD_SHED: 'AUTO-SAVER SHED',
      OFFLINE_BUFFER_SYNCED: 'OFFLINE SYNC OK',
      SOLAR_SHADING_FAULT: 'SOLAR SHADING',
      SYSTEM_READY: 'SYSTEM READY',
    };
    return map[alertType] ?? alertType.replace(/_/g, ' ');
  };

  const isKnownRoute =
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/privacy' ||
    pathname === '/terms';

  if (pathname === '/privacy' || pathname === '/terms') {
    return null;
  }

  if (!isKnownRoute) {
    return (
      <NotFoundPage
        pathname={pathname}
        onReturnHome={() => {
          window.history.replaceState({}, '', '/');
          setPathname('/');
        }}
      />
    );
  }

  if (!user) {
    return (
      <LoginGate
        onAuthenticated={(authenticatedUser, starterDevice, options) => {
          manualAuthRef.current = true;
          const nextCode = starterDevice?.deviceCode ?? '';
          const optimistic = buildOptimisticSnapshot(authenticatedUser, nextCode || 'SG-HOUSE-01');
          setSelectedDeviceCode(nextCode);
          setSettingsLoaded(false);
          setData(optimistic);
          setUser(authenticatedUser);
          writeInstantBootCache({
            user: authenticatedUser,
            selectedDeviceCode: nextCode,
            data: optimistic,
          });
          if (starterDevice) {
            setStarterDeviceReveal(starterDevice);
          }
          if (options?.launchDrill) {
            const targetCode = nextCode || 'SG-HOUSE-01';
            setSimulateTyphoon(true);
            setActiveSim('TYPHOON_BROWNOUT');
            apiRequest(`/devices/${encodeURIComponent(targetCode)}/simulate`, {
              method: 'POST',
              body: JSON.stringify({ scenario: 'TYPHOON_BROWNOUT' }),
            })
              .then(() => Promise.all([load(false, targetCode), loadFleet(), loadWeather(cityId, true)]))
              .then(() => {
                setToast('Typhoon Brownout Drill active — Tier 1 Emergency Bus preserved');
              })
              .catch(() => {
                // Non-blocking: user still enters the console cleanly
              });
          }
        }}
      />
    );
  }

  const activeData = data ?? buildOptimisticSnapshot(user, selectedDeviceCode || 'SG-HOUSE-01');
  const { device, latest, analytics, zones, history, alerts, recentCommands } = activeData;
  const openAlerts = alerts.filter((a) => !a.resolved);
  const activeZonesCount = zones.filter((z) => z.currentState).length;
  const peakSolar = history.length > 0 ? Math.max(...history.map((p) => p.solarPowerW)) : latest.solarPowerW;
  const avgLoad =
    history.length > 0 ? history.reduce((acc, p) => acc + p.loadPowerW, 0) / history.length : latest.loadPowerW;
  const offlineSyncedCount = history.filter((p) => p.syncedFromOffline).length;

  const statusVerdict =
    latest.operatingMode === 'THERMAL_PROTECT'
      ? { title: 'Battery Overheat Protect', sub: `${latest.tempCelsius.toFixed(1)}°C thermal guard`, critical: true }
      : latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? { title: 'Brownout Critical Saver', sub: 'Preserving Tier 1 Emergency Bus', critical: true }
      : latest.operatingMode === 'ECO_SHED'
      ? { title: 'Eco Load-Shed Active', sub: 'Porch auto-paused to save battery', critical: false }
      : { title: 'Solar Surplus Charging', sub: `+${Math.max(0, analytics.netPowerW).toFixed(1)}W net surplus`, critical: false };

  // Sparkline coordinates for the battery reserve trend card
  const sparkW = 320;
  const sparkH = 74;
  const sparkPts = history.slice(-14).map((p, i, arr) => {
    const x = 6 + (i / Math.max(1, arr.length - 1)) * (sparkW - 12);
    const y = sparkH - 10 - (Math.min(100, Math.max(0, p.batterySocPct)) / 100) * (sparkH - 20);
    return { x, y, soc: p.batterySocPct };
  });
  const sparkPath = sparkPts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const socInt = Math.floor(latest.batterySocPct);
  const socDec = Math.round((latest.batterySocPct - socInt) * 10);
  const socPctClamped = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));

  const tier2 = zones.find((z) => z.priorityTier === 2);
  const tier3 = zones.find((z) => z.priorityTier === 3);
  const activePreset: 'normal' | 'typhoon' | 'comfort' | 'custom' =
    tier2?.shedBelowSocPct === 40 && tier3?.shedBelowSocPct === 65
      ? 'normal'
      : tier2?.shedBelowSocPct === 55 && tier3?.shedBelowSocPct === 80
      ? 'typhoon'
      : tier2?.shedBelowSocPct === 25 && tier3?.shedBelowSocPct === 45
      ? 'comfort'
      : 'custom';

  const topTabs = [
    ['overview', t('Live Map', 'Live Map'), t('Mapa', 'Map'), MapIcon],
    ['controls', t('Kontrol sa Power', 'Power Control'), t('Power', 'Power'), Sliders],
    ['weather', t('Weather Guard', 'Weather Guard'), t('Panahon', 'Weather'), CloudLightning],
    ['telemetry', t('Analytics', 'Analytics'), t('Alerts', 'Alerts'), Activity],
    ['enterprise', t('Fleet & Security', 'Fleet & Security'), t('Fleet', 'Fleet'), Building2],
  ] as const;

  return (
    <div className="min-h-screen lg:h-[100dvh] overflow-x-hidden lg:overflow-hidden sg-canvas text-[#F2F5F4] flex flex-col">
      {/* ==================== TOP BAR (CLEAN NATIVE HEADER ON PHONE, HORIZONTAL NAV ON LAPTOP!) ==================== */}
      <header className="h-14 lg:h-13 shrink-0 sticky top-0 lg:static z-30 border-b border-white/[0.07] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 bg-[#090C0B]/95 backdrop-blur-md lg:backdrop-blur-none lg:bg-[#090C0B]">
        {/* Left: Minimal Diagonal Brand Mark + Desktop-Only Nav Pills */}
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="flex items-center gap-2 shrink-0 cursor-pointer min-w-0"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
              <path d="M4 15L11 8M7 18L17 8M13 18L20 11" stroke="#F2F5F4" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
            <div className="text-left leading-none min-w-0">
              <span className="font-display text-sm font-medium text-white tracking-[-0.02em] whitespace-nowrap">
                SinagGrid<span className="text-[#7C8883] ml-1 font-normal">PH</span>
              </span>
              <span className="lg:hidden block font-mono text-[9.5px] text-[#7C8883] mt-0.5 truncate max-w-[165px] sm:max-w-none">
                <span className="sm:hidden">{user.activeWorkspaceName} · </span>
                <span className="hidden sm:inline">{device.deviceCode} · </span>
                {socPctClamped}%
              </span>
            </div>
          </button>

          {/* Desktop Horizontal Nav (Hidden on Phones — Phones Use Fixed Native Bottom Tab Bar!) */}
          <nav className="hidden lg:flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.02] p-0.5">
            {topTabs.map(([key, label]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                    active
                      ? 'bg-white/[0.12] text-white font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-[#899690] hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />}
                  {label}
                  {key === 'weather' && weather?.assessment.riskLevel === 'STORM_ALERT' && (
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                  )}
                  {key === 'telemetry' && openAlerts.length > 0 && (
                    <span className="rounded-full bg-[#34D399]/15 px-1.5 py-0.5 font-mono text-[9.5px] text-[#34D399] leading-none">
                      {openAlerts.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Clean 2-Pill Cluster (Simulate Left, Account/Workspace Right) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Sleek Account & Workspace Profile Pill (Placed on Far Right via order-2) */}
          <div className="relative hidden sm:block order-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                setSimMenuOpen(false);
                setMobileMenuOpen(false);
                setWorkspaceMenuOpen((o) => !o);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.11] bg-[#111514] hover:border-white/25 hover:bg-white/[0.05] pl-1.5 pr-2.5 py-1 text-[11.5px] text-white transition-colors cursor-pointer max-w-[175px]"
              title={`${user.fullName} · ${user.activeWorkspaceName} (${device.deviceCode})`}
            >
              <span className="relative h-5.5 w-5.5 rounded-full bg-[#34D399]/15 border border-[#34D399]/35 flex items-center justify-center shrink-0 overflow-hidden font-display text-[10px] font-semibold text-[#34D399]">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  (user.fullName || user.email || 'S').trim().charAt(0).toUpperCase()
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#111514] ${
                    device.isOnline ? 'bg-[#34D399]' : 'bg-red-400'
                  }`}
                />
              </span>
              <span className="truncate font-medium text-[#E6ECE9]">
                {user.fullName.split(' ')[0] || user.activeWorkspaceName}
              </span>
              <ChevronDown className="h-3 w-3 text-[#7C8883] shrink-0" />
            </button>

            {workspaceMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setWorkspaceMenuOpen(false)} />
                <div className="fixed inset-x-3 top-15 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72 rounded-xl sg-card-elevated p-1.5 shadow-2xl z-40">
                  <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-white/[0.07] mb-1">
                    <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#7C8883]">
                      Your Projects ({user.workspaces.length})
                    </span>
                    <span className="font-mono text-[9px] text-[#5B6661] truncate max-w-[120px]">
                      {user.email}
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                    {user.workspaces.map((ws) => {
                      const active = ws.id === user.activeWorkspaceId;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => handleSwitchWorkspace(ws.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/[0.10] text-white'
                              : 'text-[#C8D1CD] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{ws.name}</div>
                            <div className="font-mono text-[9.5px] text-[#7C8883]">
                              {ws.deviceCount} node{ws.deviceCount === 1 ? '' : 's'} · {ws.role}
                            </div>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1 mt-1 border-t border-white/[0.07] space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceMenuOpen(false);
                        setShowNewWorkspaceModal(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#34D399] hover:bg-[#34D399]/10 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create New Project Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceMenuOpen(false);
                        setShowHardwareModal(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-[#C8D1CD] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 text-[#34D399]" />
                        Hardware Diagnostics
                      </span>
                      <span className="font-mono text-[10px] text-[#7C8883]">{device.deviceCode}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceMenuOpen(false);
                        setShowGuideModal(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#C8D1CD] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#34D399]" />
                      System Guide &amp; Docs
                    </button>
                    {!pwa.isInstalled && (
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceMenuOpen(false);
                          handleInstallClick();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#34D399] hover:bg-[#34D399]/10 transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Install App
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLang((l) => (l === 'en' ? 'fil' : 'en'))}
                      className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-[#C8D1CD] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <span>Language</span>
                      <span className="font-mono text-[10px] text-[#7C8883]">
                        {lang === 'en' ? 'English' : 'Filipino'}
                      </span>
                    </button>
                    {isPasskeySupported() && (
                      <button
                        type="button"
                        onClick={handleLinkPasskey}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#C8D1CD] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <Fingerprint className="h-3.5 w-3.5 text-[#34D399]" />
                        Link Biometric Passkey
                      </button>
                    )}
                    <div className="pt-1 mt-1 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceMenuOpen(false);
                          handleSignOut();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign out
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {canOperate ? (
            <div className="relative order-1">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMobileMenuOpen(false);
                  setSimMenuOpen((o) => !o);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] text-white transition-colors cursor-pointer ${
                  timelapseActive
                    ? 'border-[#34D399]/60 bg-[#34D399]/15'
                    : 'border-white/[0.10] bg-[#111514] hover:border-white/25'
                }`}
                title="Simulate hardware scenarios & telemetry"
              >
                <FlaskConical className={`h-3 w-3 ${timelapseActive ? 'text-[#34D399] animate-pulse' : 'text-[#34D399]'}`} />
                <span>{timelapseActive ? `${timelapseStep}/5` : 'Simulate'}</span>
                <ChevronDown className="h-3 w-3 text-[#7C8883]" />
              </button>

              {simMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setSimMenuOpen(false)} />
                  <div className="fixed inset-x-3 top-15 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-64 rounded-xl sg-card-elevated p-1.5 shadow-2xl z-40">
                    <div className="px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-wider text-[#7C8883]">
                      Hardware Simulation Presets
                    </div>
                    {(
                      [
                        ['SUNNY_NOON', 'Sunny 88% (Surplus)', Sun],
                        ['CLOUDY_AFTERNOON', 'Cloudy · Auto-Off Porch', CloudRain],
                        ['TYPHOON_BROWNOUT', 'Brownout 32% (Critical)', AlertTriangle],
                        ['THERMAL_OVERHEAT', 'Overheat 48°C Protect', Flame],
                        ['OFFLINE_BURST_SYNC', 'LittleFS Offline Sync', Wifi],
                      ] as const
                    ).map(([sc, lbl, Icon]) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          setTimelapseActive(false);
                          setSimMenuOpen(false);
                          triggerSim(sc, lbl);
                        }}
                        className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                          activeSim === sc
                            ? 'bg-white text-[#090C0B] font-medium'
                            : 'text-[#C8D1CD] hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{lbl}</span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-white/[0.07]" />
                    <button
                      type="button"
                      onClick={() => {
                        setSimMenuOpen(false);
                        setShowSimLabModal(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#34D399] hover:bg-[#34D399]/10 cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5 shrink-0" />
                      <span>Interactive Telemetry Lab...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSimMenuOpen(false);
                        if (timelapseActive) {
                          setTimelapseActive(false);
                          setToast('24h Defense Cycle paused');
                        } else {
                          setTimelapseActive(true);
                        }
                      }}
                      className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
                        timelapseActive
                          ? 'text-red-300 hover:bg-red-500/10'
                          : 'text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {timelapseActive ? (
                        <Square className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Play className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                      )}
                      <span>{timelapseActive ? 'Stop 24h Live Cycle' : 'Run 24h Defense Cycle'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 font-mono text-[10px] text-[#9AA8A2]">
              <Lock className="h-2.5 w-2.5" />
              READ-ONLY
            </span>
          )}

          {/* Compact Organized Mobile Menu (< sm): Projects, Diagnostics, Install, Language, Sign Out */}
          <div className="relative sm:hidden">
            <button
              type="button"
              onClick={() => {
                setWorkspaceMenuOpen(false);
                setSimMenuOpen(false);
                setMobileMenuOpen((o) => !o);
              }}
              aria-label="Open workspace and system menu"
              className="inline-flex items-center justify-center rounded-full border border-white/[0.10] bg-[#111514] p-1.5 text-[#C8D1CD] hover:text-white cursor-pointer"
            >
              <Menu className="h-3.5 w-3.5" />
            </button>

            {mobileMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMobileMenuOpen(false)} />
                <div className="fixed inset-x-3 top-15 rounded-2xl sg-card-elevated p-2 shadow-2xl z-40 space-y-2 text-xs max-h-[80dvh] overflow-y-auto">
                  {/* Section 1: Active Project Switcher */}
                  <div className="rounded-xl bg-[#090C0B] border border-white/[0.07] p-1.5">
                    <div className="px-2 py-1 flex items-center justify-between">
                      <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#7C8883]">
                        Projects ({user.workspaces.length})
                      </span>
                      <span className="font-mono text-[9px] text-[#5B6661] truncate max-w-[140px]">
                        {user.email}
                      </span>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {user.workspaces.map((ws) => {
                        const active = ws.id === user.activeWorkspaceId;
                        return (
                          <button
                            key={ws.id}
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              handleSwitchWorkspace(ws.id);
                            }}
                            className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left cursor-pointer ${
                              active ? 'bg-white/[0.10] text-white' : 'text-[#C8D1CD] hover:bg-white/[0.05]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{ws.name}</div>
                              <div className="font-mono text-[9.5px] text-[#7C8883]">
                                {ws.deviceCount} node{ws.deviceCount === 1 ? '' : 's'} · {ws.role}
                              </div>
                            </div>
                            {active && <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setShowNewWorkspaceModal(true);
                      }}
                      className="mt-1 w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#34D399] hover:bg-[#34D399]/10 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create New Project</span>
                    </button>
                  </div>

                  {/* Section 2: System & Account Actions */}
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setShowGuideModal(true);
                      }}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-white hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <BookOpen className="h-3.5 w-3.5 text-[#34D399]" />
                        <span>System Guide &amp; Papers</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#34D399]">PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setShowHardwareModal(true);
                      }}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-white hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 text-[#34D399]" />
                        <span>Diagnostics &amp; ESP32</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#7C8883]">{device.deviceCode}</span>
                    </button>
                    {isPasskeySupported() && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleLinkPasskey();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[#C8D1CD] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Fingerprint className="h-3.5 w-3.5 text-[#34D399]" />
                        <span>Link Biometric Passkey</span>
                      </button>
                    )}
                    {!pwa.isInstalled && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleInstallClick();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[#34D399] hover:bg-[#34D399]/10 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Install App</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLang((l) => (l === 'en' ? 'fil' : 'en'));
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-[#C8D1CD] hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span>Language</span>
                      <span className="font-mono text-[10px] text-white">{lang.toUpperCase()}</span>
                    </button>
                    <div className="border-t border-white/[0.07] my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleSignOut();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-300 hover:bg-red-500/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ==================== EDGE-TO-EDGE WORKSPACE STAGE (Viewport-Locked Zero-Scroll on Desktop!) ==================== */}
      <main
        key={tab}
        className="animate-stage-in flex-1 lg:min-h-0 lg:overflow-hidden px-3.5 pt-3.5 pb-24 lg:p-3 flex flex-col gap-3 lg:gap-2.5"
      >
        {timelapseActive && (
          <div className="rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 px-3.5 py-2 text-xs text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#34D399] animate-pulse" />
              <span className="font-medium">
                {t('24h Defense Cycle Simulation Running', '24h Defense Cycle Simulation Running')}
              </span>
              <span className="font-mono text-[10.5px] text-[#34D399]">Step {timelapseStep}/5</span>
            </div>
            <button
              type="button"
              onClick={() => setTimelapseActive(false)}
              className="rounded-lg border border-white/15 bg-[#090C0B] px-2.5 py-1 font-mono text-[10px] text-white hover:border-white/35 cursor-pointer"
            >
              Stop Cycle
            </button>
          </div>
        )}

        {/* Tab 1: Overview */}
        {tab === 'overview' && (
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3.5 lg:gap-3">
            {/* Mobile-first layout: map on top, summary controls below */}
            {/* LEFT CONTROL RAIL (4 COLS on Desktop) */}
            <div className="order-2 lg:order-1 lg:col-span-4 flex flex-col gap-3 lg:gap-2.5 min-h-0">
              {/* Row 1: 2 Clean Status Cards (Interactive Quick-Jump Cards) */}
              <div className="grid grid-cols-2 gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('controls')}
                  className="rounded-2xl sg-card px-4 py-3 lg:px-3.5 lg:py-2.5 flex items-center justify-between text-left cursor-pointer hover:-translate-y-0.5 active:scale-[0.99] group"
                >
                  <div>
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#34D399]/15 text-[#34D399] mb-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                    </span>
                    <div className="text-[11px] text-[#899690] group-hover:text-white transition-colors">
                      Active Zones
                    </div>
                  </div>
                  <div className="text-3xl font-light tracking-tight text-white tabular-nums">
                    {activeZonesCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('telemetry')}
                  className={`rounded-2xl sg-card px-4 py-3 lg:px-3.5 lg:py-2.5 flex items-center justify-between text-left cursor-pointer hover:-translate-y-0.5 active:scale-[0.99] group ${
                    openAlerts.length > 0 ? 'sg-card-alert' : ''
                  }`}
                >
                  <div>
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full mb-1.5 ${
                        openAlerts.length > 0 ? 'bg-red-500/20 text-red-400' : 'bg-white/[0.06] text-[#7C8883]'
                      }`}
                    >
                      <AlertTriangle className="h-2.5 w-2.5" />
                    </span>
                    <div className="text-[11px] text-[#899690] group-hover:text-white transition-colors">
                      Open Alerts
                    </div>
                  </div>
                  <div
                    className={`text-3xl font-light tracking-tight tabular-nums ${
                      openAlerts.length > 0 ? 'text-red-300' : 'text-white'
                    }`}
                  >
                    {openAlerts.length}
                  </div>
                </button>
              </div>

              {/* Row 3: Battery Reserve Trend */}
              <div className="rounded-2xl sg-card p-4 lg:p-3.5 flex-1 min-h-0 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#9AA8A2]">Operational Battery Reserve</span>
                      <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] text-[#899690]">
                        {latest.operatingMode.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline tabular-nums">
                      <span className="text-4xl font-light tracking-[-0.03em] text-white">{socInt}</span>
                      <span className="text-xl font-light text-[#7C8883]">.{socDec}%</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 font-mono text-[10px] text-[#7C8883]">
                      <span>Target: &gt;80%</span>
                      <span>·</span>
                      <span className="text-[#34D399]">
                        {analytics.estimatedRuntimeHours !== null
                          ? `${analytics.estimatedRuntimeHours}h left`
                          : analytics.estimatedTimeToFullHours !== null
                          ? `Full in ${analytics.estimatedTimeToFullHours}h`
                          : 'Charged'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTab('telemetry')}
                    className="rounded-lg p-1 text-[#7C8883] hover:text-white cursor-pointer"
                    title="Open Full Analytics"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Animated Precision Sparkline matching Reference #1 + Live Telemetry Beacon */}
                <div className="mt-2 flex-1 min-h-[56px] lg:min-h-0 flex items-center">
                  <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="w-full h-full max-h-[82px]" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="reserveAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={socPctClamped <= 35 ? '#EF4444' : '#34D399'} stopOpacity="0.22" />
                        <stop offset="100%" stopColor={socPctClamped <= 35 ? '#EF4444' : '#34D399'} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <line x1="0" y1={sparkH * 0.25} x2={sparkW} y2={sparkH * 0.25} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
                    <line x1="0" y1={sparkH * 0.6} x2={sparkW} y2={sparkH * 0.6} stroke="rgba(255,255,255,0.05)" strokeDasharray="3 4" />
                    {sparkPath && sparkPts.length > 1 && (
                      <>
                        <path
                          d={`${sparkPath} L ${sparkPts[sparkPts.length - 1].x.toFixed(1)} ${sparkH - 4} L ${sparkPts[0].x.toFixed(1)} ${sparkH - 4} Z`}
                          fill="url(#reserveAreaGrad)"
                        />
                        <path
                          d={sparkPath}
                          fill="none"
                          stroke={socPctClamped <= 35 ? '#FCA5A5' : 'rgba(255,255,255,0.85)'}
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                          className="animate-spark-draw"
                        />
                      </>
                    )}
                    {sparkPts.length > 0 && (() => {
                      const lastPt = sparkPts[sparkPts.length - 1];
                      const midPt = sparkPts[Math.floor(sparkPts.length / 2)];
                      const dotFill = socPctClamped <= 35 ? '#EF4444' : '#34D399';
                      return (
                        <g>
                          {midPt && <circle cx={midPt.x} cy={midPt.y} r="2.2" fill="rgba(255,255,255,0.85)" />}
                          <circle cx={lastPt.x} cy={lastPt.y} r="5.5" fill="none" stroke={dotFill} strokeWidth="1.2" className="animate-live-beacon" />
                          <circle cx={lastPt.x} cy={lastPt.y} r="3" fill="#FFFFFF" stroke={dotFill} strokeWidth="1.2" />
                        </g>
                      );
                    })()}
                  </svg>
                </div>

                <div className="flex justify-between font-mono text-[9.5px] text-[#5B6661] pt-1 border-t border-white/[0.05]">
                  <span>{history[0] ? formatTimestamp(history[0].recordedAt) : '--:--'}</span>
                  <span>{latest.solarPowerW.toFixed(1)}W Solar · {latest.loadPowerW.toFixed(1)}W Load</span>
                  <span>{formatTimestamp(latest.recordedAt)}</span>
                </div>
              </div>

              {/* Row 4: Relay Load Cards */}
              <div className="grid grid-cols-2 gap-2.5 lg:gap-2 shrink-0">
                {[tier2, tier3].map(
                  (z) =>
                    z && (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setTab('controls')}
                        className="rounded-2xl sg-card p-3.5 lg:p-3 text-left flex flex-col justify-between gap-2 cursor-pointer group"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <div className="text-xs font-medium text-white">
                              Relay {z.channelNum} · P{z.priorityTier}
                            </div>
                            <div className="font-mono text-[9.5px] text-[#7C8883]">GPIO {z.relayGpio}</div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#7C8883] group-hover:text-white transition-colors" />
                        </div>

                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span className={z.currentState ? 'text-[#34D399]' : 'text-red-400'}>
                            {z.currentState ? 'Online' : 'Auto-OFF'}
                          </span>
                          <span className="text-[#7C8883]">~{z.estimatedWatts.toFixed(1)}W</span>
                        </div>

                        <div>
                          <div className="relative h-1.5 w-full rounded-full bg-white/[0.08] overflow-visible">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                z.currentState ? 'bg-[#34D399]/80' : 'bg-red-500/75'
                              }`}
                              style={{ width: `${socPctClamped}%` }}
                            />
                            <span
                              className="absolute top-1/2 -translate-y-1/2 h-2.5 w-0.5 rounded-full bg-white/80"
                              style={{ left: `${z.shedBelowSocPct}%` }}
                              title={`Auto-OFF threshold: ${z.shedBelowSocPct}%`}
                            />
                          </div>
                          <div className="mt-1.5 flex justify-between font-mono text-[9px] text-[#6E7A74]">
                            <span>OFF &lt;{z.shedBelowSocPct}%</span>
                            <span>ON ≥{z.restoreAboveSocPct}%</span>
                          </div>
                        </div>
                      </button>
                    )
                )}
              </div>
            </div>

            {/* RIGHT STAGE (8 COLS on Desktop, Top Hero on Phone!) */}
            <div className="order-1 lg:order-2 lg:col-span-8 flex flex-col gap-3 lg:gap-2 min-h-0">
              {/* Top: Interactive Dotted-Matrix Philippine & Leyte Live Map */}
              <div className="flex-1 min-h-[360px] lg:min-h-0">
                <PhilippineGridMap
                  data={activeData}
                  weather={weather}
                  cityId={cityId}
                  lang={lang}
                  canOperate={canOperate}
                  onCityChange={handleCityChange}
                  onOpenControls={() => setTab('controls')}
                  onToggleZone={toggleZoneManual}
                />
              </div>

              {/* Bottom Telemetry Strip */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 lg:gap-2 shrink-0">
                {/* Left: Brownout Runtime Gain */}
                <div className="md:col-span-5 rounded-2xl sg-card px-4 py-3 lg:px-3.5 lg:py-2.5 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#9AA8A2]">Brownout Runtime Gain</span>
                    <button
                      type="button"
                      onClick={() => setTab('controls')}
                      className="text-[#7C8883] hover:text-white cursor-pointer"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-light tracking-tight text-white">
                      +{analytics.runtimeBonusPct}
                      <span className="text-base text-[#7C8883]">%</span>
                    </span>
                    <span className="text-[11px] text-[#7C8883]">
                      {analytics.unoptimizedRuntimeHrs}h → {analytics.protectedRuntimeHrs}h protected
                    </span>
                  </div>
                  {/* Runtime tick meter */}
                  <div className="flex items-center gap-[3px] h-3">
                    {Array.from({ length: 28 }).map((_, i) => {
                      const active = i < Math.round((socPctClamped / 100) * 28);
                      return (
                        <span
                          key={i}
                          className={`flex-1 rounded-full ${
                            active
                              ? i < 6
                                ? 'h-full bg-red-500/80'
                                : i < 14
                                ? 'h-2.5 bg-[#F59E0B]/80'
                                : 'h-full bg-[#34D399]'
                              : 'h-1.5 bg-white/[0.10]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Right: Unified 3-Column Hairline Summary Card */}
                <div className="md:col-span-7 rounded-2xl sg-card grid grid-cols-1 min-[400px]:grid-cols-3 divide-y min-[400px]:divide-y-0 min-[400px]:divide-x divide-white/[0.07]">
                  <div className="px-4 py-3 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8C9892]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                      <span>Protected</span>
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] text-[#6E7A75]">
                        Tier 1 · ~{(zones.find((z) => z.priorityTier === 1)?.estimatedWatts ?? 1.2).toFixed(1)}W
                      </div>
                      <div className="text-2xl font-light tracking-tight text-white mt-0.5">
                        ON<span className="text-xs text-[#7C8883] ml-1">Bus</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8C9892]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                      <span>Bill Saved</span>
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] text-[#6E7A75]">₱{device.utilityRatePhp}/kWh</div>
                      <div className="text-2xl font-light tracking-tight text-white mt-0.5 tabular-nums">
                        ₱{analytics.estimatedSavingsPhp.toFixed(0)}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8C9892]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                      <span>Harvest</span>
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] text-[#6E7A75]">Cumulative PV</div>
                      <div className="text-2xl font-light tracking-tight text-white mt-0.5 tabular-nums">
                        {device.totalSolarKwh.toFixed(2)}
                        <span className="text-xs text-[#7C8883] ml-0.5">kWh</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 2: POWER CONTROL ===================== */}
        {tab === 'controls' && (
          <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#040605] flex lg:items-center justify-center p-3 sm:p-5 lg:p-6">
            {/* Matching Sculpted Obsidian + Silver-Emerald + Warm Solar-Amber Silk Backdrop */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="absolute -top-[30%] -left-[16%] w-[115%] h-[55%] rounded-full blur-[64px] animate-ribbon-a opacity-80"
                style={{
                  background:
                    'linear-gradient(105deg, rgba(226, 242, 236, 0.22) 0%, rgba(110, 231, 183, 0.18) 32%, rgba(16, 48, 39, 0.10) 62%, transparent 90%)',
                }}
              />
              <div
                className="absolute top-[24%] left-[20%] w-[60%] h-[42%] rounded-full blur-[76px] animate-ribbon-b opacity-75"
                style={{
                  background:
                    'radial-gradient(ellipse 65% 50% at 50% 50%, rgba(245, 158, 11, 0.24) 0%, rgba(180, 83, 9, 0.12) 48%, transparent 78%)',
                }}
              />
              <div
                className="absolute -bottom-[28%] -right-[12%] w-[90%] h-[50%] rounded-full blur-[64px] animate-ribbon-a opacity-80"
                style={{
                  background:
                    'linear-gradient(125deg, transparent 15%, rgba(52, 211, 153, 0.16) 50%, rgba(226, 240, 236, 0.20) 78%, transparent 98%)',
                }}
              />
            </div>

            <div className="relative z-10 w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 lg:items-stretch animate-stage-in">
              {/* Left 8 Cols: Frosted Glass Relay Zones Panel + Battery Threshold Map */}
              <div
                className="lg:col-span-8 rounded-2xl border border-white/[0.14] bg-[#0B0F0E]/68 backdrop-blur-2xl flex flex-col justify-between overflow-hidden transition-colors duration-200 hover:border-white/[0.20]"
                style={{
                  boxShadow:
                    'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 24px 64px -20px rgba(0, 0, 0, 0.78)',
                }}
              >
                <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-white">
                      Power Control
                    </h2>
                    <p className="text-[11.5px] text-white/55 mt-0.5">
                      Priority relay zones &amp; automatic load-shedding thresholds.
                    </p>
                  </div>
                  <div className="flex items-center gap-5 font-mono text-xs">
                    <div className="text-right">
                      <span className="block text-[9px] uppercase text-[#7C8883]">Zones</span>
                      <span className="text-white">{activeZonesCount}/{zones.length}</span>
                    </div>
                    <div className="h-5 w-px bg-white/[0.10]" />
                    <div className="text-right">
                      <span className="block text-[9px] uppercase text-[#7C8883]">Load</span>
                      <span className="text-white">
                        {zones.filter((z) => z.currentState).reduce((s, z) => s + z.estimatedWatts, 0).toFixed(1)}W
                      </span>
                    </div>
                    <div className="h-5 w-px bg-white/[0.10]" />
                    <div className="text-right">
                      <span className="block text-[9px] uppercase text-[#7C8883]">Battery</span>
                      <span className="text-[#34D399]">{socPctClamped}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex-1 flex flex-col justify-center divide-y divide-white/[0.08]">
                {zones.map((z) => {
                  const draftShed = sliderDrafts[z.channelNum] ?? z.shedBelowSocPct;
                  const draftRestore = Math.min(95, draftShed + 10);
                  const isBelowCutoff = z.priorityTier > 1 && latest.batterySocPct < draftShed;
                  const isHystHold =
                    z.priorityTier > 1 &&
                    !z.currentState &&
                    z.shedByAutomation &&
                    !z.manualOverride &&
                    latest.tempCelsius < 46 &&
                    latest.batterySocPct >= z.shedBelowSocPct &&
                    latest.batterySocPct < z.restoreAboveSocPct;
                  const headroomPct = Math.max(0, Math.round(latest.batterySocPct - device.reserveSocPct));
                  return (
                    <div
                      key={z.id}
                      className="px-6 py-4.5 transition-colors duration-200 hover:bg-white/[0.025]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-semibold ${
                              z.priorityTier === 1
                                ? 'bg-white text-[#090C0B]'
                                : z.currentState
                                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/35'
                                : 'bg-[#090C0B] text-[#7C8883] border border-white/[0.08]'
                            }`}
                          >
                            P{z.priorityTier}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13.5px] font-medium text-white">{humanZoneTitle(z)}</span>
                              <span
                                className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                                  z.currentState
                                    ? 'bg-[#34D399]/15 text-[#34D399]'
                                    : 'bg-red-500/15 text-red-300'
                                }`}
                              >
                                {z.currentState
                                  ? 'ON'
                                  : isHystHold
                                  ? 'HYSTERESIS HOLD'
                                  : z.shedByAutomation
                                  ? 'AUTO OFF'
                                  : 'OFF'}
                              </span>
                              {z.manualOverride && canOperate && (
                                <button
                                  type="button"
                                  onClick={() => restoreZoneAuto(z)}
                                  className="inline-flex items-center gap-1 rounded border border-white/[0.12] bg-[#090C0B] hover:border-white/25 px-2 py-0.5 font-mono text-[10px] text-white cursor-pointer"
                                >
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  Restore auto
                                </button>
                              )}
                            </div>
                            <p className="text-[11px] text-[#7C8883] mt-0.5">{humanZoneDesc(z)}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="hidden sm:inline-block rounded-lg bg-[#090C0B] border border-white/[0.07] px-2 py-1 font-mono text-[10.5px] text-[#9AA8A2]">
                            ~{z.estimatedWatts.toFixed(1)}W
                          </span>

                          {z.priorityTier > 1 ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={z.currentState}
                              disabled={busy !== null || !canOperate}
                              onClick={() => toggleZoneManual(z)}
                              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 ${
                                z.currentState ? 'bg-[#34D399]' : 'bg-white/[0.12]'
                              }`}
                            >
                              <span
                                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-[#090C0B] transition-transform ${
                                  z.currentState ? 'translate-x-5.5' : 'translate-x-1 bg-white/75'
                                }`}
                              />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#090C0B] shrink-0">
                              <ShieldCheck className="h-3 w-3" />
                              PROTECTED
                            </span>
                          )}
                        </div>
                      </div>

                      {z.priorityTier === 1 ? (
                        <div className="mt-2.5 lg:mt-2 pt-2.5 lg:pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#7C8883]">
                            Critical bus · Reserve floor <span className="font-mono text-white">{device.reserveSocPct}%</span>
                          </span>
                          <span className="font-mono text-[10.5px] text-[#34D399]">+{headroomPct}% headroom</span>
                        </div>
                      ) : (
                        <div className="mt-2.5 lg:mt-2 pt-2.5 lg:pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7C8883]">
                            <span>
                              Off below <strong className="font-mono text-white">{draftShed}%</strong>
                            </span>
                            <span className="opacity-35">·</span>
                            <span className="font-mono text-[10.5px]">On ≥ {draftRestore}%</span>
                            {(isBelowCutoff || isHystHold) && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${
                                  isBelowCutoff
                                    ? 'bg-red-500/15 text-red-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {isBelowCutoff ? 'SHED ACTIVE' : 'HOLDING'}
                              </span>
                            )}
                          </div>

                          <div className="w-full sm:w-auto flex items-center gap-2.5">
                            <span className="font-mono text-[9.5px] text-[#5B6661]">20%</span>
                            <input
                              type="range"
                              min={20}
                              max={80}
                              step={5}
                              disabled={!canOperate}
                              value={draftShed}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setSliderDrafts((d) => ({ ...d, [z.channelNum]: val }));
                              }}
                              onMouseUp={() => {
                                const val = sliderDrafts[z.channelNum];
                                if (typeof val === 'number' && val !== z.shedBelowSocPct) {
                                  updateZoneShed(z, val);
                                }
                              }}
                              onTouchEnd={() => {
                                const val = sliderDrafts[z.channelNum];
                                if (typeof val === 'number' && val !== z.shedBelowSocPct) {
                                  updateZoneShed(z, val);
                                }
                              }}
                              onPointerUp={() => {
                                const val = sliderDrafts[z.channelNum];
                                if (typeof val === 'number' && val !== z.shedBelowSocPct) {
                                  updateZoneShed(z, val);
                                }
                              }}
                              onKeyUp={() => {
                                const val = sliderDrafts[z.channelNum];
                                if (typeof val === 'number' && val !== z.shedBelowSocPct) {
                                  updateZoneShed(z, val);
                                }
                              }}
                              onBlur={() => {
                                const val = sliderDrafts[z.channelNum];
                                if (typeof val === 'number' && val !== z.shedBelowSocPct) {
                                  updateZoneShed(z, val);
                                }
                              }}
                              className="sg-slider flex-1 sm:w-36"
                            />
                            <span className="font-mono text-[9.5px] text-[#5B6661]">80%</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Priority Shedding Battery Map */}
              {(() => {
                const t2Cut = tier2?.shedBelowSocPct ?? 40;
                const t3Cut = tier3?.shedBelowSocPct ?? 65;
                const resFloor = Math.round(device.reserveSocPct);
                return (
                  <div className="px-6 py-4 border-t border-white/[0.08] bg-black/25 text-xs shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-[12px] font-medium text-white/85">Battery Threshold Map</span>
                      <span className="font-mono text-[10.5px] text-[#34D399]">Now: {socPctClamped}% SoC</span>
                    </div>
                    <div className="relative h-2 w-full rounded-full overflow-hidden flex bg-[#090C0B] border border-white/[0.08]">
                      <div className="h-full bg-red-500/75 transition-all duration-500" style={{ width: `${resFloor}%` }} />
                      <div className="h-full bg-[#F59E0B]/70 transition-all duration-500" style={{ width: `${Math.max(0, t2Cut - resFloor)}%` }} />
                      <div className="h-full bg-white/30 transition-all duration-500" style={{ width: `${Math.max(0, t3Cut - t2Cut)}%` }} />
                      <div className="h-full bg-[#34D399]/80 transition-all duration-500" style={{ width: `${Math.max(0, 100 - t3Cut)}%` }} />
                      <div className="absolute top-0 bottom-0 w-1 bg-white transition-all duration-500" style={{ left: `calc(${socPctClamped}% - 2px)` }} />
                    </div>
                    <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] text-[#7C8883]">
                      <span>0–{resFloor}% Reserve</span>
                      <span>{resFloor}–{t2Cut}% Critical only</span>
                      <span>{t2Cut}–{t3Cut}% Essential + critical</span>
                      <span>{t3Cut}–100% All zones</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Right 4 Cols: Frosted Glass Control Rail (Equal Height & Flush Alignment!) */}
            <div
              className="lg:col-span-4 rounded-2xl border border-white/[0.14] bg-[#0B0F0E]/68 backdrop-blur-2xl flex flex-col justify-between divide-y divide-white/[0.08] overflow-hidden transition-colors duration-200 hover:border-white/[0.20]"
              style={{
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 24px 64px -20px rgba(0, 0, 0, 0.78)',
              }}
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#34D399]" />
                    <h3 className="text-xs font-medium text-white">Quick Modes</h3>
                  </div>
                  <span className="font-mono text-[9.5px] text-[#6E7A75]">PROFILES</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {(
                    [
                      ['normal', 'Normal', 'Porch 65% · Fan 40%'],
                      ['typhoon', 'Storm Reserve', 'Porch 80% · Fan 55%'],
                      ['comfort', 'Comfort', 'Porch 45% · Fan 25%'],
                    ] as const
                  ).map(([id, title, desc]) => {
                    const isActive = activePreset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={busy !== null || !canOperate}
                        onClick={() => applySmartPreset(id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:opacity-45 ${
                          isActive
                            ? 'border-[#34D399]/45 bg-[#34D399]/[0.09] text-white'
                            : 'bg-[#090C0B]/70 border-white/[0.07] text-[#C8D1CD] hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-medium leading-tight">{title}</div>
                          <div className={`font-mono text-[10px] mt-0.5 ${isActive ? 'text-[#9EDAC2]' : 'text-[#6E7A75]'}`}>
                            {desc}
                          </div>
                        </div>
                        {isActive && (
                          <span className="rounded bg-[#34D399]/20 px-1.5 py-0.5 font-mono text-[9px] text-[#34D399]">ACTIVE</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white">Runtime Impact</span>
                  <span className="rounded bg-[#34D399]/15 px-2 py-0.5 font-mono text-[10.5px] text-[#34D399]">
                    +{analytics.runtimeBonusPct}%
                  </span>
                </div>
                {(() => {
                  const maxHrs = Math.max(analytics.protectedRuntimeHrs, analytics.unoptimizedRuntimeHrs, 1);
                  const baseW = Math.max(12, Math.round((analytics.unoptimizedRuntimeHrs / maxHrs) * 100));
                  const protW = Math.max(12, Math.round((analytics.protectedRuntimeHrs / maxHrs) * 100));
                  return (
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex justify-between text-[10.5px] text-[#7C8883] mb-1">
                          <span>Standard load profile</span>
                          <span className="font-mono text-white">{analytics.unoptimizedRuntimeHrs} hrs</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div className="h-full rounded-full bg-white/35" style={{ width: `${baseW}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10.5px] text-white mb-1">
                          <span>Priority shedding</span>
                          <span className="font-mono text-[#34D399]">{analytics.protectedRuntimeHrs} hrs</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div className="h-full rounded-full bg-[#34D399]" style={{ width: `${protW}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <form onSubmit={saveMicrogridSettings} className="p-5 text-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-medium text-white">System Settings</h3>
                  <span className="font-mono text-[9.5px] text-[#6E7A75]">CONFIG</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] text-[#7C8883] mb-1">₱ / kWh</label>
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      required
                      disabled={!canOperate}
                      value={settingsForm.utilityRatePhp}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, utilityRatePhp: e.target.value }))}
                      className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] focus:border-white/30 focus:outline-none px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Batt (Wh)</label>
                    <input
                      type="number"
                      step="1"
                      min="5"
                      required
                      disabled={!canOperate}
                      value={settingsForm.batteryCapacityWh}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, batteryCapacityWh: e.target.value }))}
                      className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] focus:border-white/30 focus:outline-none px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#7C8883] mb-1">Reserve %</label>
                    <input
                      type="number"
                      step="1"
                      min="5"
                      max="40"
                      required
                      disabled={!canOperate}
                      value={settingsForm.reserveSocPct}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, reserveSocPct: e.target.value }))}
                      className="w-full rounded-lg border border-white/[0.09] bg-[#090C0B] focus:border-white/30 focus:outline-none px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'settings' || !canOperate}
                  className="mt-3 w-full rounded-lg bg-[#F4F6F5] hover:bg-white py-2 text-xs font-semibold text-[#070908] cursor-pointer transition-colors disabled:opacity-45"
                >
                  {busy === 'settings' ? 'Saving...' : 'Save Settings'}
                </button>
              </form>
            </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 3: WEATHER GUARD ===================== */}
        {tab === 'weather' && (
          <WeatherGuardPanel
            weather={weather}
            data={activeData}
            cityId={cityId}
            simulateTyphoon={simulateTyphoon}
            applying={busy === 'weather-policy'}
            lang={lang}
            onCityChange={handleCityChange}
            onToggleTyphoonSim={handleToggleTyphoonSim}
            onApplyPolicy={handleApplyWeatherPolicy}
          />
        )}

        {/* ===================== TAB 4: ANALYTICS & ALERTS ===================== */}
        {tab === 'telemetry' && (
          <GlassStage>
            <div className="flex-1 min-h-0 max-w-7xl w-full mx-auto flex flex-col gap-3.5 lg:gap-4">
              <section className="rounded-2xl sg-glass grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] shrink-0">
                <div
                  className={`px-5 py-3.5 ${
                    statusVerdict.critical ? 'bg-red-950/35 text-red-100' : 'text-white'
                  }`}
                >
                  <p className={`text-[10px] font-mono uppercase ${statusVerdict.critical ? 'text-red-400' : 'text-[#7C8883]'}`}>
                    Current System Verdict
                  </p>
                  <p className="text-sm font-medium mt-0.5">{statusVerdict.title}</p>
                  <p className="text-[11px] text-[#7C8883] mt-0.5">{statusVerdict.sub}</p>
                </div>

                <div className="px-5 py-3.5">
                  <p className="text-[10px] font-mono uppercase text-[#7C8883]">Peak Solar vs. Avg Load</p>
                  <p className="text-lg font-light font-mono text-white mt-0.5">
                    {peakSolar.toFixed(2)}W <span className="text-xs text-[#7C8883]">peak ·</span>{' '}
                    {avgLoad.toFixed(2)}W <span className="text-xs text-[#7C8883]">avg</span>
                  </p>
                </div>

                <div className="px-5 py-3.5">
                  <p className="text-[10px] font-mono uppercase text-[#7C8883]">Offline Wi-Fi Safety (LittleFS)</p>
                  <p className="text-lg font-light font-mono text-white mt-0.5">
                    {offlineSyncedCount} <span className="text-xs text-[#7C8883]">recovered readings</span>
                  </p>
                </div>
              </section>

              <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-4 lg:items-stretch">
                <div className="lg:col-span-7 min-h-0">
                  <PowerChart history={history} zones={zones} lang={lang} />
                </div>

                <div className="lg:col-span-5 rounded-2xl sg-glass overflow-hidden flex flex-col min-h-[280px] max-h-[420px] lg:max-h-none lg:min-h-0">
                <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
                  <div className="inline-flex rounded-lg bg-[#090C0B] border border-white/[0.08] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setRightPanel('alerts')}
                      className={`rounded-md px-2.5 py-1 cursor-pointer ${
                        rightPanel === 'alerts' ? 'bg-white text-[#090C0B] font-semibold' : 'text-[#7C8883]'
                      }`}
                    >
                      Alerts ({openAlerts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightPanel('esp32')}
                      className={`rounded-md px-2.5 py-1 cursor-pointer ${
                        rightPanel === 'esp32' ? 'bg-white text-[#090C0B] font-semibold' : 'text-[#7C8883]'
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
                      className="rounded-lg border border-white/[0.09] bg-[#090C0B] hover:border-white/25 px-2.5 py-1 text-[10.5px] text-white cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {rightPanel === 'alerts' ? (
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]">
                    {alerts.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-1.5">
                        <ShieldCheck className="h-5 w-5 text-[#34D399]" />
                        <p className="text-xs text-[#9AA8A2]">All systems nominal — no active alerts.</p>
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <div key={a.id} className={`px-4 py-3 text-xs flex items-start justify-between gap-3 ${a.resolved ? 'opacity-50' : ''}`}>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                  a.resolved ? 'bg-[#7C8883]' : a.severity === 'CRITICAL' ? 'bg-red-500' : 'bg-[#34D399]'
                                }`}
                              />
                              <span className="font-mono text-[10px] font-medium text-white">{humanAlertLabel(a.alert_type)}</span>
                              <span className="font-mono text-[10px] text-[#5B6661]">{formatTimestamp(a.created_at)}</span>
                            </div>
                            <p className="leading-snug text-[11.5px] text-[#9AA8A2] pl-3.5">{a.message}</p>
                          </div>

                          {!a.resolved && canOperate ? (
                            <button
                              type="button"
                              onClick={() => handleResolveAlert(a.id)}
                              className="shrink-0 rounded-md border border-white/[0.09] hover:border-white/25 p-1 text-[#9AA8A2] hover:text-white cursor-pointer"
                              title="Resolve"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span className="shrink-0 font-mono text-[9.5px] text-[#5B6661]">{a.resolved ? 'OK' : ''}</span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                    <div className="rounded-xl border border-white/[0.07] bg-[#090C0B] divide-y divide-white/[0.05] font-mono text-[11px]">
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#7C8883]">DEVICE ID</span>
                        <span className="text-white">{device.deviceCode}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#7C8883]">SECURITY</span>
                        <span className="text-white">SHA-256 Device Key</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#7C8883]">DATABASE</span>
                        <span className="text-white">Neon PostgreSQL 16</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between">
                        <span className="text-[#7C8883]">EDGE BUFFER</span>
                        <span className="text-white">ESP32 LittleFS Flash</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase text-[#7C8883]">Recent Cloud → ESP32 Commands</p>
                      {recentCommands.length === 0 ? (
                        <p className="text-[11px] text-[#5B6661]">No pending commands.</p>
                      ) : (
                        recentCommands.slice(0, 6).map((cmd) => (
                          <div
                            key={cmd.id}
                            className="rounded-lg border border-white/[0.07] bg-[#090C0B] px-3 py-1.5 flex items-center justify-between font-mono text-[10px]"
                          >
                            <span className="text-white">{cmd.command_type}</span>
                            <span className="rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[9px] text-[#34D399]">{cmd.status}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
                </div>
              </section>
            </div>
          </GlassStage>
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

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.10] bg-[#0B0F0E]/95 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {topTabs.map(([key, _fullLabel, shortLabel, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-colors cursor-pointer ${
                  active ? 'bg-white/[0.10] text-white' : 'text-[#7C8883]'
                }`}
              >
                <div className="relative">
                  <Icon className={`h-4.5 w-4.5 ${active ? 'text-[#34D399]' : ''}`} />
                  {key === 'weather' && weather?.assessment.riskLevel === 'STORM_ALERT' && (
                    <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-red-500" />
                  )}
                  {key === 'telemetry' && openAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-2 rounded-full bg-[#34D399] px-1 text-[8px] font-mono font-bold text-[#090C0B]">
                      {openAlerts.length}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] leading-none ${active ? 'font-semibold text-white' : 'font-medium'}`}>
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Create New Project / Workspace Modal */}
      {showNewWorkspaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl sg-card-elevated">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-white">Create New Project Workspace</h2>
                <p className="font-mono text-[10px] text-[#7C8883]">
                  ISOLATED FLEET, ESP32 KEYS, ALERTS &amp; TEAM ACCESS
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewWorkspaceModal(false)}
                className="text-[#7C8883] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWorkspace} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#7C8883] mb-1">
                  Project / Client Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={newWorkspaceForm.name}
                  onChange={(e) => setNewWorkspaceForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g., Ormoc Solar Farm · Phase 1"
                  className="w-full rounded-xl border border-white/[0.10] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2 text-xs text-white placeholder:text-[#5B6661]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#7C8883] mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={newWorkspaceForm.description}
                  onChange={(e) => setNewWorkspaceForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Barangay solar backup or commercial client microgrid"
                  className="w-full rounded-xl border border-white/[0.10] bg-[#090C0B] focus:border-[#34D399]/60 focus:outline-none px-3.5 py-2 text-xs text-white placeholder:text-[#5B6661]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#7C8883] mb-1">
                    Primary Region
                  </label>
                  <select
                    value={newWorkspaceForm.cityId}
                    onChange={(e) => setNewWorkspaceForm((f) => ({ ...f, cityId: e.target.value }))}
                    className="w-full rounded-xl border border-white/[0.10] bg-[#090C0B] px-3 py-2 text-xs text-white"
                  >
                    <option value="tacloban">Tacloban, Leyte</option>
                    <option value="ormoc">Ormoc, Leyte</option>
                    <option value="maasin">Maasin, Southern Leyte</option>
                    <option value="manila">Metro Manila</option>
                    <option value="cebu">Cebu City</option>
                    <option value="davao">Davao City</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#7C8883] mb-1">
                    Workspace Tier
                  </label>
                  <select
                    value={newWorkspaceForm.planTier}
                    onChange={(e) =>
                      setNewWorkspaceForm((f) => ({
                        ...f,
                        planTier: e.target.value as WorkspacePlanTier,
                      }))
                    }
                    className="w-full rounded-xl border border-white/[0.10] bg-[#090C0B] px-3 py-2 text-xs text-white"
                  >
                    <option value="STARTER">Starter (Home)</option>
                    <option value="PRO_FLEET">Pro Fleet (Multi-Site)</option>
                    <option value="ENTERPRISE">Enterprise (ESG)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewWorkspaceModal(false)}
                  className="rounded-xl border border-white/[0.10] px-3.5 py-2 text-xs text-[#9AA8A2] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'create-workspace'}
                  className="rounded-xl bg-white hover:bg-[#E6ECE9] px-4 py-2 text-xs font-semibold text-[#090C0B] cursor-pointer disabled:opacity-60"
                >
                  {busy === 'create-workspace' ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* One-Time ESP32 Starter API Key Modal (Shown After Account Registration or New Project Creation!) */}
      {starterDeviceReveal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl sg-card-elevated">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4 text-[#34D399]" />
                <div>
                  <h2 className="text-sm font-medium text-white">Project Ready · ESP32 Pairing Key</h2>
                  <p className="font-mono text-[10px] text-[#7C8883]">
                    {starterDeviceReveal.houseName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStarterDeviceReveal(null)}
                className="text-[#7C8883] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <p className="text-[#9AA8A2] leading-relaxed">
                Save these credentials now — only the SHA-256 hash is stored in PostgreSQL. Paste them into your ESP32 firmware to connect real hardware directly to this isolated project:
              </p>

              <div className="rounded-xl border border-[#34D399]/30 bg-[#090C0B] p-3.5 font-mono text-[11px] space-y-1.5 text-[#D4DFDA]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7C8883]">DEVICE CODE</span>
                  <span className="text-white font-semibold">{starterDeviceReveal.deviceCode}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7C8883]">API KEY</span>
                  <span className="text-[#34D399] break-all text-right">
                    {starterDeviceReveal.oneTimeApiKey}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3 font-mono text-[10.5px] text-[#9AA8A2] overflow-x-auto">
                <div>const char* DEVICE_CODE = &quot;{starterDeviceReveal.deviceCode}&quot;;</div>
                <div>const char* DEVICE_API_KEY = &quot;{starterDeviceReveal.oneTimeApiKey}&quot;;</div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `DEVICE_CODE=${starterDeviceReveal.deviceCode}\nDEVICE_API_KEY=${starterDeviceReveal.oneTimeApiKey}`
                      );
                      setCopiedStarterKey(true);
                      setTimeout(() => setCopiedStarterKey(false), 2000);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#090C0B] hover:border-white/30 px-3.5 py-2 text-xs text-white cursor-pointer"
                >
                  {copiedStarterKey ? (
                    <Check className="h-3.5 w-3.5 text-[#34D399]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedStarterKey ? 'Copied!' : 'Copy Credentials'}
                </button>
                <button
                  type="button"
                  onClick={() => setStarterDeviceReveal(null)}
                  className="rounded-xl bg-white hover:bg-[#E6ECE9] px-4 py-2 text-xs font-semibold text-[#090C0B] cursor-pointer"
                >
                  Open Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <InstallAppModal
        open={showInstallModal}
        isIos={pwa.isIos}
        canNativeInstall={pwa.canNativeInstall}
        onNativeInstall={async () => {
          const outcome = await pwa.triggerNativeInstall();
          if (outcome === 'installed') setToast('SinagGrid PH installed as an app!');
        }}
        onClose={() => setShowInstallModal(false)}
      />

      {/* Interactive Hardware Simulation Lab Modal */}
      <SimulateLabModal
        open={showSimLabModal}
        data={activeData}
        busy={busy === 'custom-sim'}
        timelapseActive={timelapseActive}
        lang={lang}
        onApplyCustom={applyCustomSimulation}
        onStartTimelapse={() => setTimelapseActive(true)}
        onStopTimelapse={() => setTimelapseActive(false)}
        onClose={() => setShowSimLabModal(false)}
      />

      {/* System Diagnostics & ESP32 Hardware Pinout Modal */}
      <SystemHealthModal
        open={showHardwareModal}
        user={user}
        data={activeData}
        weather={weather}
        onClose={() => setShowHardwareModal(false)}
      />

      {/* In-App System Guide, Architecture, Defense Flow & Printable Papers */}
      <SystemGuideModal
        open={showGuideModal}
        lang={lang}
        onClose={() => setShowGuideModal(false)}
      />

      {/* Floating Non-Shifting Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 inset-x-3 sm:inset-x-auto sm:right-4 lg:bottom-5 z-40 sm:max-w-sm rounded-xl border border-white/[0.14] bg-[#161B19]/95 backdrop-blur-md px-3.5 py-2 text-xs text-white shadow-2xl flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] shrink-0" />
            <span className="truncate">{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#7C8883] hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
