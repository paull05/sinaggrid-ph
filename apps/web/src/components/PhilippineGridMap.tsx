import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Cpu, Home, Map as MapIcon, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { DashboardSnapshot, FleetResponse, WeatherIntelligenceReport } from '../lib/api';
import { SolarHouseVisual } from './SolarHouseVisual';
import { TftHudSimulator } from './TftHudSimulator';

interface Props {
  data: DashboardSnapshot;
  fleet: FleetResponse | null;
  weather: WeatherIntelligenceReport | null;
  activeDeviceCode: string;
  lang: 'fil' | 'en';
  onSelectSite: (deviceCode: string) => void;
  onOpenControls: () => void;
}

type StageMode = 'map' | 'house' | 'tft';

// Stylized SVG coordinate mapping (viewBox 0 0 640 420) for Philippine regions
const CITY_COORDS: Record<string, { x: number; y: number; label: string }> = {
  baguio: { x: 266, y: 92, label: 'Baguio' },
  bulacan: { x: 274, y: 126, label: 'Bulacan' },
  manila: { x: 278, y: 142, label: 'Metro Manila' },
  cavite: { x: 273, y: 154, label: 'Cavite' },
  iloilo: { x: 318, y: 240, label: 'Iloilo' },
  cebu: { x: 356, y: 256, label: 'Cebu' },
  ormoc: { x: 376, y: 234, label: 'Ormoc, Leyte' },
  tacloban: { x: 392, y: 226, label: 'Tacloban, Leyte' },
  maasin: { x: 382, y: 258, label: 'Southern Leyte' },
  cdo: { x: 374, y: 310, label: 'Cagayan de Oro' },
  davao: { x: 404, y: 344, label: 'Davao' },
};

// Authentic stylized Philippines island polygons for clean dotted-matrix terrain masking
const PH_ISLAND_PATHS = [
  // Luzon
  'M 255 42 L 296 48 L 312 88 L 306 126 L 325 148 L 348 168 L 364 192 L 342 198 L 318 176 L 288 164 L 266 154 L 258 130 L 246 98 Z',
  // Mindoro
  'M 262 172 L 286 180 L 282 208 L 264 202 Z',
  // Palawan
  'M 196 226 L 236 206 L 244 218 L 204 268 L 190 262 Z',
  // Panay
  'M 296 222 L 326 218 L 328 248 L 300 250 Z',
  // Negros
  'M 326 248 L 344 244 L 340 284 L 322 278 Z',
  // Cebu & Bohol
  'M 350 242 L 364 244 L 358 282 L 346 278 Z',
  'M 366 266 L 382 266 L 380 280 L 364 278 Z',
  // Samar & LEYTE (Highlighted Eastern Visayas Corridor)
  'M 382 196 L 412 202 L 414 234 L 392 232 Z',
  'M 368 220 L 394 222 L 392 262 L 374 260 Z',
  // Mindanao
  'M 340 304 L 378 292 L 424 294 L 434 334 L 414 374 L 372 372 L 344 352 L 314 356 L 306 336 L 336 322 Z',
];

