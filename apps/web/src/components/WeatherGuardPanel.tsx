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
      <div className="flex-1 rounded-2xl sg-glass flex items-center justify-center text-xs font-mono text-[#8EB69B]">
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
      {/* Top Floating Weather Command Strip */}
      <section className="rounded-2xl sg-glass px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8EB69B]">
            <MapPin className="h-3.5 w-3.5 text-[#DAF1DE]" />
            {t('Lokasyon:', 'PH Location:')}
          </span>
          <select
            value={cityId}
            onChange={(e) => onCityChange(e.target.value)}
            className="rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/85 px-3 py-1.5 text-xs font-semibold text-[#DAF1DE] focus:border-[#DAF1DE] focus:outline-none cursor-pointer"
          >
            {CITIES.map(([id, label]) => (
              <option key={id} value={id} className="bg-[#051F20] text-[#DAF1DE]">
                {label}
              </option>
            ))}
          </select>

          <span className="rounded-lg bg-[#DAF1DE]/15 border border-[#DAF1DE]/30 px-2.5 py-1 font-mono text-[10px] font-bold text-[#DAF1DE]">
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
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
              simulateTyphoon
                ? 'bg-red-500 text-white shadow-[0_0_18px_rgba(239,68,68,0.4)]'
                : 'border border-[#8EB69B]/30 bg-[#051F20]/75 text-[#DAF1DE] hover:bg-[#163832]'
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#DAF1DE] hover:bg-white px-3.5 py-1.5 font-display text-[11.5px] font-bold text-[#051F20] transition-all cursor-pointer disabled:opacity-50"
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

      {/* Main Split Stage */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Left 7 Cols: Luminous 12-Hour Interactive Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl sg-glass overflow-hidden flex flex-col min-h-0">
          <div className="px-5 py-3 border-b border-[#8EB69B]/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-display text-sm font-bold text-[#DAF1DE]">
                {t('Susunod na 12 Oras · Tsansa ng Ulan & Lakas ng Araw', 'Next 12 Hours · Rain Risk & Solar Strength')}
              </h2>
              <p className="text-[11px] text-[#8EB69B]">
                {t(
                  'Mas mataas na bar = mataas ang ulan (hihina ang solar charging)',
                  'Taller rain bars indicate heavier rain risk and lower solar harvest'
                )}
              </p>
            </div>

            <div className="font-mono text-[10.5px] bg-[#051F20]/80 border border-[#8EB69B]/20 rounded-lg px-2.5 py-1 text-[#DAF1DE]">
              {hovered ? (
                <span>
                  {hovered.hourLabel} · Rain <strong>{hovered.rainProbPct}%</strong> · Sun{' '}
                  <strong>{hovered.solarRadiationWm2} W/m²</strong>
                </span>
              ) : (
                <span className="text-[#8EB69B]">
                  Peak Rain <strong className="text-[#DAF1DE]">{next12h.peakRainProbPct}%</strong> · Peak Sun{' '}
                  <strong className="text-[#DAF1DE]">{next12h.peakSolarWm2} W/m²</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 p-5 flex flex-col justify-between gap-3">
            <div className="flex-1 min-h-0 flex items-end justify-between gap-2 pt-4 pb-1 border-b border-[#8EB69B]/15">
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
                      } ${highRain ? 'text-red-300' : 'text-[#8EB69B]'}`}
                    >
                      {pt.rainProbPct}%
                    </span>

                    <div className="w-full flex-1 flex items-end justify-center gap-1 px-0.5">
                      <div
                        className={`w-full max-w-[18px] rounded-t-md transition-all duration-300 ${
                          highRain
                            ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.45)]'
                            : pt.rainProbPct >= 45
                            ? 'bg-[#8EB69B]'
                            : 'bg-[#235347] border-t border-[#8EB69B]/50'
                        } ${isHovered ? 'ring-2 ring-[#DAF1DE]' : ''}`}
                        style={{ height: `${rainH}%` }}
                        title={`${pt.hourLabel}: ${pt.rainProbPct}% rain`}
                      />
                      <div
                        className="w-1.5 rounded-t bg-[#DAF1DE]/80 transition-all duration-300"
                        style={{ height: `${Math.max(6, sunPct)}%` }}
                        title={`${pt.hourLabel}: ${pt.solarRadiationWm2} W/m² solar`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-center font-mono text-[9.5px] text-[#8EB69B] shrink-0">
              {next12h.hourly.map((pt) => (
                <span key={pt.timeIso} className="flex-1 truncate">
                  {pt.hourLabel.slice(0, 2)}h
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8EB69B] shrink-0">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#235347] border border-[#8EB69B]/50" />
                  {t('Ulan (<45%)', 'Low Rain')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-500" />
                  {t('Bagyo / Malakas (≥70%)', 'Storm Risk (≥70%)')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2 rounded-xs bg-[#DAF1DE]" />
                  {t('Lakas ng Araw (W/m²)', 'Solar (W/m²)')}
                </span>
              </div>
              <span className="font-mono text-[10px]">Timezone: Asia/Manila</span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Weather Verdict + Proactive Microgrid Adjustment */}
        <div className="lg:col-span-5 flex flex-col gap-3 min-h-0">
          {/* Weather Verdict Hero Card */}
          <div
            className={`rounded-2xl p-4 space-y-2.5 shrink-0 transition-all ${
              isStorm
                ? 'bg-red-950/55 border border-red-400/50 text-red-100 backdrop-blur-xl shadow-[0_0_28px_rgba(239,68,68,0.18)]'
                : 'sg-glass-accent text-[#DAF1DE]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p
                  className={`font-mono text-[10px] uppercase tracking-wider ${
                    isStorm ? 'text-red-300 font-bold' : 'text-[#8EB69B]'
                  }`}
                >
                  {weather.city.name} · {current.weatherLabel}
                </p>
                <h3 className="font-display text-base font-bold mt-0.5">
                  {isStorm
                    ? t('TYPHOON ALERT · Mag-ipon ng Battery!', 'TYPHOON ALERT · Pre-Charge Battery!')
                    : isCloudy
                    ? t('CLOUDY WATCH · Bahagyang Tipid', 'CLOUDY WATCH · Light Conservation')
                    : t('CLEAR HARVEST · Malakas ang Solar', 'CLEAR HARVEST · Strong Solar Window')}
                </h3>
              </div>
              {isStorm ? (
                <CloudRain className="h-6 w-6 text-red-300 shrink-0 animate-pulse" />
              ) : isCloudy ? (
                <CloudSun className="h-6 w-6 text-[#8EB69B] shrink-0" />
              ) : (
                <Sun className="h-6 w-6 text-[#DAF1DE] shrink-0" />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
              <div className="rounded-xl px-2.5 py-1.5 bg-[#051F20]/65 border border-[#8EB69B]/20">
                <span className="block text-[9px] text-[#8EB69B]">TEMP</span>
                <strong className="text-[#DAF1DE]">{current.tempC.toFixed(1)}°C</strong>
              </div>
              <div className="rounded-xl px-2.5 py-1.5 bg-[#051F20]/65 border border-[#8EB69B]/20">
                <span className="block text-[9px] text-[#8EB69B]">WIND</span>
                <strong className="inline-flex items-center gap-1 text-[#DAF1DE]">
                  <Wind className="h-3 w-3" />
                  {current.windKmh.toFixed(0)}kph
                </strong>
              </div>
              <div className="rounded-xl px-2.5 py-1.5 bg-[#051F20]/65 border border-[#8EB69B]/20">
                <span className="block text-[9px] text-[#8EB69B]">CLOUDS</span>
                <strong className="text-[#DAF1DE]">{current.cloudCoverPct}%</strong>
              </div>
            </div>

            <p className={`text-[11.5px] leading-relaxed ${isStorm ? 'text-red-100/90' : 'text-[#DAF1DE]/85'}`}>
              {lang === 'fil' ? assessment.adviceFil : assessment.adviceEn}
            </p>
          </div>

          {/* Proactive Before -> After Threshold Plan (Zero-Gap Dense Layout) */}
          <div className="rounded-2xl sg-glass p-4 flex-1 min-h-0 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-[13px] font-bold text-[#DAF1DE]">
                  {t('Awtomatikong Plano ng SinagGrid', 'Proactive Microgrid Adjustment')}
                </h3>
                <p className="text-[10.5px] text-[#8EB69B]">
                  {t('Automated relay & reserve tuning para sa susunod na 12 oras', 'Automated relay & reserve tuning for the next 12 hours')}
                </p>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 font-mono text-[9.5px] font-bold shrink-0 ${
                  alreadySynced
                    ? 'bg-[#DAF1DE] text-[#051F20]'
                    : 'bg-[#051F20]/80 border border-[#8EB69B]/30 text-[#8EB69B]'
                }`}
              >
                {alreadySynced ? 'SYNCED' : 'READY'}
              </span>
            </div>

            <div className="divide-y divide-[#8EB69B]/15 rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/65 font-mono text-[11px] shrink-0">
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#8EB69B]">
                  {t('Porch Light Auto-Off (Tier 3)', 'Porch Auto-Off (Tier 3)')}
                </span>
                <span>
                  <span className="text-[#8EB69B]/70">{currentT3}%</span> →{' '}
                  <strong className="text-[#DAF1DE]">{assessment.recommendedTier3ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#8EB69B]">
                  {t('Sala / Fan Auto-Off (Tier 2)', 'Living/Fan Auto-Off (Tier 2)')}
                </span>
                <span>
                  <span className="text-[#8EB69B]/70">{currentT2}%</span> →{' '}
                  <strong className="text-[#DAF1DE]">{assessment.recommendedTier2ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="font-sans font-medium text-[#8EB69B]">
                  {t('Emergency Reserve Floor', 'Emergency Reserve Floor')}
                </span>
                <span>
                  <span className="text-[#8EB69B]/70">{currentReserve}%</span> →{' '}
                  <strong className="text-[#DAF1DE]">{assessment.recommendedReservePct}%</strong>
                </span>
              </div>
            </div>

            {(() => {
              const strongSunHours = next12h.hourly.filter((h) => h.solarRadiationWm2 >= 250).length;
              const currentSoc = Math.round(data.latest.batterySocPct);
              const targetSoc = isStorm ? 85 : 70;
              const readinessPct = Math.min(100, Math.round((currentSoc / targetSoc) * 100));
              const isReady = currentSoc >= targetSoc;
              return (
                <div className="grid grid-cols-2 gap-2.5 shrink-0">
                  <div className="rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/65 p-2.5">
                    <span className="block font-mono text-[9.5px] uppercase text-[#8EB69B]">
                      Solar Window (12h)
                    </span>
                    <div className="font-mono text-sm font-bold text-[#DAF1DE] mt-0.5">
                      {strongSunHours} {t('oras malakas', 'peak hrs')}
                    </div>
                    <span className="block font-mono text-[10px] text-[#8EB69B]/80">
                      Peak {next12h.peakSolarWm2} W/m²
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#8EB69B]/20 bg-[#051F20]/65 p-2.5">
                    <div className="flex items-center justify-between font-mono text-[9.5px] uppercase text-[#8EB69B]">
                      <span>Storm Readiness</span>
                      <strong className={isReady ? 'text-[#DAF1DE]' : 'text-red-300'}>
                        {currentSoc}%/{targetSoc}%
                      </strong>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#163832] overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isReady ? 'bg-[#DAF1DE]' : 'bg-red-400'
                        }`}
                        style={{ width: `${readinessPct}%` }}
                      />
                    </div>
                    <span className="block font-mono text-[10px] text-[#8EB69B]/80 mt-1">
                      {isReady ? t('Handa sa brownout', 'Brownout ready') : t('Kailangan mag-ipon', 'Pre-charge needed')}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="mt-auto rounded-xl bg-[#051F20]/90 border border-[#8EB69B]/15 px-3 py-2 font-mono text-[10px] text-[#8EB69B] flex items-center justify-between gap-2">
              <span className="truncate">
                ESP32 Sync: PostgreSQL rules + Weather Alert + Command Queue
              </span>
              <span className="text-[#DAF1DE] font-bold shrink-0">{data.device.deviceCode}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
