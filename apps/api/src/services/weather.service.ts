import { getDb } from '../db/client.js';
import { AppError } from '../middleware/errorHandler.js';

export interface PhilippineCity {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export const PHILIPPINE_CITIES: PhilippineCity[] = [
  { id: 'tacloban', name: 'Tacloban City, Leyte', region: 'Eastern Visayas (Region VIII)', lat: 11.2447, lon: 125.0038 },
  { id: 'ormoc', name: 'Ormoc City, Leyte', region: 'Eastern Visayas (Region VIII)', lat: 11.005, lon: 124.6075 },
  { id: 'baybay', name: 'Baybay City, Leyte', region: 'Eastern Visayas (Region VIII)', lat: 10.6785, lon: 124.8006 },
  { id: 'palo', name: 'Palo / Tanauan, Leyte', region: 'Eastern Visayas (Region VIII)', lat: 11.1575, lon: 124.9908 },
  { id: 'maasin', name: 'Maasin City, Southern Leyte', region: 'Eastern Visayas (Region VIII)', lat: 10.1335, lon: 124.8447 },
  { id: 'manila', name: 'Metro Manila', region: 'NCR', lat: 14.5995, lon: 120.9842 },
  { id: 'bulacan', name: 'Malolos, Bulacan', region: 'Central Luzon', lat: 14.8433, lon: 120.8114 },
  { id: 'cavite', name: 'Dasmariñas, Cavite', region: 'CALABARZON', lat: 14.3294, lon: 120.9367 },
  { id: 'cebu', name: 'Cebu City', region: 'Central Visayas', lat: 10.3157, lon: 123.8854 },
  { id: 'davao', name: 'Davao City', region: 'Davao Region', lat: 7.1907, lon: 125.4553 },
  { id: 'iloilo', name: 'Iloilo City', region: 'Western Visayas', lat: 10.7202, lon: 122.5621 },
  { id: 'baguio', name: 'Baguio City', region: 'CAR', lat: 16.4023, lon: 120.596 },
  { id: 'cdo', name: 'Cagayan de Oro', region: 'Northern Mindanao', lat: 8.4542, lon: 124.6319 },
];

export type WeatherRiskLevel = 'CLEAR_HARVEST' | 'CLOUDY_WATCH' | 'STORM_ALERT';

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
    riskLevel: WeatherRiskLevel;
    solarOutlook: 'EXCELLENT' | 'MODERATE' | 'POOR_RAINY' | 'TYPHOON_RISK';
    stormReserveRecommended: boolean;
    recommendedTier2ShedPct: number;
    recommendedTier3ShedPct: number;
    recommendedReservePct: number;
    adviceFil: string;
    adviceEn: string;
  };
}

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Overcast / Fog';
  if (code <= 57) return 'Light Drizzle';
  if (code <= 67) return 'Moderate to Heavy Rain';
  if (code <= 82) return 'Rain Showers';
  if (code >= 95) return 'Thunderstorm / Squall';
  return 'Tropical Cloud Cover';
}

export function assessWeatherPolicy(params: {
  peakRainProbPct: number;
  avgCloudCoverPct: number;
  windKmh: number;
  precipitationMm: number;
}) {
  const isStorm =
    params.peakRainProbPct >= 75 || params.windKmh >= 42 || params.precipitationMm >= 6;
  const isCloudy = !isStorm && (params.peakRainProbPct >= 45 || params.avgCloudCoverPct >= 70);

  if (isStorm) {
    return {
      riskLevel: 'STORM_ALERT' as WeatherRiskLevel,
      solarOutlook: 'TYPHOON_RISK' as const,
      stormReserveRecommended: true,
      recommendedTier2ShedPct: 55,
      recommendedTier3ShedPct: 80,
      recommendedReservePct: 25,
      adviceFil:
        'Mataas ang tsansa ng malakas na ulan o bagyo sa susunod na 12 oras. I-activate na ang Storm Reserve Mode para mas maagang makapag-ipon ng battery bago mag-brownout!',
      adviceEn:
        'High probability of heavy rain or tropical storm in the next 12 hours. Activate Storm Reserve Mode now to preserve maximum battery before a grid outage hits.',
    };
  }

  if (isCloudy) {
    return {
      riskLevel: 'CLOUDY_WATCH' as WeatherRiskLevel,
      solarOutlook: 'POOR_RAINY' as const,
      stormReserveRecommended: false,
      recommendedTier2ShedPct: 45,
      recommendedTier3ShedPct: 70,
      recommendedReservePct: 18,
      adviceFil:
        'Maulap o may posibleng pag-ulan ngayong araw — bahagyang hihina ang solar charging. Mainam ang bahagyang tipid threshold sa Porch Light (70%).',
      adviceEn:
        'Cloudy sky or scattered rain expected — solar harvest may dip. A slightly conservative Porch cutoff (70%) helps maintain full evening reserves.',
    };
  }

  return {
    riskLevel: 'CLEAR_HARVEST' as WeatherRiskLevel,
    solarOutlook: (params.avgCloudCoverPct <= 35 ? 'EXCELLENT' : 'MODERATE') as 'EXCELLENT' | 'MODERATE',
    stormReserveRecommended: false,
    recommendedTier2ShedPct: 40,
    recommendedTier3ShedPct: 65,
    recommendedReservePct: 15,
    adviceFil:
      'Maganda ang panahon para sa solar charging! Pwedeng manatili sa Normal Balanced Mode (Porch 65%, Sala/Fan 40%).',
    adviceEn:
      'Favorable Philippine sunlight window for solar harvesting. Normal Balanced Mode (Porch 65%, Living/Fan 40%) is optimal.',
  };
}

