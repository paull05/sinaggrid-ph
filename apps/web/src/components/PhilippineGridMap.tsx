import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowUpRight,
  Cpu,
  Crosshair,
  Home,
  Layers,
  Map as MapIcon,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { DashboardSnapshot, FleetResponse, LoadZone, WeatherIntelligenceReport } from '../lib/api';
import { SolarHouseVisual } from './SolarHouseVisual';
import { TftHudSimulator } from './TftHudSimulator';

interface Props {
  data: DashboardSnapshot;
  fleet: FleetResponse | null;
  weather: WeatherIntelligenceReport | null;
  activeDeviceCode: string;
  lang: 'fil' | 'en';
  canOperate?: boolean;
  onSelectSite: (deviceCode: string) => void;
  onOpenControls: () => void;
  onToggleZone?: (zone: LoadZone) => void;
}

type StageMode = 'map' | 'house' | 'tft';
type MapStyle = 'satellite' | 'dark';

// Real Philippine GPS coordinates (Latitude, Longitude)
const CITY_GEO: Record<string, { lat: number; lon: number; label: string }> = {
  tacloban: { lat: 11.2447, lon: 125.0038, label: 'Tacloban City, Leyte' },
  ormoc: { lat: 11.005, lon: 124.6075, label: 'Ormoc City, Leyte' },
  maasin: { lat: 10.1335, lon: 124.8447, label: 'Maasin, Southern Leyte' },
  manila: { lat: 14.5547, lon: 121.0244, label: 'Makati, Metro Manila' },
  bulacan: { lat: 14.8433, lon: 120.8114, label: 'Malolos, Bulacan' },
  cavite: { lat: 14.3294, lon: 120.9367, label: 'Dasmariñas, Cavite' },
  cebu: { lat: 10.3157, lon: 123.8854, label: 'Cebu City' },
  davao: { lat: 7.1907, lon: 125.4553, label: 'Davao City' },
  iloilo: { lat: 10.7202, lon: 122.5621, label: 'Iloilo City' },
  baguio: { lat: 16.4023, lon: 120.596, label: 'Baguio City' },
  cdo: { lat: 8.4542, lon: 124.6319, label: 'Cagayan de Oro' },
};

const PH_CENTER: [number, number] = [12.35, 122.7];
const PH_DEFAULT_ZOOM = 6;

