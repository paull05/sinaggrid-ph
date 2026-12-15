import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Cpu,
  Crosshair,
  Home,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { DashboardSnapshot, LoadZone, WeatherIntelligenceReport } from '../lib/api';
import {
  latLonToPhSvg,
  PH_ARCHIPELAGO_PATHS,
  PH_CITY_GEO,
  PH_VIEWBOX_H,
  PH_VIEWBOX_W,
} from '../lib/phMapGeo';
import { SolarHouseVisual } from './SolarHouseVisual';
import { TftHudSimulator } from './TftHudSimulator';

interface Props {
  data: DashboardSnapshot;
  weather: WeatherIntelligenceReport | null;
  cityId: string;
  lang: 'fil' | 'en';
  canOperate?: boolean;
  onCityChange: (nextCityId: string) => void;
  onOpenControls: () => void;
  onToggleZone?: (zone: LoadZone) => void;
}

type StageMode = 'map' | 'house' | 'tft';

const CITY_OPTIONS = [
  ['tacloban', 'Tacloban City, Leyte'],
  ['ormoc', 'Ormoc City, Leyte'],
  ['baybay', 'Baybay City, Leyte'],
  ['palo', 'Palo / Tanauan, Leyte'],
  ['maasin', 'Maasin, Southern Leyte'],
  ['cebu', 'Cebu City'],
  ['iloilo', 'Iloilo City'],
  ['cdo', 'Cagayan de Oro'],
  ['davao', 'Davao City'],
  ['manila', 'Metro Manila'],
  ['bulacan', 'Malolos, Bulacan'],
  ['cavite', 'Dasmariñas, Cavite'],
  ['baguio', 'Baguio City'],
] as const;