const weatherCache = new Map<string, { expiresAt: number; report: WeatherIntelligenceReport }>();

export function buildSimulatedTyphoonWeather(city: PhilippineCity): WeatherIntelligenceReport {
  const now = new Date();
  const hourly: HourlyWeatherPoint[] = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(now.getTime() + i * 3600_000);
    const hr = String(dt.getHours()).padStart(2, '0') + ':00';
    return {
      timeIso: dt.toISOString(),
      hourLabel: hr,
      rainProbPct: Math.min(98, 72 + Math.round(Math.sin(i / 2.2) * 18 + i)),
      cloudCoverPct: Math.min(100, 90 + (i % 10)),
      solarRadiationWm2: Math.max(25, Math.round(130 - i * 8)),
    };
  });

  const peakRainProbPct = Math.max(...hourly.map((h) => h.rainProbPct));
  const avgCloudCoverPct = Math.round(hourly.reduce((s, h) => s + h.cloudCoverPct, 0) / hourly.length);
  const peakSolarWm2 = Math.max(...hourly.map((h) => h.solarRadiationWm2));

  return {
    source: 'typhoon-simulation',
    city,
    fetchedAt: now.toISOString(),
    current: {
      tempC: 26.4,
      cloudCoverPct: 96,
      precipitationMm: 11.4,
      windKmh: 58.2,
      weatherLabel: 'Simulated Tropical Storm / Heavy Rain',
    },
    next12h: { peakRainProbPct, avgCloudCoverPct, peakSolarWm2, hourly },
    assessment: assessWeatherPolicy({
      peakRainProbPct,
      avgCloudCoverPct,
      windKmh: 58.2,
      precipitationMm: 11.4,
    }),
  };
}

