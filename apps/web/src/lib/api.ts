export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export type OperatingMode =
  | 'SOLAR_SURPLUS'
  | 'BALANCED'
  | 'ECO_SHED'
  | 'BROWNOUT_CRITICAL'
  | 'THERMAL_PROTECT';

export type SimulationScenario =
  | 'SUNNY_NOON'
  | 'CLOUDY_AFTERNOON'
  | 'TYPHOON_BROWNOUT'
  | 'THERMAL_OVERHEAT'
  | 'OFFLINE_BURST_SYNC';

export interface TelemetryPoint {
  id: string;
  solarVoltageV: number;
  solarCurrentA: number;
  solarPowerW: number;
  loadVoltageV: number;
  loadCurrentA: number;
  loadPowerW: number;
  batteryVoltageV: number;
  batterySocPct: number;
  tempCelsius: number;
  ldrLightPct: number;
  operatingMode: OperatingMode;
  syncedFromOffline: boolean;
  recordedAt: string;
}

export interface LoadZone {
  id: string;
  channelNum: number;
  zoneName: string;
  applianceHint: string;
  priorityTier: 1 | 2 | 3;
  relayGpio: number | null;
  currentState: boolean;
  shedByAutomation: boolean;
  manualOverride: boolean;
  shedBelowSocPct: number;
  restoreAboveSocPct: number;
  estimatedWatts: number;
}

export interface AlertEvent {
  id: string;
  alert_type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
  resolved: boolean;
  created_at: string;
}

export interface DashboardSnapshot {
  device: {
    id: string;
    deviceCode: string;
    houseName: string;
    locationLabel: string;
    cityId?: string;
    batteryCapacityWh: number;
    reserveSocPct: number;
    utilityRatePhp: number;
    totalSolarKwh: number;
    firmwareVersion: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  };
  latest: TelemetryPoint;
  analytics: {
    netPowerW: number;
    remainingWh: number;
    estimatedRuntimeHours: number | null;
    estimatedTimeToFullHours: number | null;
    estimatedSavingsPhp: number;
    unoptimizedRuntimeHrs: number;
    protectedRuntimeHrs: number;
    runtimeBonusPct: number;
  };
  zones: LoadZone[];
  history: TelemetryPoint[];
  alerts: AlertEvent[];
  recentCommands: Array<{
    id: string;
    command_type: string;
    payload: unknown;
    status: string;
    created_at: string;
  }>;
}

export interface PhilippineCity {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export interface HourlyWeatherPoint {
  timeIso: string;
  hourLabel: string;
  rainProbPct: number;
  cloudCoverPct: number;
  solarRadiationWm2: number;
}

export interface WeatherIntelligenceReport {
  source: 'open-meteo-live' | 'typhoon-simulation' | 'offline-fallback';
  city: PhilippineCity;
  fetchedAt: string;
  current: {
    tempC: number;
    cloudCoverPct: number;
    precipitationMm: number;
    windKmh: number;
    weatherLabel: string;
  };
  next12h: {
    peakRainProbPct: number;
    avgCloudCoverPct: number;
    peakSolarWm2: number;
    hourly: HourlyWeatherPoint[];
  };
  assessment: {
    riskLevel: 'CLEAR_HARVEST' | 'CLOUDY_WATCH' | 'STORM_ALERT';
    solarOutlook: 'EXCELLENT' | 'MODERATE' | 'POOR_RAINY' | 'TYPHOON_RISK';
    stormReserveRecommended: boolean;
    recommendedTier2ShedPct: number;
    recommendedTier3ShedPct: number;
    recommendedReservePct: number;
    adviceFil: string;
    adviceEn: string;
  };
}

export type EnterpriseRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';
export type WorkspacePlanTier = 'STARTER' | 'PRO_FLEET' | 'ENTERPRISE';

export interface UserWorkspaceSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  planTier: WorkspacePlanTier;
  role: EnterpriseRole;
  deviceCount: number;
  createdAt: string;
}

export interface StarterDevicePayload {
  deviceCode: string;
  houseName: string;
  oneTimeApiKey: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: EnterpriseRole;
  organizationName: string;
  activeWorkspaceId: string;
  activeWorkspaceSlug: string;
  activeWorkspaceName: string;
  activeWorkspacePlan: WorkspacePlanTier;
  workspaces: UserWorkspaceSummary[];
  authProvider?: string;
  avatarUrl?: string | null;
  lastLoginAt: string | null;
}

export interface FleetSite {
  id: string;
  deviceCode: string;
  houseName: string;
  locationLabel: string;
  cityId: string;
  siteTier: 'RESIDENTIAL' | 'COMMERCIAL' | 'ENTERPRISE';
  batteryCapacityWh: number;
  reserveSocPct: number;
  utilityRatePhp: number;
  totalSolarKwh: number;
  estimatedSavingsPhp: number;
  co2AvoidedKg: number;
  firmwareVersion: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  latest: {
    solarPowerW: number;
    loadPowerW: number;
    batterySocPct: number;
    tempCelsius: number;
    operatingMode: OperatingMode;
    recordedAt: string;
  } | null;
  activeZones: number;
  totalZones: number;
  openAlerts: number;
}

export interface FleetResponse {
  sites: FleetSite[];
  totals: {
    totalSites: number;
    onlineSites: number;
    totalCapacityWh: number;
    totalSolarKwh: number;
    totalSavingsPhp: number;
    totalCo2AvoidedKg: number;
    totalOpenAlerts: number;
  };
}

export interface ProvisionedDeviceResult {
  deviceCode: string;
  houseName: string;
  siteTier: string;
  oneTimeApiKey: string;
  warning: string;
}

export interface TeamUser {
  id: string;
  email: string;
  fullName: string;
  role: EnterpriseRole;
  organizationName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: unknown;
  createdAt: string;
}

export interface ExecutiveReport {
  reportId: string;
  generatedAt: string;
  generatedBy: {
    fullName: string;
    email: string;
    role: EnterpriseRole;
    organization: string;
  };
  site: DashboardSnapshot['device'] & { cityId: string; siteTier: string };
  esgAndFinancial: {
    totalSolarKwh: number;
    utilityRatePhp: number;
    estimatedSavingsPhp: number;
    co2AvoidedKg: number;
    emissionFactorLabel: string;
    unoptimizedRuntimeHrs: number;
    protectedRuntimeHrs: number;
    runtimeBonusPct: number;
  };
  latestTelemetry: TelemetryPoint;
  zones: LoadZone[];
  weatherOutlook: {
    city: string;
    source: string;
    riskLevel: string;
    tempC: number;
    peakRainProbPct: number;
    peakSolarWm2: number;
    adviceEn: string;
  };
  recentAlerts: AlertEvent[];
  integritySha256: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      json?.error?.code ?? 'API_ERROR',
      json?.error?.message ?? `Request failed (${res.status})`
    );
  }
  return json.data as T;
}
