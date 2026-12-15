import type {
  AuthUser,
  DashboardSnapshot,
  FleetResponse,
  WeatherIntelligenceReport,
} from './api';

const BOOT_CACHE_KEY = 'sinaggrid_instant_boot_v1';

export interface InstantBootCache {
  user: AuthUser;
  selectedDeviceCode: string;
  data: DashboardSnapshot | null;
  fleet: FleetResponse | null;
  weather: WeatherIntelligenceReport | null;
  savedAt: number;
}

export function readInstantBootCache(): InstantBootCache | null {
  try {
    const raw = localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InstantBootCache;
    if (!parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeInstantBootCache(partial: {
  user: AuthUser | null;
  selectedDeviceCode?: string;
  data?: DashboardSnapshot | null;
  fleet?: FleetResponse | null;
  weather?: WeatherIntelligenceReport | null;
}): void {
  try {
    if (!partial.user) {
      localStorage.removeItem(BOOT_CACHE_KEY);
      return;
    }
    const prev = readInstantBootCache();
    const sameUserAndWs =
      prev &&
      prev.user.id === partial.user.id &&
      prev.user.activeWorkspaceId === partial.user.activeWorkspaceId;

    const next: InstantBootCache = {
      user: partial.user,
      selectedDeviceCode:
        partial.selectedDeviceCode ?? (sameUserAndWs ? prev.selectedDeviceCode : ''),
      data: partial.data !== undefined ? partial.data : sameUserAndWs ? prev.data : null,
      fleet: partial.fleet !== undefined ? partial.fleet : sameUserAndWs ? prev.fleet : null,
      weather:
        partial.weather !== undefined ? partial.weather : sameUserAndWs ? prev.weather : null,
      savedAt: Date.now(),
    };
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function clearInstantBootCache(): void {
  try {
    localStorage.removeItem(BOOT_CACHE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Generates an immediate optimistic snapshot right after sign-in so the user NEVER stares
 * at a blank "LOADING TELEMETRY..." screen while the first /dashboard fetch completes!
 */
export function buildOptimisticSnapshot(user: AuthUser, deviceCode = 'SG-HOUSE-01'): DashboardSnapshot {
  const nowIso = new Date().toISOString();
  const code = deviceCode || 'SG-HOUSE-01';
  return {
    device: {
      id: 'optimistic-device',
      deviceCode: code,
      houseName: `${user.activeWorkspaceName}`,
      locationLabel: 'Syncing live telemetry...',
      cityId: 'tacloban',
      batteryCapacityWh: 1280,
      reserveSocPct: 15,
      utilityRatePhp: 12.5,
      totalSolarKwh: 1.48,
      firmwareVersion: '2.1.0-esp32',
      isOnline: true,
      lastSeenAt: nowIso,
    },
    latest: {
      id: 'opt-0',
      solarVoltageV: 18.2,
      solarCurrentA: 4.4,
      solarPowerW: 80.1,
      loadVoltageV: 12.6,
      loadCurrentA: 2.3,
      loadPowerW: 29.0,
      batteryVoltageV: 13.4,
      batterySocPct: 86,
      tempCelsius: 31.6,
      ldrLightPct: 88,
      operatingMode: 'SOLAR_SURPLUS',
      syncedFromOffline: false,
      recordedAt: nowIso,
    },
    analytics: {
      netPowerW: 51.1,
      remainingWh: 908.8,
      estimatedRuntimeHours: null,
      estimatedTimeToFullHours: 3.5,
      estimatedSavingsPhp: 18.5,
      unoptimizedRuntimeHrs: 9.2,
      protectedRuntimeHrs: 14.5,
      runtimeBonusPct: 58,
    },
    zones: [
      {
        id: 'opt-z1',
        channelNum: 0,
        zoneName: 'Tier 1 · Emergency Bus',
        applianceHint: 'Emergency Light & Wi-Fi (Always-ON)',
        priorityTier: 1,
        relayGpio: null,
        currentState: true,
        shedByAutomation: false,
        manualOverride: false,
        shedBelowSocPct: 15,
        restoreAboveSocPct: 25,
        estimatedWatts: 18,
      },
      {
        id: 'opt-z2',
        channelNum: 1,
        zoneName: 'Tier 2 · Essential Zone',
        applianceHint: 'Living Room / Fan (Relay 1 · GPIO 26)',
        priorityTier: 2,
        relayGpio: 26,
        currentState: true,
        shedByAutomation: false,
        manualOverride: false,
        shedBelowSocPct: 40,
        restoreAboveSocPct: 50,
        estimatedWatts: 45,
      },
      {
        id: 'opt-z3',
        channelNum: 2,
        zoneName: 'Tier 3 · Comfort Zone',
        applianceHint: 'Outdoor / Porch Light (Relay 2 · GPIO 27)',
        priorityTier: 3,
        relayGpio: 27,
        currentState: true,
        shedByAutomation: false,
        manualOverride: false,
        shedBelowSocPct: 65,
        restoreAboveSocPct: 75,
        estimatedWatts: 35,
      },
    ],
    history: [
      {
        id: 'opt-h1',
        solarVoltageV: 17.8,
        solarCurrentA: 3.9,
        solarPowerW: 69.4,
        loadVoltageV: 12.6,
        loadCurrentA: 2.2,
        loadPowerW: 27.7,
        batteryVoltageV: 13.3,
        batterySocPct: 82,
        tempCelsius: 31.2,
        ldrLightPct: 84,
        operatingMode: 'SOLAR_SURPLUS',
        syncedFromOffline: false,
        recordedAt: new Date(Date.now() - 15 * 60000).toISOString(),
      },
      {
        id: 'opt-h2',
        solarVoltageV: 18.2,
        solarCurrentA: 4.4,
        solarPowerW: 80.1,
        loadVoltageV: 12.6,
        loadCurrentA: 2.3,
        loadPowerW: 29.0,
        batteryVoltageV: 13.4,
        batterySocPct: 86,
        tempCelsius: 31.6,
        ldrLightPct: 88,
        operatingMode: 'SOLAR_SURPLUS',
        syncedFromOffline: false,
        recordedAt: nowIso,
      },
    ],
    alerts: [],
    recentCommands: [],
  };
}