export function PhilippineGridMap({
  data,
  fleet,
  weather,
  activeDeviceCode,
  lang,
  onSelectSite,
  onOpenControls,
}: Props) {
  const [stage, setStage] = useState<StageMode>('map');
  const { device, latest, analytics } = data;
  const isCritical =
    latest.operatingMode === 'BROWNOUT_CRITICAL' || latest.operatingMode === 'THERMAL_PROTECT';

  // Generate crisp background matrix dots once (Ron Design Lab Image 2 dotted terrain aesthetic!)
  const matrixDots = useMemo(() => {
    const pts: Array<{ x: number; y: number; tone: number }> = [];
    for (let y = 32; y <= 390; y += 9) {
      for (let x = 160; x <= 465; x += 9) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        pts.push({ x, y, tone: hash });
      }
    }
    return pts;
  }, []);

  // Map fleet sites to SVG coordinates
  const plottedSites = useMemo(() => {
    const list = fleet?.sites ?? [
      {
        id: device.id,
        deviceCode: device.deviceCode,
        houseName: device.houseName,
        cityId: 'tacloban',
        isOnline: device.isOnline,
        latest: {
          solarPowerW: latest.solarPowerW,
          loadPowerW: latest.loadPowerW,
          batterySocPct: latest.batterySocPct,
          operatingMode: latest.operatingMode,
        },
      },
    ];
    return list.map((s, idx) => {
      const cityKey = s.deviceCode === 'SG-HOUSE-01' ? 'tacloban' : s.cityId || 'manila';
      const base = CITY_COORDS[cityKey] ?? CITY_COORDS.tacloban;
      // Slight deterministic offset if 2 sites share the exact same city
      const offsetX = idx > 1 ? ((idx % 3) - 1) * 14 : 0;
      const offsetY = idx > 1 ? ((idx % 2) * 12 - 6) : 0;
      return {
        ...s,
        x: base.x + offsetX,
        y: base.y + offsetY,
        cityLabel: base.label,
      };
    });
  }, [fleet, device, latest]);

  const activeNode =
    plottedSites.find((s) => s.deviceCode === activeDeviceCode) ?? plottedSites[0];

  // Radial gauge math (exact Image 2 dual right-edge dials!)
  const socPct = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const solarRatio = Math.min(1, latest.solarPowerW / Math.max(6, latest.solarPowerW * 1.25));
  const r = 21;
  const circ = 2 * Math.PI * r;

  return (
    <div className="relative h-full rounded-2xl sg-map-atmosphere border border-white/[0.08] overflow-hidden flex flex-col">
      {stage === 'map' ? (
        <>
          {/* Top-Left Editorial Overlay (Exact Image 1 Traffic Management Style!) */}
          <div className="absolute top-4 left-5 z-20 pointer-events-none">
            <h2 className="font-display text-2xl sm:text-[26px] font-light tracking-[-0.03em] text-white/95 leading-none">
              {lang === 'fil' ? 'Microgrid Live Map' : 'Microgrid Live Map'}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <select
                value={activeDeviceCode}
                onChange={(e) => onSelectSite(e.target.value)}
                aria-label="Map Site Selector"
                className="rounded-lg sg-float px-2.5 py-1 font-mono text-[11px] text-white/90 focus:outline-none cursor-pointer"
              >
                {plottedSites.map((s) => (
                  <option key={s.id} value={s.deviceCode} className="bg-[#111514] text-white">
                    {s.deviceCode} · {s.cityLabel}
                  </option>
                ))}
              </select>

              {weather && (
                <span className="rounded-lg sg-float px-2.5 py-1 font-mono text-[10.5px] text-[#9AA8A2]">
                  {weather.city.name} · <strong className="text-white font-medium">{weather.current.tempC.toFixed(0)}°C</strong>
                </span>
              )}
            </div>
          </div>

          {/* Right-Edge Dual Thin Radial Gauges (Exact Image 2 Ron Design Lab Signature!) */}
          <div className="hidden sm:flex flex-col gap-4 absolute right-5 top-1/2 -translate-y-1/2 z-20">
            {/* Gauge 1: Battery Health / SoC */}
            <div className="flex flex-col items-end">
              <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90">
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
                {/* Tiny needle tick */}
                <line x1="26" y1="26" x2="38" y2="26" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
              </svg>
              <div className="text-right mt-1">
                <div className="text-[10px] text-[#7C8883]">Battery SoC</div>
                <div className="text-lg font-light tracking-tight text-white leading-tight">
                  {socPct}
                  <span className="text-xs text-[#7C8883] ml-0.5">%</span>
                </div>
              </div>
            </div>

            {/* Gauge 2: Solar Input */}
            <div className="flex flex-col items-end">
              <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90">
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
                <line x1="26" y1="26" x2="36" y2="18" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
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

          {/* Floating Node Callout Card on Map (Exact Image 1 "Passenger Load 87% ↗" Card!) */}
          <button
            type="button"
            onClick={onOpenControls}
            className="hidden md:block absolute left-5 bottom-14 z-20 w-44 rounded-xl sg-float p-3 text-left hover:border-white/25 transition-colors cursor-pointer group"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-medium text-white/90">Battery Load</div>
                <div className="text-[10px] text-[#7C8883] truncate max-w-[125px]">
                  {activeNode?.cityLabel ?? 'Tacloban, Leyte'}
                </div>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#7C8883] group-hover:text-white transition-colors" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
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

          {/* Interactive Dotted-Matrix Philippine Archipelago SVG */}
          <div className="flex-1 min-h-0 flex items-center justify-center px-2 py-2">
            <svg
              viewBox="0 0 640 420"
              className="w-full h-full max-h-[420px] select-none"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <clipPath id="phArchipelagoMask">
                  {PH_ISLAND_PATHS.map((d, i) => (
                    <path key={i} d={d} />
                  ))}
                </clipPath>
              </defs>

              {/* Subtle Background Latitude/Longitude Grid */}
              <g stroke="rgba(255,255,255,0.035)" strokeWidth="1">
                {[80, 150, 220, 290, 360].map((y) => (
                  <line key={y} x1="40" y1={y} x2="600" y2={y} />
                ))}
                {[140, 240, 340, 440, 540].map((x) => (
                  <line key={x} x1={x} y1="20" x2={x} y2="400" />
                ))}
              </g>

              {/* Subtle Island Outlines */}
              <g fill="rgba(52, 211, 153, 0.06)" stroke="rgba(52, 211, 153, 0.22)" strokeWidth="0.9">
                {PH_ISLAND_PATHS.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>

              {/* Dotted Matrix Terrain clipped to Philippine Islands (Image 2 Signature!) */}
              <g clipPath="url(#phArchipelagoMask)">
                {matrixDots.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={pt.tone > 0.72 ? 2.1 : 1.5}
                    fill={
                      pt.tone > 0.88
                        ? '#D97706'
                        : pt.tone > 0.45
                        ? '#34D399'
                        : '#0D9488'
                    }
                    opacity={pt.tone > 0.88 ? 0.75 : pt.tone > 0.45 ? 0.65 : 0.4}
                  />
                ))}
              </g>

              {/* Dotted Telemetry Link Line Between Fleet Sites */}
              {plottedSites.length > 1 &&
                plottedSites.slice(1).map((s) => (
                  <path
                    key={`link-${s.id}`}
                    d={`M ${plottedSites[0].x} ${plottedSites[0].y} Q ${(plottedSites[0].x + s.x) / 2 - 28} ${(plottedSites[0].y + s.y) / 2} ${s.x} ${s.y}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="1.2"
                    className="animate-flow"
                  />
                ))}

              {/* Interactive Microgrid Site Pins */}
              {plottedSites.map((s) => {
                const isSelected = s.deviceCode === activeDeviceCode;
                const nodeCrit = isSelected && isCritical;
                const pinColor = nodeCrit ? '#EF4444' : isSelected ? '#34D399' : '#F59E0B';
                return (
                  <g
                    key={s.id}
                    onClick={() => onSelectSite(s.deviceCode)}
                    className="cursor-pointer group"
                  >
                    {isSelected && (
                      <circle
                        cx={s.x}
                        cy={s.y}
                        r="24"
                        fill={nodeCrit ? 'rgba(239,68,68,0.12)' : 'rgba(52,211,153,0.12)'}
                        stroke={pinColor}
                        strokeOpacity="0.45"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={isSelected ? 10 : 7}
                      fill="#111514"
                      stroke={pinColor}
                      strokeWidth="1.8"
                    />
                    <circle cx={s.x} cy={s.y} r={isSelected ? 4 : 3} fill={pinColor} />
                    <text
                      x={s.x + 14}
                      y={s.y + 3}
                      fontSize="10"
                      fontWeight={isSelected ? '600' : '400'}
                      fill={isSelected ? '#FFFFFF' : '#9AA8A2'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {s.deviceCode}
                    </text>
                    <text
                      x={s.x + 14}
                      y={s.y + 15}
                      fontSize="8.5"
                      fill="#7C8883"
                      fontFamily="Inter, sans-serif"
                    >
                      {s.cityLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      ) : stage === 'house' ? (
        <div className="flex-1 min-h-0 p-2 pb-12">
          <SolarHouseVisual data={data} lang={lang} />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 pb-14">
          <div className="text-center mb-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#7C8883]">
              Live Mirror · 2.4&quot; ILI9341 SPI Display (240×320)
            </span>
          </div>
          <div className="origin-center scale-[0.88] xl:scale-95">
            <TftHudSimulator data={data} />
          </div>
        </div>
      )}

      {/* Bottom Floating View Switcher Pill (Exact Image 2 Center Toolbar!) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
        <div className="inline-flex items-center gap-1 rounded-full sg-float p-1">
          {(
            [
              ['map', 'Live Map', MapIcon],
              ['house', 'Solar House', Home],
              ['tft', '2.4" TFT HUD', Cpu],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = stage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStage(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#090C0B] font-semibold'
                    : 'text-[#8C9892] hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            );
          })}

          <span className="hidden sm:inline-flex items-center gap-1 pl-1.5 pr-2.5 text-[10px] font-mono text-[#7C8883]">
            {isCritical ? (
              <ShieldAlert className="h-3 w-3 text-[#EF4444]" />
            ) : (
              <ShieldCheck className="h-3 w-3 text-[#34D399]" />
            )}
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>
      </div>
    </div>
  );
}
