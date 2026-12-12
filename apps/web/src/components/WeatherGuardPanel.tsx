import React, { useState } from 'react';
import {
  CloudLightning,
  CloudRain,
  CloudSun,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wind,
} from 'lucide-react';
import type { DashboardSnapshot, WeatherIntelligenceReport } from '../lib/api';

interface Props {
  weather: WeatherIntelligenceReport | null;
  data: DashboardSnapshot;
  cityId: string;
  simulateTyphoon: boolean;
  applying: boolean;
  lang: 'fil' | 'en';
  onCityChange: (cityId: string) => void;
  onToggleTyphoonSim: (sim: boolean) => void;
  onApplyPolicy: () => void;
}

const CITIES = [
  ['tacloban', 'Tacloban City, Leyte (Region VIII)'],
  ['ormoc', 'Ormoc City, Leyte (Region VIII)'],
  ['maasin', 'Maasin City, Southern Leyte'],
  ['manila', 'Metro Manila (NCR)'],
  ['bulacan', 'Malolos, Bulacan'],
  ['cavite', 'Dasmariñas, Cavite'],
  ['cebu', 'Cebu City'],
  ['davao', 'Davao City'],
  ['iloilo', 'Iloilo City'],
  ['baguio', 'Baguio City'],
  ['cdo', 'Cagayan de Oro'],
] as const;

const CARD =
  'rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)]';