export async function getPhilippineWeatherIntelligence(
  cityId = 'manila',
  simulateTyphoon = false
): Promise<WeatherIntelligenceReport> {
  const city = PHILIPPINE_CITIES.find((c) => c.id === cityId.toLowerCase()) ?? PHILIPPINE_CITIES[0];

  if (simulateTyphoon) {
    return buildSimulatedTyphoonWeather(city);
  }

  const cached = weatherCache.get(city.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.report;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=temperature_2m,cloud_cover,precipitation,wind_speed_10m,weather_code` +
    `&hourly=precipitation_probability,cloud_cover,shortwave_radiation` +
    `&forecast_days=2&timezone=Asia%2FManila`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        cloud_cover?: number;
        precipitation?: number;
        wind_speed_10m?: number;
        weather_code?: number;
        time?: string;
      };
      hourly?: {
        time?: string[];
        precipitation_probability?: number[];
        cloud_cover?: number[];
        shortwave_radiation?: number[];
      };
    };

    const cur = json.current ?? {};
    const times = json.hourly?.time ?? [];
    const rains = json.hourly?.precipitation_probability ?? [];
    const clouds = json.hourly?.cloud_cover ?? [];
    const rads = json.hourly?.shortwave_radiation ?? [];

    // Find current Manila hour index
    const currentPrefix = (cur.time ?? '').slice(0, 13);
    let startIdx = times.findIndex((t) => t.startsWith(currentPrefix));
    if (startIdx < 0) startIdx = 0;

    const hourly: HourlyWeatherPoint[] = [];
    for (let i = startIdx; i < Math.min(times.length, startIdx + 12); i++) {
      hourly.push({
        timeIso: times[i],
        hourLabel: times[i].slice(11, 16),
        rainProbPct: Number(rains[i] ?? 0),
        cloudCoverPct: Number(clouds[i] ?? 0),
        solarRadiationWm2: Math.round(Number(rads[i] ?? 0)),
      });
    }

    const peakRainProbPct = hourly.length ? Math.max(...hourly.map((h) => h.rainProbPct)) : 0;
    const avgCloudCoverPct = hourly.length
      ? Math.round(hourly.reduce((s, h) => s + h.cloudCoverPct, 0) / hourly.length)
      : Number(cur.cloud_cover ?? 40);
    const peakSolarWm2 = hourly.length ? Math.max(...hourly.map((h) => h.solarRadiationWm2)) : 500;

    const report: WeatherIntelligenceReport = {
      source: 'open-meteo-live',
      city,
      fetchedAt: new Date().toISOString(),
      current: {
        tempC: Number(cur.temperature_2m ?? 30),
        cloudCoverPct: Number(cur.cloud_cover ?? 40),
        precipitationMm: Number(cur.precipitation ?? 0),
        windKmh: Number(cur.wind_speed_10m ?? 10),
        weatherLabel: describeWmoCode(Number(cur.weather_code ?? 1)),
      },
      next12h: { peakRainProbPct, avgCloudCoverPct, peakSolarWm2, hourly },
      assessment: assessWeatherPolicy({
        peakRainProbPct,
        avgCloudCoverPct,
        windKmh: Number(cur.wind_speed_10m ?? 10),
        precipitationMm: Number(cur.precipitation ?? 0),
      }),
    };

    weatherCache.set(city.id, { expiresAt: Date.now() + 10 * 60_000, report });
    return report;
  } catch {
    // Graceful offline fallback (never crashes even if offline / sandboxed!)
    const now = new Date();
    const hourly: HourlyWeatherPoint[] = Array.from({ length: 12 }, (_, i) => {
      const dt = new Date(now.getTime() + i * 3600_000);
      return {
        timeIso: dt.toISOString(),
        hourLabel: String(dt.getHours()).padStart(2, '0') + ':00',
        rainProbPct: 25 + (i % 4) * 5,
        cloudCoverPct: 45,
        solarRadiationWm2: Math.max(50, Math.round(580 - Math.abs(i - 4) * 90)),
      };
    });
    return {
      source: 'offline-fallback',
      city,
      fetchedAt: now.toISOString(),
      current: {
        tempC: 30.5,
        cloudCoverPct: 45,
        precipitationMm: 0,
        windKmh: 12.0,
        weatherLabel: 'Partly Cloudy (Offline Fallback)',
      },
      next12h: { peakRainProbPct: 40, avgCloudCoverPct: 45, peakSolarWm2: 580, hourly },
      assessment: assessWeatherPolicy({
        peakRainProbPct: 40,
        avgCloudCoverPct: 45,
        windKmh: 12,
        precipitationMm: 0,
      }),
    };
  }
}

export async function applyWeatherPolicyToDevice(
  deviceCode: string,
  cityId = 'manila',
  simulateTyphoon = false
) {
  const weather = await getPhilippineWeatherIntelligence(cityId, simulateTyphoon);
  const a = weather.assessment;

  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query<{ id: string }>(
      'SELECT id FROM devices WHERE device_code = $1',
      [deviceCode]
    );
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found.');

    await tx.query('UPDATE devices SET reserve_soc_pct = $1 WHERE id = $2', [
      a.recommendedReservePct,
      dev.id,
    ]);

    // Update Tier 2 (channel 1) & Tier 3 (channel 2) thresholds proactively
    await tx.query(
      `UPDATE load_zones
       SET shed_below_soc_pct = $1, restore_above_soc_pct = $2, manual_override = FALSE, updated_at = NOW()
       WHERE device_id = $3 AND channel_num = 1`,
      [a.recommendedTier2ShedPct, Math.min(95, a.recommendedTier2ShedPct + 10), dev.id]
    );
    await tx.query(
      `UPDATE load_zones
       SET shed_below_soc_pct = $1, restore_above_soc_pct = $2, manual_override = FALSE, updated_at = NOW()
       WHERE device_id = $3 AND channel_num = 2`,
      [a.recommendedTier3ShedPct, Math.min(95, a.recommendedTier3ShedPct + 10), dev.id]
    );

    await tx.query(
      `INSERT INTO device_commands (device_id, command_type, payload, status)
       VALUES ($1, 'WEATHER_POLICY_SYNC', $2, 'PENDING')`,
      [
        dev.id,
        JSON.stringify({
          city: weather.city.name,
          riskLevel: a.riskLevel,
          tier2ShedBelow: a.recommendedTier2ShedPct,
          tier3ShedBelow: a.recommendedTier3ShedPct,
          reserveSocPct: a.recommendedReservePct,
        }),
      ]
    );

    const severity = a.riskLevel === 'STORM_ALERT' ? 'WARNING' : 'INFO';
    const alertType = a.riskLevel === 'STORM_ALERT' ? 'TYPHOON_RESERVE_ACTIVATED' : 'WEATHER_POLICY_APPLIED';
    await tx.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, $2, $3, $4, FALSE)`,
      [
        dev.id,
        alertType,
        severity,
        `[${weather.city.name} · ${a.riskLevel}] Proactive thresholds synced to ESP32: Porch <${a.recommendedTier3ShedPct}%, Living/Fan <${a.recommendedTier2ShedPct}%, Reserve ${a.recommendedReservePct}%.`,
      ]
    );

    await tx.query(
      `INSERT INTO audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ('weather-engine@sinaggrid.ph', 'WEATHER_POLICY_APPLIED', 'devices', $1, $2)`,
      [
        String(dev.id),
        JSON.stringify({ city: weather.city.id, simulateTyphoon, riskLevel: a.riskLevel }),
      ]
    );

    return { applied: true, weather };
  });
}
