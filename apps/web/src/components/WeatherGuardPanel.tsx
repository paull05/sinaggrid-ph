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
import { GlassStage } from './GlassStage';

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
  ['baybay', 'Baybay City, Leyte (Region VIII)'],
  ['palo', 'Palo / Tanauan, Leyte (Region VIII)'],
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
      <GlassStage>
        <div className="flex-1 rounded-2xl sg-glass flex items-center justify-center text-xs font-mono text-[#7C8883]">
          FETCHING LIVE PHILIPPINE WEATHER (OPEN-METEO)...
        </div>
      </GlassStage>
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
    <GlassStage>
      <div className="flex-1 min-h-0 max-w-7xl w-full mx-auto flex flex-col gap-3.5 lg:gap-4">
        {/* Top Bar */}
        <section className="rounded-2xl sg-glass px-4 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#7C8883] shrink-0">
            <MapPin className="h-3.5 w-3.5 text-white" />
            {t('Lokasyon:', 'PH Location:')}
          </span>
          <select
            value={cityId}
            onChange={(e) => onCityChange(e.target.value)}
            className="min-w-0 flex-1 sm:flex-none max-w-full rounded-lg border border-white/[0.10] bg-[#090C0B] px-3 py-1.5 text-xs font-medium text-white focus:border-white/30 focus:outline-none cursor-pointer"
          >
            {CITIES.map(([id, label]) => (
              <option key={id} value={id} className="bg-[#111514] text-white">
                {label}
              </option>
            ))}
          </select>

          <span className="rounded-md bg-[#34D399]/12 border border-[#34D399]/25 px-2.5 py-1 font-mono text-[10px] text-[#34D399] shrink-0">
            {weather.source === 'open-meteo-live'
              ? 'LIVE OPEN-METEO'
              : weather.source === 'typhoon-simulation'
              ? 'SIMULATED TYPHOON'
              : 'OFFLINE FALLBACK'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleTyphoonSim(!simulateTyphoon)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 sm:py-1.5 text-[11.5px] sm:text-xs font-medium transition-colors cursor-pointer ${
              simulateTyphoon
                ? 'bg-red-500 text-white'
                : 'border border-white/[0.10] bg-[#161B19] text-white hover:border-white/25'
            }`}
          >
            <CloudLightning className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {simulateTyphoon
                ? t('Live Weather', 'Live Weather')
                : t('Test Bagyo', 'Test Typhoon')}
            </span>
          </button>

          <button
            type="button"
            disabled={applying}
            onClick={onApplyPolicy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white hover:bg-[#E6ECE9] px-2.5 sm:px-3.5 py-2 sm:py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#090C0B] transition-colors cursor-pointer disabled:opacity-50"
          >
            {isStorm ? <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> : <ShieldCheck className="h-3.5 w-3.5 shrink-0" />}
            <span className="truncate">
              {applying
                ? t('Ina-apply...', 'Applying...')
                : isStorm
                ? t('Storm Reserve', 'Storm Reserve')
                : t('Apply Rules', 'Apply Rules')}
            </span>
          </button>
        </div>
      </section>

      {/* Main Split Stage */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-4 lg:items-stretch">
        {/* Left 7 Cols: 12-Hour Interactive Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl sg-glass overflow-hidden flex flex-col min-h-0">
          <div className="px-5 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-medium text-white">
                {t('Next 12 Hours · Rain Risk & Solar Irradiance', 'Next 12 Hours · Rain Risk & Solar Irradiance')}
              </h2>
              <p className="text-[11px] text-[#7C8883]">
                {t('Mas mataas na bar = mataas ang ulan (hihina ang solar charging)', 'Taller rain bars indicate heavier precipitation and lower solar harvest')}
              </p>
            </div>

            <div className="font-mono text-[10.5px] bg-[#090C0B] border border-white/[0.07] rounded-md px-2.5 py-1 text-white">
              {hovered ? (
                <span>
                  {hovered.hourLabel} · Rain <strong>{hovered.rainProbPct}%</strong> · Sun{' '}
                  <strong>{hovered.solarRadiationWm2} W/m²</strong>
                </span>
              ) : (
                <span className="text-[#7C8883]">
                  Peak Rain <strong className="text-white">{next12h.peakRainProbPct}%</strong> · Peak Sun{' '}
                  <strong className="text-white">{next12h.peakSolarWm2} W/m²</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-[230px] sm:min-h-0 p-3.5 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex-1 min-h-0 flex items-end justify-between gap-1 sm:gap-2 pt-4 pb-1 border-b border-white/[0.07]">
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
                      className={`font-mono text-[8.5px] sm:text-[9.5px] transition-opacity ${
                        idx % 2 === 1 && !isHovered ? 'hidden sm:inline' : 'inline'
                      } ${
                        isHovered || highRain ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                      } ${highRain ? 'text-red-400' : 'text-[#7C8883]'}`}
                    >
                      {pt.rainProbPct}%
                    </span>

                    <div className="w-full flex-1 flex items-end justify-center gap-0.5 sm:gap-1 px-0.5">
                      <div
                        className={`w-full max-w-[16px] rounded-t transition-all duration-300 ${
                          highRain ? 'bg-red-500' : pt.rainProbPct >= 45 ? 'bg-[#F59E0B]' : 'bg-white/25'
                        } ${isHovered ? 'ring-1 ring-white' : ''}`}
                        style={{ height: `${rainH}%` }}
                      />
                      <div
                        className="w-1 sm:w-1.5 rounded-t bg-[#34D399]/80 transition-all duration-300"
                        style={{ height: `${Math.max(6, sunPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-1 sm:gap-2 text-center font-mono text-[8.5px] sm:text-[9.5px] text-[#7C8883] shrink-0">
              {next12h.hourly.map((pt, idx) => (
                <span key={pt.timeIso} className={`flex-1 truncate ${idx % 2 === 1 ? 'opacity-50 sm:opacity-100' : ''}`}>
                  {pt.hourLabel.slice(0, 2)}h
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7C8883] shrink-0">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-white/30" />
                  Low Rain
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-red-500" />
                  Storm Risk (≥70%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#34D399]" />
                  Solar (W/m²)
                </span>
              </div>
              <span className="font-mono text-[10px]">Asia/Manila</span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Verdict + Proactive Adjustment */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 lg:gap-4 min-h-0">
          <div
            className={`rounded-2xl p-4 lg:p-4 space-y-2 shrink-0 border ${
              isStorm
                ? 'bg-red-950/55 backdrop-blur-2xl border-red-500/40 text-red-100'
                : 'sg-glass text-white'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={`font-mono text-[10px] uppercase tracking-wider ${isStorm ? 'text-red-400' : 'text-[#7C8883]'}`}>
                  {weather.city.name} · {current.weatherLabel}
                </p>
                <h3 className="font-display text-base font-medium mt-0.5">
                  {isStorm
                    ? t('TYPHOON ALERT · Pre-Charge Battery', 'TYPHOON ALERT · Pre-Charge Battery')
                    : isCloudy
                    ? t('CLOUDY WATCH · Light Conservation', 'CLOUDY WATCH · Light Conservation')
                    : t('CLEAR HARVEST · Strong Solar Window', 'CLEAR HARVEST · Strong Solar Window')}
                </h3>
              </div>
              {isStorm ? (
                <CloudRain className="h-5 w-5 text-red-400 shrink-0" />
              ) : isCloudy ? (
                <CloudSun className="h-5 w-5 text-[#F59E0B] shrink-0" />
              ) : (
                <Sun className="h-5 w-5 text-[#34D399] shrink-0" />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs">
              <div className="rounded-lg px-2.5 py-2 bg-[#090C0B] border border-white/[0.06]">
                <span className="block text-[9px] text-[#7C8883]">TEMP</span>
                <span className="text-base font-light text-white">{current.tempC.toFixed(1)}°C</span>
              </div>
              <div className="rounded-lg px-2.5 py-2 bg-[#090C0B] border border-white/[0.06]">
                <span className="block text-[9px] text-[#7C8883]">WIND</span>
                <span className="inline-flex items-center gap-1 text-base font-light text-white">
                  <Wind className="h-3 w-3 text-[#7C8883]" />
                  {current.windKmh.toFixed(0)}kph
                </span>
              </div>
              <div className="rounded-lg px-2.5 py-2 bg-[#090C0B] border border-white/[0.06]">
                <span className="block text-[9px] text-[#7C8883]">CLOUDS</span>
                <span className="text-base font-light text-white">{current.cloudCoverPct}%</span>
              </div>
            </div>

            <p className="text-[11.5px] leading-relaxed text-[#9AA8A2]">
              {lang === 'fil' ? assessment.adviceFil : assessment.adviceEn}
            </p>
          </div>

          <div className="rounded-2xl sg-glass p-4 flex-1 min-h-0 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-[13px] font-medium text-white">Proactive Microgrid Adjustment</h3>
                <p className="text-[10.5px] text-[#7C8883]">Automated relay &amp; reserve tuning for next 12h</p>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[9.5px] font-medium shrink-0 ${
                  alreadySynced
                    ? 'bg-[#34D399]/15 text-[#34D399]'
                    : 'bg-white/[0.06] text-[#9AA8A2]'
                }`}
              >
                {alreadySynced ? 'SYNCED' : 'READY'}
              </span>
            </div>

            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-[#090C0B] font-mono text-[11px] shrink-0">
              <div className="px-3.5 py-2 lg:py-1.5 flex items-center justify-between">
                <span className="font-sans text-[#7C8883]">Porch Auto-Off (Tier 3)</span>
                <span>
                  <span className="text-[#5B6661]">{currentT3}%</span> →{' '}
                  <strong className="text-white">{assessment.recommendedTier3ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 lg:py-1.5 flex items-center justify-between">
                <span className="font-sans text-[#7C8883]">Living/Fan Auto-Off (Tier 2)</span>
                <span>
                  <span className="text-[#5B6661]">{currentT2}%</span> →{' '}
                  <strong className="text-white">{assessment.recommendedTier2ShedPct}%</strong>
                </span>
              </div>
              <div className="px-3.5 py-2 lg:py-1.5 flex items-center justify-between">
                <span className="font-sans text-[#7C8883]">Emergency Reserve Floor</span>
                <span>
                  <span className="text-[#5B6661]">{currentReserve}%</span> →{' '}
                  <strong className="text-white">{assessment.recommendedReservePct}%</strong>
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
                  <div className="rounded-xl border border-white/[0.07] bg-[#090C0B] p-2.5">
                    <span className="block font-mono text-[9.5px] uppercase text-[#7C8883]">Solar Window (12h)</span>
                    <div className="text-lg font-light text-white mt-0.5">
                      {strongSunHours} <span className="text-xs text-[#7C8883]">peak hrs</span>
                    </div>
                    <span className="block font-mono text-[10px] text-[#7C8883]">Peak {next12h.peakSolarWm2} W/m²</span>
                  </div>

                  <div className="rounded-xl border border-white/[0.07] bg-[#090C0B] p-2.5">
                    <div className="flex items-center justify-between font-mono text-[9.5px] uppercase text-[#7C8883]">
                      <span>Storm Readiness</span>
                      <span className={isReady ? 'text-[#34D399]' : 'text-red-400'}>
                        {currentSoc}%/{targetSoc}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden mt-2.5">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isReady ? 'bg-[#34D399]' : 'bg-red-500'
                        }`}
                        style={{ width: `${readinessPct}%` }}
                      />
                    </div>
                    <span className="block font-mono text-[10px] text-[#7C8883] mt-1.5">
                      {isReady ? 'Brownout ready' : 'Pre-charge needed'}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="mt-auto rounded-lg bg-[#090C0B] border border-white/[0.06] px-3 py-2 font-mono text-[10px] text-[#7C8883] flex items-center justify-between gap-2">
              <span className="truncate">Syncs PostgreSQL policy + ESP32 Command Queue</span>
              <span className="text-white shrink-0">{data.device.deviceCode}</span>
            </div>
          </div>
        </div>
      </section>
      </div>
    </GlassStage>
  );
}