function findNearestPhCityId(lat: number, lon: number): string {
  let bestId = 'tacloban';
  let bestDist = Infinity;
  for (const [id, c] of Object.entries(PH_CITY_GEO)) {
    const d = Math.hypot(c.lat - lat, c.lon - lon);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

export function PhilippineGridMap({
  data,
  weather,
  cityId,
  lang,
  canOperate = false,
  onCityChange,
  onOpenControls,
  onToggleZone,
}: Props) {
  const [stage, setStage] = useState<StageMode>('map');
  const [zoom, setZoom] = useState<number>(1);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const { device, latest, analytics } = data;
  const isCritical =
    latest.operatingMode === 'BROWNOUT_CRITICAL' || latest.operatingMode === 'THERMAL_PROTECT';

  const detectCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsNotice('GPS unavailable — select your Leyte town above.');
      return;
    }
    setLocating(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        // Reject coarse ISP/IP guesses (>15 km accuracy) common on laptops without a hardware GPS chip!
        if (typeof accuracy === 'number' && accuracy > 15000) {
          setGpsNotice(
            `ISP IP guess too wide (±${Math.round(accuracy / 1000)}km) — keeping your selected pin.`
          );
          setLocating(false);
          return;
        }
        if (latitude >= 4.4 && latitude <= 19.7 && longitude >= 116.6 && longitude <= 126.9) {
          setGpsCoords({ lat: latitude, lon: longitude });
          const nearest = findNearestPhCityId(latitude, longitude);
          if (nearest !== cityId) onCityChange(nearest);
        } else {
          setGpsNotice('Outside PH bounds — keeping your selected pin.');
        }
        setLocating(false);
      },
      () => {
        setGpsNotice('GPS blocked or unavailable — keeping your selected pin.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  // Manual dropdown selection clears any GPS override and persists permanently via localStorage
  const handleManualCitySelect = (nextCity: string) => {
    setGpsCoords(null);
    setGpsNotice(null);
    onCityChange(nextCity);
  };

  // High-density crisp dot matrix covering the full Philippine bounding box
  const matrixDots = useMemo(() => {
    const pts: Array<{ x: number; y: number; tone: number }> = [];
    for (let y = 20; y <= 402; y += 6.5) {
      for (let x = 185; x <= 462; x += 6.5) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        pts.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), tone: hash });
      }
    }
    return pts;
  }, []);

  const selectedCityGeo = PH_CITY_GEO[cityId] ?? PH_CITY_GEO.tacloban;
  const activeLat = gpsCoords ? gpsCoords.lat : selectedCityGeo.lat;
  const activeLon = gpsCoords ? gpsCoords.lon : selectedCityGeo.lon;
  const pinPt = latLonToPhSvg(activeLat, activeLon);

  const socPct = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const solarRatio = Math.min(1, latest.solarPowerW / Math.max(6, latest.solarPowerW * 1.25));
  const r = 21;
  const circ = 2 * Math.PI * r;
  const pinColor = isCritical ? '#EF4444' : '#34D399';

  // Compute smooth zoom transform centered cleanly on the user's active pin!
  const zoomTransform =
    zoom <= 1
      ? undefined
      : `translate(${(PH_VIEWBOX_W / 2 - pinPt.x * zoom).toFixed(1)} ${(PH_VIEWBOX_H / 2 - pinPt.y * zoom).toFixed(1)}) scale(${zoom})`;

  return (
    <div className="relative h-full rounded-2xl sg-map-atmosphere border border-white/[0.08] overflow-hidden flex flex-col">
      {stage === 'map' ? (
        <>
          {/* Top-Left Editorial Overlay (Clean 2-Row Stacked Header on Mobile, Floating Overlay on sm+) */}
          <div className="relative sm:absolute sm:top-4 sm:left-5 z-20 px-3.5 pt-3 pb-1 sm:p-0 sm:pointer-events-none">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg sm:text-[26px] font-light tracking-[-0.03em] text-white/95 leading-none">
                {lang === 'fil' ? 'Live Microgrid Map' : 'Microgrid Live Map'}
              </h2>
              {weather && (
                <span className="sm:hidden rounded-lg bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-[#9AA8A2] shrink-0">
                  {weather.current.tempC.toFixed(0)}°C · {weather.next12h.peakRainProbPct}%
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-1.5 sm:flex-wrap pointer-events-auto">
              <select
                value={cityId}
                onChange={(e) => handleManualCitySelect(e.target.value)}
                aria-label="Select Active Location"
                className="min-w-0 flex-1 sm:flex-none rounded-lg sg-float px-2.5 py-1.5 sm:py-1 font-mono text-[11px] text-white focus:outline-none cursor-pointer truncate"
              >
                {CITY_OPTIONS.map(([id, label]) => (
                  <option key={id} value={id} className="bg-[#111514] text-white">
                    {label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => detectCurrentLocation()}
                className={`shrink-0 inline-flex items-center gap-1 rounded-lg sg-float hover:border-white/30 px-2.5 py-1.5 sm:py-1 font-mono text-[10.5px] transition-colors cursor-pointer ${
                  gpsCoords ? 'text-[#34D399]' : 'text-[#9AA8A2] hover:text-white'
                }`}
                title="Use device GPS (best on mobile phones with hardware GPS)"
              >
                <LocateFixed className="h-3 w-3" />
                <span>{locating ? '...' : gpsCoords ? 'GPS On' : 'GPS'}</span>
              </button>

              {weather && (
                <span className="hidden md:inline-flex items-center rounded-lg sg-float px-2.5 py-1 font-mono text-[10.5px] text-[#9AA8A2]">
                  {weather.current.tempC.toFixed(0)}°C · {weather.next12h.peakRainProbPct}% Rain
                </span>
              )}
            </div>
            {gpsNotice && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-[#090C0B]/95 px-2.5 py-1 font-mono text-[10px] text-amber-300 pointer-events-auto">
                <span>{gpsNotice}</span>
                <button
                  type="button"
                  onClick={() => setGpsNotice(null)}
                  className="text-white/60 hover:text-white cursor-pointer ml-1"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          {/* Right-Edge Dual Thin Radial Gauges */}
          <div className="hidden sm:flex flex-col gap-4 absolute right-5 top-1/2 -translate-y-1/2 z-20">
            <div className="flex flex-col items-end">
              <svg width="50" height="50" viewBox="0 0 52 52" className="-rotate-90">
                <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2.5" />
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke={socPct <= 35 ? '#EF4444' : socPct < 65 ? '#F59E0B' : '#34D399'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ - (socPct / 100) * circ}
                  className="transition-all duration-500"
                />
                <line x1="26" y1="26" x2="38" y2="26" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
              </svg>
              <div className="text-right mt-1">
                <div className="text-[10px] text-[#7C8883]">Battery SoC</div>
                <div className="text-lg font-light tracking-tight text-white leading-tight">
                  {socPct}
                  <span className="text-xs text-[#7C8883] ml-0.5">%</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end">
              <svg width="50" height="50" viewBox="0 0 52 52" className="-rotate-90">
                <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2.5" />
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ - solarRatio * circ}
                  className="transition-all duration-500"
                />
                <line x1="26" y1="26" x2="36" y2="18" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
              </svg>
              <div className="text-right mt-1">
                <div className="text-[10px] text-[#7C8883]">Solar Input</div>
                <div className="text-lg font-light tracking-tight text-white leading-tight">
                  {latest.solarPowerW.toFixed(1)}
                  <span className="text-xs text-[#7C8883] ml-0.5">W</span>
                </div>
              </div>
            </div>
          </div>

          {/* Floating Active Node Telemetry Callout */}
          <button
            type="button"
            onClick={onOpenControls}
            className="hidden md:block absolute left-5 bottom-16 z-20 w-46 rounded-xl sg-float p-3 text-left hover:border-white/25 transition-colors cursor-pointer group"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-medium text-white/95">Battery Load</div>
                <div className="text-[10px] text-[#8C9892] truncate max-w-[132px]">
                  {selectedCityGeo.label}
                </div>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#7C8883] group-hover:text-white transition-colors" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-light tracking-tight text-white">
                {socPct}
                <span className="text-sm text-[#7C8883]">%</span>
              </span>
              <span className="font-mono text-[10px] text-[#34D399]">
                {analytics.netPowerW >= 0 ? '+' : ''}
                {analytics.netPowerW.toFixed(1)}W
              </span>
            </div>
          </button>

          {/* Bottom-Left Map Zoom Controls (+ | ◎ | -) on Tablet/Desktop (Mobile puts Zoom cleanly in docked bar!) */}
          <div className="hidden sm:inline-flex absolute left-5 bottom-3.5 z-20 items-center rounded-full sg-float p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.45).toFixed(2))))}
              title="Zoom In to Your Location"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Reset Full Philippines View"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.45).toFixed(2))))}
              title="Zoom Out"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Accurate Natural Earth 50m Dotted-Matrix Philippines SVG (48 Real Islands, Single Auto-Located Pin!) */}
          <div className="flex-1 min-h-[250px] sm:min-h-0 flex items-center justify-center px-2 py-2 sm:pb-14">
            <svg
              viewBox={`0 0 ${PH_VIEWBOX_W} ${PH_VIEWBOX_H}`}
              className="w-full h-full max-h-[420px] select-none"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <clipPath id="realPhMask">
                  {PH_ARCHIPELAGO_PATHS.map((d, i) => (
                    <path key={i} d={d} />
                  ))}
                </clipPath>
                <linearGradient id="phScanGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
                  <stop offset="75%" stopColor="#34D399" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#34D399" stopOpacity="0.48" />
                </linearGradient>
              </defs>

              {/* Subtle Geographic Coordinate Grid */}
              <g stroke="rgba(255,255,255,0.035)" strokeWidth="1">
                {[75, 145, 215, 285, 355].map((y) => (
                  <line key={y} x1="40" y1={y} x2="600" y2={y} />
                ))}
                {[160, 250, 340, 430, 520].map((x) => (
                  <line key={x} x1={x} y1="16" x2={x} y2="404" />
                ))}
              </g>

              <g
                transform={zoomTransform}
                style={{ transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              >
                {/* Authentic 48-Island Philippines Silhouette & Crisp Coastline */}
                <g fill="rgba(22, 78, 62, 0.24)" stroke="rgba(52, 211, 153, 0.36)" strokeWidth={0.85 / zoom}>
                  {PH_ARCHIPELAGO_PATHS.map((d, i) => (
                    <path key={i} d={d} />
                  ))}
                </g>

                {/* High-Density Dotted Emerald-Teal Terrain Matrix Clipped to Real Philippines */}
                <g clipPath="url(#realPhMask)">
                  {matrixDots.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={(pt.tone > 0.72 ? 1.85 : 1.3) / Math.sqrt(zoom)}
                      fill={
                        pt.tone > 0.89
                          ? '#D97706'
                          : pt.tone > 0.42
                          ? '#34D399'
                          : '#14B8A6'
                      }
                      opacity={pt.tone > 0.89 ? 0.72 : pt.tone > 0.42 ? 0.72 : 0.46}
                    />
                  ))}
                  {/* Subtle Sweeping Satellite Telemetry Scanline across Archipelago */}
                  <rect
                    x="170"
                    y="0"
                    width="305"
                    height="36"
                    fill="url(#phScanGrad)"
                    className="animate-map-scan"
                  />
                </g>

                {/* SINGLE ACTIVE LOCATION PIN (Strictly Your Current / Selected Location Only!) */}
                <g
                  onClick={() => setZoom((z) => (z < 1.8 ? 1.9 : 1))}
                  className="cursor-pointer"
                >
                  {/* Crosshair Guide Lines to Exact Location */}
                  <line
                    x1={pinPt.x - 36 / zoom}
                    y1={pinPt.y}
                    x2={pinPt.x + 36 / zoom}
                    y2={pinPt.y}
                    stroke={pinColor}
                    strokeOpacity="0.28"
                    strokeWidth={0.9 / zoom}
                    strokeDasharray="2 3"
                  />
                  <line
                    x1={pinPt.x}
                    y1={pinPt.y - 36 / zoom}
                    x2={pinPt.x}
                    y2={pinPt.y + 36 / zoom}
                    stroke={pinColor}
                    strokeOpacity="0.28"
                    strokeWidth={0.9 / zoom}
                    strokeDasharray="2 3"
                  />

                  {/* Dual Concentric Expanding Telemetry Radar Ripples */}
                  <circle
                    cx={pinPt.x}
                    cy={pinPt.y}
                    r={18 / zoom}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={1.2 / zoom}
                    className="animate-map-ripple"
                  />
                  <circle
                    cx={pinPt.x}
                    cy={pinPt.y}
                    r={18 / zoom}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={1 / zoom}
                    className="animate-map-ripple-delay"
                  />

                  {/* Outer Coverage Ring */}
                  <circle
                    cx={pinPt.x}
                    cy={pinPt.y}
                    r={22 / zoom}
                    fill={isCritical ? 'rgba(239,68,68,0.14)' : 'rgba(52,211,153,0.14)'}
                    stroke={pinColor}
                    strokeOpacity="0.55"
                    strokeWidth={1 / zoom}
                    strokeDasharray="3 3"
                  />

                  {/* Precision Core Node */}
                  <circle
                    cx={pinPt.x}
                    cy={pinPt.y}
                    r={8.5 / zoom}
                    fill="#090C0B"
                    stroke={pinColor}
                    strokeWidth={1.8 / zoom}
                  />
                  <circle cx={pinPt.x} cy={pinPt.y} r={3.5 / zoom} fill={pinColor} />

                  {/* Crisp Floating Pin Label */}
                  <g transform={`translate(${pinPt.x + 14 / zoom}, ${pinPt.y - 14 / zoom}) scale(${1 / zoom})`}>
                    <rect
                      x="0"
                      y="0"
                      width="148"
                      height="32"
                      rx="7"
                      fill="rgba(11, 15, 14, 0.90)"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="1"
                    />
                    <text
                      x="9"
                      y="13"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#FFFFFF"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {device.deviceCode} · {gpsCoords ? 'GPS' : 'LIVE'}
                    </text>
                    <text
                      x="9"
                      y="25"
                      fontSize="8.5"
                      fill="#9AA8A2"
                      fontFamily="Inter, sans-serif"
                    >
                      {selectedCityGeo.label}
                    </text>
                  </g>
                </g>
              </g>
            </svg>
          </div>
        </>
      ) : stage === 'house' ? (
        <div className="flex-1 min-h-[260px] sm:min-h-0 p-2 sm:pb-14">
          <SolarHouseVisual
            data={data}
            lang={lang}
            canOperate={canOperate}
            onToggleZone={onToggleZone}
          />
        </div>
      ) : (
        <div className="relative flex-1 min-h-[285px] sm:min-h-0 flex items-center justify-center p-2 sm:pb-16 overflow-hidden">
          {/* Clean Hardware Lab Concentric Calibration Rings + Smooth Oscilloscope Signal Wave Behind TFT */}
          <svg
            aria-hidden="true"
            viewBox="0 0 640 420"
            className="pointer-events-none absolute inset-0 w-full h-full select-none"
            preserveAspectRatio="xMidYMid slice"
          >
            {/* Subtle Concentric Calibration Rings Centered Behind TFT */}
            <g fill="none" stroke="rgba(255,255,255,0.055)" strokeWidth="1">
              <circle cx="320" cy="200" r="145" />
              <circle cx="320" cy="200" r="215" strokeDasharray="3 7" />
              <circle cx="320" cy="200" r="285" strokeOpacity="0.55" />
            </g>

            {/* Primary Smooth Flowing Emerald Telemetry Sine Wave */}
            <g className="animate-wave-slide">
              <path
                d="M 0 200 Q 80 156 160 200 T 320 200 T 480 200 T 640 200 T 800 200 T 960 200"
                fill="none"
                stroke="rgba(52, 211, 153, 0.28)"
                strokeWidth="1.25"
              />
            </g>

            {/* Secondary Subtle Counter-Flowing White Harmonic Wave */}
            <g className="animate-wave-slide-slow">
              <path
                d="M 0 200 Q 80 236 160 200 T 320 200 T 480 200 T 640 200 T 800 200 T 960 200"
                fill="none"
                stroke="rgba(255, 255, 255, 0.10)"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
            </g>
          </svg>

          <div className="relative z-10 w-full h-[270px] min-[380px]:h-[295px] sm:h-auto flex items-center justify-center overflow-hidden">
            <div className="origin-center scale-[0.80] min-[380px]:scale-[0.88] sm:scale-105 xl:scale-110">
              <TftHudSimulator data={data} />
            </div>
          </div>
        </div>
      )}

      {/* Docked Mobile Stage Bar (Zero Overlap!) -> Floating Pill on Tablet/Desktop */}
      <div className="relative shrink-0 border-t border-white/[0.07] bg-[#0B0F0E]/95 px-2.5 py-2 flex items-center justify-between gap-2 sm:border-t-0 sm:bg-transparent sm:p-0 sm:block sm:absolute sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2 z-20 sm:max-w-[94%]">
        <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-full sg-float p-1">
          {(
            [
              ['map', 'Map', 'Live Map', MapIcon],
              ['house', 'House', 'Solar House', Home],
              ['tft', 'TFT', '2.4" TFT HUD', Cpu],
            ] as const
          ).map(([id, shortLbl, fullLbl, Icon]) => {
            const active = stage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStage(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 sm:py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#090C0B] font-semibold'
                    : 'text-[#8C9892] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                <span className="sm:hidden">{shortLbl}</span>
                <span className="hidden sm:inline">{fullLbl}</span>
              </button>
            );
          })}

          <span className="hidden sm:inline-flex items-center gap-1 pl-1.5 pr-2.5 text-[10px] font-mono text-[#9AA8A2]">
            {isCritical ? (
              <ShieldAlert className="h-3 w-3 text-[#EF4444]" />
            ) : (
              <ShieldCheck className="h-3 w-3 text-[#34D399]" />
            )}
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>

        {/* Mobile-Only Compact Zoom Controls in Docked Bar (Never Covers the Map!) */}
        {stage === 'map' ? (
          <div className="sm:hidden inline-flex items-center rounded-full sg-float p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.45).toFixed(2))))}
              aria-label="Zoom In"
              className="rounded-full p-1.5 text-white/80 hover:text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset Zoom"
              className="rounded-full p-1.5 text-white/80 hover:text-white cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.45).toFixed(2))))}
              aria-label="Zoom Out"
              className="rounded-full p-1.5 text-white/80 hover:text-white cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <span className="sm:hidden inline-flex items-center gap-1 font-mono text-[9.5px] text-[#9AA8A2] truncate">
            {isCritical ? (
              <ShieldAlert className="h-3 w-3 text-[#EF4444] shrink-0" />
            ) : (
              <ShieldCheck className="h-3 w-3 text-[#34D399] shrink-0" />
            )}
            <span className="truncate">{latest.operatingMode.replace(/_/g, ' ')}</span>
          </span>
        )}
      </div>
    </div>
  );
}