export function PhilippineGridMap({
  data,
  fleet,
  weather,
  activeDeviceCode,
  lang,
  canOperate = false,
  onSelectSite,
  onOpenControls,
  onToggleZone,
}: Props) {
  const [stage, setStage] = useState<StageMode>('map');
  const [mapStyle, setMapStyle] = useState<MapStyle>('satellite');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const lastSelectedRef = useRef<string | null>(null);

  const { device, latest, analytics } = data;
  const isCritical =
    latest.operatingMode === 'BROWNOUT_CRITICAL' || latest.operatingMode === 'THERMAL_PROTECT';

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
    return list.map((s) => {
      const cityKey = s.deviceCode === 'SG-HOUSE-01' ? 'tacloban' : s.cityId || 'manila';
      const geo = CITY_GEO[cityKey] ?? CITY_GEO.tacloban;
      return {
        ...s,
        lat: geo.lat,
        lon: geo.lon,
        cityLabel: geo.label,
      };
    });
  }, [fleet, device, latest]);

  const activeNode =
    plottedSites.find((s) => s.deviceCode === activeDeviceCode) ?? plottedSites[0];

  // 1. Initialize real Leaflet map whenever stage === 'map'
  useEffect(() => {
    if (stage !== 'map' || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: PH_CENTER,
      zoom: PH_DEFAULT_ZOOM,
      minZoom: 5,
      maxZoom: 16,
      zoomControl: false,
      attributionControl: true,
    });

    const overlayGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayGroupRef.current = overlayGroup;

    // Ensure crisp layout after container paints
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      labelLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, [stage]);

  // 2. Swap Satellite vs Dark Vector tile layers cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || stage !== 'map') return;

    if (baseLayerRef.current) map.removeLayer(baseLayerRef.current);
    if (labelLayerRef.current) map.removeLayer(labelLayerRef.current);

    if (mapStyle === 'satellite') {
      baseLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Esri Satellite · SinagGrid PH',
          maxZoom: 17,
        }
      ).addTo(map);

      labelLayerRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png',
        {
          subdomains: 'abcd',
          opacity: 0.8,
          maxZoom: 18,
        }
      ).addTo(map);
    } else {
      baseLayerRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          subdomains: 'abcd',
          attribution: 'CARTO Dark · SinagGrid PH',
          maxZoom: 18,
        }
      ).addTo(map);
      labelLayerRef.current = null;
    }
  }, [mapStyle, stage]);

  // 3. Render live interactive site pins & dashed fleet link on the real map
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group || stage !== 'map') return;

    group.clearLayers();

    // Dashed telemetry polyline connecting fleet nodes across the Philippines
    if (plottedSites.length > 1) {
      const origin = plottedSites[0];
      for (const s of plottedSites.slice(1)) {
        L.polyline(
          [
            [origin.lat, origin.lon],
            [s.lat, s.lon],
          ],
          {
            color: '#F2F5F4',
            weight: 1.5,
            opacity: 0.65,
            dashArray: '5 7',
          }
        ).addTo(group);
      }
    }

    // Crisp custom site markers
    for (const s of plottedSites) {
      const isSelected = s.deviceCode === activeDeviceCode;
      const nodeCrit = isSelected && isCritical;
      const dotColor = nodeCrit ? '#EF4444' : isSelected ? '#34D399' : '#F59E0B';
      const ringHtml = isSelected
        ? `<span style="position:absolute;inset:-10px;border-radius:9999px;border:1px dashed ${dotColor};background:${nodeCrit ? 'rgba(239,68,68,0.16)' : 'rgba(52,211,153,0.16)'};"></span>`
        : '';

      const icon = L.divIcon({
        className: 'sg-map-pin-wrapper',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `
          <div style="position:relative;display:flex;align-items:center;cursor:pointer;">
            <div style="position:relative;width:18px;height:18px;border-radius:9999px;background:#090C0B;border:2px solid ${dotColor};display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.6);">
              ${ringHtml}
              <span style="width:6px;height:6px;border-radius:9999px;background:${dotColor};"></span>
            </div>
            <div style="margin-left:8px;white-space:nowrap;padding:3px 8px;border-radius:8px;background:rgba(12,16,15,0.88);border:1px solid ${isSelected ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)'};color:#F2F5F4;font-family:'JetBrains Mono',monospace;font-size:10px;line-height:1.25;backdrop-filter:blur(8px);">
              <div style="font-weight:600;">${s.deviceCode}</div>
              <div style="color:#8C9892;font-family:'Inter',sans-serif;font-size:9px;">${s.cityLabel}</div>
            </div>
          </div>
        `,
      });

      const marker = L.marker([s.lat, s.lon], { icon }).addTo(group);
      marker.on('click', () => {
        onSelectSite(s.deviceCode);
        map.flyTo([s.lat, s.lon], 9, { duration: 1.0 });
      });
    }

    // Smooth flyTo only when user explicitly switches active site
    if (lastSelectedRef.current && lastSelectedRef.current !== activeDeviceCode && activeNode) {
      map.flyTo([activeNode.lat, activeNode.lon], 9, { duration: 1.1 });
    }
    lastSelectedRef.current = activeDeviceCode;
  }, [plottedSites, activeDeviceCode, isCritical, stage, activeNode, onSelectSite]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleResetPhilippines = () => {
    mapRef.current?.flyTo(PH_CENTER, PH_DEFAULT_ZOOM, { duration: 0.9 });
  };
  const handleFocusActiveNode = () => {
    if (!activeNode) return;
    mapRef.current?.flyTo([activeNode.lat, activeNode.lon], 10, { duration: 1.0 });
  };

  // Right-edge dual circular gauges
  const socPct = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const solarRatio = Math.min(1, latest.solarPowerW / Math.max(6, latest.solarPowerW * 1.25));
  const r = 21;
  const circ = 2 * Math.PI * r;

  return (
    <div className="relative h-full rounded-2xl bg-[#080C0B] border border-white/[0.08] overflow-hidden flex flex-col">
      {stage === 'map' ? (
        <>
          {/* Real Interactive Leaflet Map Canvas */}
          <div
            ref={mapContainerRef}
            className={`absolute inset-0 z-0 ${
              mapStyle === 'satellite' ? 'sg-leaflet-sat' : 'sg-leaflet-dark'
            }`}
          />

          {/* Subtle Radial Edge Vignette so floating UI reads razor-sharp over real terrain */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                'radial-gradient(ellipse 85% 85% at 50% 50%, transparent 45%, rgba(9,12,11,0.58) 100%)',
            }}
          />

          {/* Top-Left Editorial Title & Controls (Exact Pinterest Image #1 Traffic Management Style!) */}
          <div className="absolute top-4 left-5 z-20 pointer-events-none">
            <h2 className="font-display text-2xl sm:text-[26px] font-light tracking-[-0.03em] text-white leading-none drop-shadow">
              {lang === 'fil' ? 'Microgrid Live Map' : 'Microgrid Live Map'}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <select
                value={activeDeviceCode}
                onChange={(e) => onSelectSite(e.target.value)}
                aria-label="Map Site Selector"
                className="rounded-lg sg-float px-2.5 py-1 font-mono text-[11px] text-white focus:outline-none cursor-pointer"
              >
                {plottedSites.map((s) => (
                  <option key={s.id} value={s.deviceCode} className="bg-[#111514] text-white">
                    {s.deviceCode} · {s.cityLabel}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setMapStyle((m) => (m === 'satellite' ? 'dark' : 'satellite'))}
                className="inline-flex items-center gap-1.5 rounded-lg sg-float hover:border-white/30 px-2.5 py-1 font-mono text-[10.5px] text-white/90 transition-colors cursor-pointer"
                title="Switch Satellite Terrain vs Dark Vector Map"
              >
                <Layers className="h-3 w-3 text-[#34D399]" />
                {mapStyle === 'satellite' ? 'Satellite' : 'Dark Vector'}
              </button>

              {weather && (
                <button
                  type="button"
                  onClick={handleFocusActiveNode}
                  className="hidden md:inline-flex items-center gap-1 rounded-lg sg-float hover:border-white/30 px-2.5 py-1 font-mono text-[10.5px] text-[#B8C4BF] cursor-pointer"
                  title="Zoom to active site"
                >
                  {weather.city.name} · <strong className="text-white font-medium">{weather.current.tempC.toFixed(0)}°C</strong>
                </button>
              )}
            </div>
          </div>

          {/* Right-Edge Dual Thin Radial Gauges (Exact Pinterest Image #2 Signature!) */}
          <div className="hidden sm:flex flex-col gap-4 absolute right-4 top-1/2 -translate-y-1/2 z-20 rounded-2xl sg-float px-3 py-3.5">
            <div className="flex flex-col items-center">
              <svg width="48" height="48" viewBox="0 0 52 52" className="-rotate-90">
                <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="2.6" />
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke={socPct <= 35 ? '#EF4444' : socPct < 65 ? '#F59E0B' : '#34D399'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ - (socPct / 100) * circ}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="text-center mt-1">
                <div className="text-[9.5px] text-[#8C9892]">Battery</div>
                <div className="text-base font-light text-white leading-tight">
                  {socPct}
                  <span className="text-[10px] text-[#8C9892]">%</span>
                </div>
              </div>
            </div>

            <div className="h-px w-full bg-white/[0.08]" />

            <div className="flex flex-col items-center">
              <svg width="48" height="48" viewBox="0 0 52 52" className="-rotate-90">
                <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="2.6" />
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ - solarRatio * circ}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="text-center mt-1">
                <div className="text-[9.5px] text-[#8C9892]">Solar PV</div>
                <div className="text-base font-light text-white leading-tight">
                  {latest.solarPowerW.toFixed(1)}
                  <span className="text-[10px] text-[#8C9892]">W</span>
                </div>
              </div>
            </div>
          </div>

          {/* Floating Node Callout Card (Exact Pinterest Image #1 "Passenger Load 87% ↗"!) */}
          <button
            type="button"
            onClick={onOpenControls}
            className="hidden md:block absolute left-5 bottom-16 z-20 w-44 rounded-xl sg-float p-3 text-left hover:border-white/25 transition-colors cursor-pointer group"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-medium text-white">Battery Load</div>
                <div className="text-[10px] text-[#9AA8A2] truncate max-w-[125px]">
                  {activeNode?.cityLabel ?? 'Tacloban City, Leyte'}
                </div>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#9AA8A2] group-hover:text-white transition-colors" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-light tracking-tight text-white">
                {socPct}
                <span className="text-sm text-[#8C9892]">%</span>
              </span>
              <span className="font-mono text-[10px] text-[#34D399]">
                {analytics.netPowerW >= 0 ? '+' : ''}
                {analytics.netPowerW.toFixed(1)}W
              </span>
            </div>
          </button>

          {/* Bottom-Left Map Zoom Controls (+ | ◎ | - Exact Pinterest Image #1!) */}
          <div className="absolute left-5 bottom-3.5 z-20 inline-flex items-center rounded-full sg-float p-0.5">
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetPhilippines}
              title="Fit Full Philippines"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              className="rounded-full p-1.5 text-white/80 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      ) : stage === 'house' ? (
        <div className="flex-1 min-h-0 p-2 pb-14">
          <SolarHouseVisual
            data={data}
            lang={lang}
            canOperate={canOperate}
            onToggleZone={onToggleZone}
          />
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

      {/* Bottom Floating View Switcher Pill */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20">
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

          <span className="hidden sm:inline-flex items-center gap-1 pl-1.5 pr-2.5 text-[10px] font-mono text-[#9AA8A2]">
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