export function WeatherGuardPanel({
  weather,
  data,
  cityId,
  simulateTyphoon,
  applying,
  lang,
  onCityChange,
  onToggleTyphoonSim,
  onApplyPolicy,
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  if (!weather) {
    return (
      <div className={`flex-1 ${CARD} flex items-center justify-center text-xs font-mono text-[#235347]`}>
        FETCHING LIVE PHILIPPINE WEATHER (OPEN-METEO)...
      </div>
    );
  }

  const { current, next12h, assessment } = weather;
  const isStorm = assessment.riskLevel === 'STORM_ALERT';
  const isCloudy = assessment.riskLevel === 'CLOUDY_WATCH';

  const currentT2 = data.zones.find((z) => z.priorityTier === 2)?.shedBelowSocPct ?? 40;
  const currentT3 = data.zones.find((z) => z.priorityTier === 3)?.shedBelowSocPct ?? 65;
  const currentReserve = data.device.reserveSocPct;

  const alreadySynced =
    currentT2 === assessment.recommendedTier2ShedPct &&
    currentT3 === assessment.recommendedTier3ShedPct &&
    currentReserve === assessment.recommendedReservePct;

  const hovered = hoverIdx !== null ? next12h.hourly[hoverIdx] : null;
  const maxRad = Math.max(400, ...next12h.hourly.map((h) => h.solarRadiationWm2));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Top Compact Weather Location + Defense Typhoon Demo Switch */}
      <section className={`${CARD} px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#051F20]">
            <MapPin className="h-3.5 w-3.5 text-[#235347]" />
            {t('Lokasyon sa Pilipinas:', 'PH Location:')}
          </span>
          <select
            value={cityId}
            onChange={(e) => onCityChange(e.target.value)}
            className="rounded-lg border border-[#8EB69B]/80 bg-[#F6FAF7] px-2.5 py-1 text-xs font-semibold text-[#051F20] focus:border-[#0B2B26] focus:outline-none cursor-pointer"
          >
            {CITIES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>

          <span className="rounded-md bg-[#DAF1DE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#051F20]">
            {weather.source === 'open-meteo-live'
              ? 'LIVE OPEN-METEO API'
              : weather.source === 'typhoon-simulation'
              ? 'SIMULATED TYPHOON DEMO'
              : 'OFFLINE FALLBACK'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleTyphoonSim(!simulateTyphoon)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              simulateTyphoon
                ? 'bg-[#B91C1C] text-white'
                : 'border border-[#8EB69B]/80 bg-[#F6FAF7] text-[#051F20] hover:bg-[#DAF1DE]/70'
            }`}
          >
            <CloudLightning className="h-3.5 w-3.5" />
            {simulateTyphoon
              ? t('Balik sa Live Weather', 'Back to Live Weather')
              : t('Test Bagyo Forecast', 'Test Typhoon Forecast')}
          </button>

          <button
            type="button"
            disabled={applying}
            onClick={onApplyPolicy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2B26] hover:bg-[#163832] px-3.5 py-1.5 text-[11px] font-semibold text-[#DAF1DE] transition-colors cursor-pointer disabled:opacity-50"
          >
            {isStorm ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            {applying
              ? t('Ina-apply...', 'Applying...')
              : isStorm
              ? t('Activate Storm Reserve', 'Activate Storm Reserve')
              : t('Apply Weather Rules', 'Apply Weather Rules')}
          </button>
        </div>
      </section>

      {/* Main Fixed-Height Split Stage (Zero Scroll on Laptop!) */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Left 7 Cols: Clean 12-Hour Rain Probability + Solar Irradiance Chart */}
        <div className={`lg:col-span-7 ${CARD} overflow-hidden flex flex-col min-h-0`}>
          <div className="px-5 py-3 border-b border-[#D4E6D9] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-semibold text-[#051F20]">
                {t('Susunod na 12 Oras · Tsansa ng Ulan & Lakas ng Araw', 'Next 12 Hours · Rain Risk & Solar Strength')}
              </h2>
              <p className="text-[11px] text-[#235347]/80">
                {t(
                  'Mas mataas na bar = mataas ang ulan (hihina ang solar charging)',
                  'Taller rain bars indicate heavier rain risk and lower solar harvest'
                )}
              </p>
            </div>

            <div className="font-mono text-[10.5px] bg-[#F4FAF5] border border-[#DCE8E0] rounded-md px-2.5 py-1 text-[#051F20]">
              {hovered ? (
                <span>
                  {hovered.hourLabel} · Rain <strong>{hovered.rainProbPct}%</strong> · Sun{' '}
                  <strong>{hovered.solarRadiationWm2} W/m²</strong>
                </span>
              ) : (
                <span className="text-[#235347]">
                  Peak Rain <strong>{next12h.peakRainProbPct}%</strong> · Peak Sun{' '}
                  <strong>{next12h.peakSolarWm2} W/m²</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 p-5 flex flex-col justify-between gap-3">
            {/* Clean 12-Column Interactive Bar Chart */}
            <div className="flex-1 min-h-0 flex items-end justify-between gap-2 pt-4 pb-1 border-b border-[#D4E6D9]">
              {next12h.hourly.map((pt, idx) => {
                const rainH = Math.max(8, pt.rainProbPct);
                const sunPct = Math.round((pt.solarRadiationWm2 / maxRad) * 100);
                const highRain = pt.rainProbPct >= 70;
                const isHovered = hoverIdx === idx;
                return (
                  <div
                    key={pt.timeIso}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={() => setHoverIdx(idx)}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group"
                  >
                    <span
                      className={`font-mono text-[9.5px] font-semibold transition-opacity ${
                        isHovered || highRain ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                      } ${highRain ? 'text-[#B91C1C]' : 'text-[#235347]'}`}
                    >
                      {pt.rainProbPct}%
                    </span>

                    <div className="w-full flex-1 flex items-end justify-center gap-1 px-0.5">
                      {/* Rain Probability Bar */}
                      <div
                        className={`w-full max-w-[18px] rounded-t-md transition-all ${
                          highRain
                            ? 'bg-[#B91C1C]'
                            : pt.rainProbPct >= 45
                            ? 'bg-[#235347]'
                            : 'bg-[#8EB69B]'
                        } ${isHovered ? 'ring-2 ring-[#051F20]' : ''}`}
                        style={{ height: `${rainH}%` }}
                        title={`${pt.hourLabel}: ${pt.rainProbPct}% rain`}
                      />
                      {/* Solar Radiation Slim Companion Bar */}
                      <div
                        className="w-1.5 rounded-t bg-[#DAF1DE] border border-[#8EB69B]/70 transition-all"
                        style={{ height: `${Math.max(6, sunPct)}%` }}
                        title={`${pt.hourLabel}: ${pt.solarRadiationWm2} W/m² solar`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hour Labels */}
            <div className="flex items-center justify-between gap-2 text-center font-mono text-[9.5px] text-[#235347] shrink-0">
              {next12h.hourly.map((pt) => (
                <span key={pt.timeIso} className="flex-1 truncate">
                  {pt.hourLabel.slice(0, 2)}h
                </span>
              ))}
            </div>

            {/* Clean Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#235347] shrink-0">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#8EB69B]" />
                  {t('Ulan (<45%)', 'Low Rain')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#B91C1C]" />
                  {t('Bagyo / Malakas (≥70%)', 'Storm Risk (≥70%)')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2 rounded-xs bg-[#DAF1DE] border border-[#8EB69B]" />
                  {t('Lakas ng Araw (W/m²)', 'Solar (W/m²)')}
                </span>
              </div>
              <span className="font-mono text-[10px]">Timezone: Asia/Manila</span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Live Weather Verdict + Proactive Storm Reserve Plan */}
        <div className="lg:col-span-5 flex flex-col gap-3 min-h-0">
          {/* Weather Verdict Card */}
          <div
            className={`rounded-2xl border p-4 space-y-2.5 shrink-0 ${
              isStorm
                ? 'border-red-300 bg-[#FEF2F2] text-[#051F20]'
                : 'border-[#163832] bg-[#0B2B26] text-[#DAF1DE]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p
                  className={`font-mono text-[10px] uppercase tracking-wider ${
                    isStorm ? 'text-[#B91C1C] font-bold' : 'text-[#8EB69B]'
                  }`}
                >
                  {weather.city.name} · {current.weatherLabel}
                </p>
                <h3 className="text-base font-bold mt-0.5">
                  {isStorm
                    ? t('TYPHOON ALERT · Mag-ipon ng Battery!', 'TYPHOON ALERT · Pre-Charge Battery!')
                    : isCloudy
                    ? t('CLOUDY WATCH · Bahagyang Tipid', 'CLOUDY WATCH · Light Conservation')
                    : t('CLEAR HARVEST · Malakas ang Solar', 'CLEAR HARVEST · Strong Solar Window')}
                </h3>
              </div>
              {isStorm ? (
                <CloudRain className="h-6 w-6 text-[#B91C1C] shrink-0" />
              ) : isCloudy ? (
                <CloudSun className="h-6 w-6 text-[#8EB69B] shrink-0" />
              ) : (
                <Sun className="h-6 w-6 text-[#DAF1DE] shrink-0" />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
              <div
                className={`rounded-lg px-2.5 py-1.5 ${
                  isStorm ? 'bg-white border border-red-200' : 'bg-[#163832]'
                }`}
              >
                <span className={`block text-[9px] ${isStorm ? 'text-[#7F1D1D]' : 'text-[#8EB69B]'}`}>TEMP</span>
                <strong>{current.tempC.toFixed(1)}°C</strong>
              </div>
              <div
                className={`rounded-lg px-2.5 py-1.5 ${
                  isStorm ? 'bg-white border border-red-200' : 'bg-[#163832]'
                }`}
              >
                <span className={`block text-[9px] ${isStorm ? 'text-[#7F1D1D]' : 'text-[#8EB69B]'}`}>WIND</span>
                <strong className="inline-flex items-center gap-1">
                  <Wind className="h-3 w-3" />
                  {current.windKmh.toFixed(0)}kph
                </strong>
              </div>
              <div
                className={`rounded-lg px-2.5 py-1.5 ${
                  isStorm ? 'bg-white border border-red-200' : 'bg-[#163832]'
                }`}
              >
                <span className={`block text-[9px] ${isStorm ? 'text-[#7F1D1D]' : 'text-[#8EB69B]'}`}>CLOUDS</span>
                <strong>{current.cloudCoverPct}%</strong>
              </div>
            </div>

            <p className={`text-[11.5px] leading-relaxed ${isStorm ? 'text-[#7F1D1D]' : 'text-[#DAF1DE]/90'}`}>
              {lang === 'fil' ? assessment.adviceFil : assessment.adviceEn}
            </p>
          </div>

          {/* Proactive Before -> After Threshold Plan (Zero-Gap Dense Layout) */}
          <div className={`${CARD} p-4 flex-1 min-h-0 flex flex-col gap-3 text-xs`}>
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-[13px] font-bold text-[#051F20]">
                  {t('Awtomatikong Plano ng SinagGrid', 'Proactive Microgrid Adjustment')}
                </h3>
                <p className="text-[10.5px] text-[#235347]">
                  {t('Automated relay & reserve tuning para sa susunod na 12 oras', 'Automated relay & reserve tuning for the next 12 hours')}
                </p>
              </div>
              {alreadySynced ? (
                <span className="rounded-md bg-[#DAF1DE] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#051F20] shrink-0">
                  SYNCED
                </span>
              ) : (
                <span className="rounded-md bg-[#F2F8F4] border border-[#DCE8E0] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#235347] shrink-0">
                  READY TO APPLY
                </span>
              )}
            </div>

            <div className="divide-y divide-[#DCE8E0] rounded-xl border border-[#DCE8E0] bg-[#F2F8F4] font-mono text-[11px] shrink-0">
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#163832]">
                  {t('Porch Light Auto-Off (Tier 3)', 'Porch Auto-Off (Tier 3)')}
                </span>
                <span>
                  <span className="text-[#8EB69B]">{currentT3}%</span> →{' '}
                  <strong className="text-[#051F20]">{assessment.recommendedTier3ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#163832]">
                  {t('Sala / Fan Auto-Off (Tier 2)', 'Living/Fan Auto-Off (Tier 2)')}
                </span>
                <span>
                  <span className="text-[#8EB69B]">{currentT2}%</span> →{' '}
                  <strong className="text-[#051F20]">{assessment.recommendedTier2ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#163832]">
                  {t('Emergency Reserve Floor', 'Emergency Reserve Floor')}
                </span>
                <span>
                  <span className="text-[#8EB69B]">{currentReserve}%</span> →{' '}
                  <strong className="text-[#051F20]">{assessment.recommendedReservePct}%</strong>
                </span>
              </div>
            </div>

            {/* Live Solar Window + Storm Battery Readiness (Eliminates Empty Space with Real Telemetry!) */}
            {(() => {
              const strongSunHours = next12h.hourly.filter((h) => h.solarRadiationWm2 >= 250).length;
              const currentSoc = Math.round(data.latest.batterySocPct);
              const targetSoc = isStorm ? 85 : 70;
              const readinessPct = Math.min(100, Math.round((currentSoc / targetSoc) * 100));
              const isReady = currentSoc >= targetSoc;
              return (
                <div className="grid grid-cols-2 gap-2.5 shrink-0">
                  <div className="rounded-xl border border-[#DCE8E0] bg-[#F6FAF7] p-2.5">
                    <span className="block font-mono text-[9.5px] uppercase text-[#235347]">
                      {t('Solar Window (12h)', 'Solar Window (12h)')}
                    </span>
                    <div className="font-mono text-sm font-bold text-[#051F20] mt-0.5">
                      {strongSunHours} {t('oras malakas', 'peak hrs')}
                    </div>
                    <span className="block font-mono text-[10px] text-[#235347]/85">
                      Peak {next12h.peakSolarWm2} W/m²
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#DCE8E0] bg-[#F6FAF7] p-2.5">
                    <div className="flex items-center justify-between font-mono text-[9.5px] uppercase text-[#235347]">
                      <span>{t('Storm Readiness', 'Storm Readiness')}</span>
                      <strong className={isReady ? 'text-[#0B2B26]' : 'text-[#B91C1C]'}>
                        {currentSoc}%/{targetSoc}%
                      </strong>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#DCE8E0] overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isReady ? 'bg-[#0B2B26]' : 'bg-[#B91C1C]'
                        }`}
                        style={{ width: `${readinessPct}%` }}
                      />
                    </div>
                    <span className="block font-mono text-[10px] text-[#235347]/85 mt-1">
                      {isReady
                        ? t('Handa sa brownout', 'Brownout ready')
                        : t('Kailangan mag-ipon', 'Pre-charge needed')}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="mt-auto rounded-xl bg-[#051F20] px-3 py-2 font-mono text-[10px] text-[#8EB69B] flex items-center justify-between gap-2">
              <span className="truncate">
                {t(
                  'ESP32 Sync: PostgreSQL rules + Weather Alert + Command Queue',
                  'ESP32 Sync: PostgreSQL rules + Weather Alert + Command Queue'
                )}
              </span>
              <span className="text-[#DAF1DE] font-bold shrink-0">{data.device.deviceCode}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
