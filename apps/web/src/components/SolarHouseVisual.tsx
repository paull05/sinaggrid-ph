import React, { useState } from 'react';
import type { DashboardSnapshot, LoadZone } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
  canOperate?: boolean;
  onToggleZone?: (zone: LoadZone) => void;
}

/**
 * Interactive Isometric Architectural Smart Solar House Digital Twin
 * Matches the Obsidian Graphite aesthetic (#090C0B / #111514) with real-time power flow,
 * spinning living-room fan when Tier 2 is ON, illuminated porch cone when Tier 3 is ON,
 * and direct click-to-toggle relay control!
 */
export function SolarHouseVisual({ data, lang, canOperate = false, onToggleZone }: Props) {
  const [hoveredTier, setHoveredTier] = useState<number | null>(null);
  const { latest, zones, analytics } = data;
  const tier1 = zones.find((z) => z.priorityTier === 1);
  const tier2 = zones.find((z) => z.priorityTier === 2);
  const tier3 = zones.find((z) => z.priorityTier === 3);

  const isHarvesting = latest.solarPowerW >= 1.2;
  const isStorm = latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isThermal = latest.operatingMode === 'THERMAL_PROTECT';
  const socPct = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const socColor = socPct <= 35 ? '#EF4444' : socPct < 65 ? '#F59E0B' : '#34D399';
  const isHysteresisHold = (z?: LoadZone) =>
    Boolean(
      z &&
        z.priorityTier > 1 &&
        !z.currentState &&
        z.shedByAutomation &&
        !z.manualOverride &&
        !isThermal &&
        latest.batterySocPct >= z.shedBelowSocPct &&
        latest.batterySocPct < z.restoreAboveSocPct
    );

  const handleRoomClick = (z?: LoadZone) => {
    if (!z || z.priorityTier === 1 || !canOperate || !onToggleZone) return;
    onToggleZone(z);
  };

  return (
    <div className="h-full rounded-2xl bg-[#0A0E0D] border border-white/[0.07] overflow-hidden flex flex-col">
      {/* Top Minimal Architectural Bar */}
      <div className="px-4 py-2.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#0E1211]">
        <div>
          <h2 className="font-display text-sm font-medium text-white">
            {lang === 'fil' ? 'Solar House Digital Twin' : 'Solar House Digital Twin'}
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#7C8883]">
            Solar {latest.solarPowerW.toFixed(1)}W <span className="text-[#4D5954]">·</span>{' '}
            Battery {socPct}% <span className="text-[#4D5954]">·</span>{' '}
            Load {latest.loadPowerW.toFixed(1)}W
          </p>
          <p className="mt-0.5 text-[10.5px] text-[#7C8883]">
            {canOperate
              ? lang === 'fil'
                ? 'Pumili ng load zone sa bahay para kontrolin ang relay'
                : 'Select a load zone on the house to control its relay'
              : lang === 'fil'
              ? 'Live telemetry · read-only view'
              : 'Live telemetry · read-only view'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {analytics.runtimeBonusPct > 0 && (
            <span className="rounded-md bg-[#34D399]/12 border border-[#34D399]/30 px-2 py-0.5 font-mono text-[10px] text-[#34D399]">
              +{analytics.runtimeBonusPct}% LIFE
            </span>
          )}
          <span
            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-medium ${
              isStorm || isThermal
                ? 'bg-red-500/15 border border-red-500/35 text-red-300'
                : 'bg-white/[0.08] text-white'
            }`}
          >
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Isometric Digital Twin Architectural Canvas */}
      <div className="flex-1 min-h-0 px-3 py-2 flex items-center justify-center relative bg-[#090C0B]">
        <svg
          viewBox="0 0 760 360"
          className="w-full h-full max-h-[380px] select-none"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Subtle Architectural Ground Isometric Grid */}
            <pattern id="isoGrid" width="32" height="18.5" patternUnits="userSpaceOnUse">
              <path
                d="M 16 0 L 32 9.25 L 16 18.5 L 0 9.25 Z"
                fill="none"
                stroke="rgba(255,255,255,0.035)"
                strokeWidth="0.7"
              />
            </pattern>

            {/* Solar Panel Metallic Gradient */}
            <linearGradient id="solarPanelGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isHarvesting ? '#174A3B' : '#141B19'} />
              <stop offset="50%" stopColor={isHarvesting ? '#0E2E25' : '#101514'} />
              <stop offset="100%" stopColor={isHarvesting ? '#1F614E' : '#161D1B'} />
            </linearGradient>

            {/* Porch Light Cone Gradient */}
            <linearGradient id="porchBeam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.0" />
            </linearGradient>

            {/* Room Interior Illumination Gradients */}
            <linearGradient id="roomT1Glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.04" />
            </linearGradient>
            <linearGradient id="roomT2Glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E2F5EC" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Subtle Isometric Ground Plane */}
          <polygon
            points="380,46 720,218 380,348 40,218"
            fill="url(#isoGrid)"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />

          {/* ==================== SOLAR SOURCE ORB & RAYS (TOP LEFT) ==================== */}
          <g>
            <circle
              cx="118"
              cy="58"
              r={isHarvesting ? 26 : 16}
              fill={isStorm ? '#EF4444' : '#34D399'}
              opacity={isHarvesting ? 0.12 : 0.08}
            />
            <circle
              cx="118"
              cy="58"
              r={isHarvesting ? 11 : 7}
              fill={isStorm ? '#EF4444' : isHarvesting ? '#34D399' : '#64748B'}
            />
            {isHarvesting && !isStorm && (
              <g stroke="#34D399" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 5" className="animate-flow">
                <line x1="138" y1="66" x2="292" y2="96" />
                <line x1="134" y1="74" x2="262" y2="112" />
              </g>
            )}
            <text x="118" y="96" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#F2F5F4" fontFamily="JetBrains Mono, monospace">
              {isStorm ? 'STORM / LOW PV' : `${latest.solarPowerW.toFixed(1)}W SOLAR`}
            </text>
            <text x="118" y="109" textAnchor="middle" fontSize="8.5" fill="#7C8883" fontFamily="JetBrains Mono, monospace">
              {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
            </text>
          </g>

          {/* ==================== ARCHITECTURAL BASE FOUNDATION SLAB ==================== */}
          {/* Main House Floor Slab */}
          <polygon
            points="178,284 558,284 574,296 162,296"
            fill="#141918"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
          {/* Extended Porch Deck Slab */}
          <polygon
            points="558,284 686,284 696,296 574,296"
            fill="#111514"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1"
          />

          {/* ==================== UTILITY WALL: POWERWALL BATTERY + ESP32 NODE (LEFT SIDE) ==================== */}
          <g>
            {/* Exterior Utility Panel Mounting Box */}
            <rect
              x="54"
              y="148"
              width="106"
              height="136"
              rx="10"
              fill="#111514"
              stroke={isThermal ? '#EF4444' : 'rgba(255,255,255,0.14)'}
              strokeWidth="1.2"
            />
            <text x="107" y="166" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#7C8883" fontFamily="JetBrains Mono, monospace">
              POWERWALL PACK
            </text>

            {/* Vertical Battery Capacity Pillar */}
            <rect x="70" y="176" width="22" height="68" rx="4" fill="#090C0B" stroke="rgba(255,255,255,0.10)" />
            <rect
              x="72"
              y={178 + (64 * (100 - socPct)) / 100}
              width="18"
              height={Math.max(4, (64 * socPct) / 100)}
              rx="3"
              fill={socColor}
            />

            {/* Live Battery Numbers */}
            <text x="102" y="198" fontSize="18" fontWeight="300" fill="#FFFFFF" fontFamily="Inter, sans-serif">
              {socPct}%
            </text>
            <text x="102" y="214" fontSize="8.5" fill="#9AA8A2" fontFamily="JetBrains Mono, monospace">
              {latest.batteryVoltageV.toFixed(2)}V
            </text>
            <text x="102" y="227" fontSize="8.5" fill={isThermal ? '#FCA5A5' : '#7C8883'} fontFamily="JetBrains Mono, monospace">
              {latest.tempCelsius.toFixed(1)}°C
            </text>
            <text x="102" y="240" fontSize="8" fill="#34D399" fontFamily="JetBrains Mono, monospace">
              {analytics.remainingWh}Wh
            </text>

            {/* Mounted ESP32 Edge Controller Strip */}
            <rect x="64" y="252" width="86" height="22" rx="5" fill="#090C0B" stroke="rgba(255,255,255,0.10)" />
            <circle cx="74" cy="263" r="2.8" fill="#34D399" />
            <text x="82" y="266" fontSize="8" fontWeight="600" fill="#D5DDD9" fontFamily="JetBrains Mono, monospace">
              ESP32-LIVE
            </text>
          </g>

          {/* ==================== CLEAN SYMMETRICAL ARCHITECTURAL GABLE ROOF + FLUSH SOLAR ARRAY ==================== */}
          {/* Main Pitched Roof Structure (Cleanly Aligned Over Main House x=166..576) */}
          <polygon
            points="162,144 371,52 580,144"
            fill="#121716"
            stroke="rgba(255,255,255,0.20)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Subtle Inner Architectural Roof Truss / Eave Highlight */}
          <polygon
            points="184,142 371,62 558,142"
            fill="#0D1110"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="1"
          />
          {/* Clean Horizontal Eave Fascia Beam */}
          <rect
            x="160"
            y="138"
            width="422"
            height="7"
            rx="2"
            fill="#1A211F"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />

          {/* Symmetrical Rooftop Photovoltaic Solar Panel Array (Mounted Cleanly on Roof Pitch) */}
          <polygon
            points="232,126 371,66 510,126"
            fill="url(#solarPanelGrad)"
            stroke={isHarvesting ? '#34D399' : 'rgba(255,255,255,0.26)'}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Crisp Solar Cell Grid Lines */}
          <g stroke="rgba(255,255,255,0.18)" strokeWidth="0.8">
            <line x1="371" y1="66" x2="371" y2="126" />
            <line x1="324" y1="86" x2="324" y2="126" />
            <line x1="418" y1="86" x2="418" y2="126" />
            <line x1="278" y1="106" x2="464" y2="106" />
          </g>
          <text
            x="371"
            y="120"
            textAnchor="middle"
            fontSize="8"
            fontWeight="600"
            fill={isHarvesting ? '#DAF1DE' : '#7C8883'}
            fontFamily="JetBrains Mono, monospace"
          >
            SOLAR PV ARRAY
          </text>

          {/* Animated Conduit: Solar Array -> Powerwall */}
          <path d="M 232 122 L 107 122 L 107 148" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="3.5" />
          <path
            d="M 232 122 L 107 122 L 107 148"
            fill="none"
            stroke={isHarvesting ? '#34D399' : '#5B6661'}
            strokeWidth="2"
            className={isHarvesting ? 'animate-flow' : ''}
          />

          {/* ==================== MAIN HOUSE CUTAWAY STRUCTURE ==================== */}
          <rect
            x="184"
            y="142"
            width="374"
            height="142"
            fill="#0D1110"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1.2"
          />
          {/* Interior Dividing Wall between Room 1 (Tier 1) and Room 2 (Tier 2) */}
          <line x1="366" y1="142" x2="366" y2="284" stroke="rgba(255,255,255,0.14)" strokeWidth="1.4" />

          {/* ==================== ROOM 1: TIER 1 CRITICAL CORE (EMERGENCY + WI-FI) ==================== */}
          <g
            onMouseEnter={() => setHoveredTier(1)}
            onMouseLeave={() => setHoveredTier(null)}
          >
            <rect
              x="186"
              y="144"
              width="178"
              height="138"
              fill={tier1?.currentState ? 'url(#roomT1Glow)' : '#090C0B'}
            />

            {/* Architectural Ceiling Emergency Bar Light */}
            <rect
              x="246"
              y="148"
              width="58"
              height="5"
              rx="2.5"
              fill={tier1?.currentState ? '#34D399' : '#262E2B'}
            />

            {/* Minimalist Wi-Fi Router & Signal Waves */}
            <g transform="translate(245, 194)">
              <rect x="10" y="26" width="40" height="10" rx="3" fill="#18201E" stroke="rgba(255,255,255,0.2)" />
              <line x1="20" y1="26" x2="17" y2="12" stroke="#9AA8A2" strokeWidth="1.4" />
              <line x1="40" y1="26" x2="43" y2="12" stroke="#9AA8A2" strokeWidth="1.4" />
              <circle cx="24" cy="31" r="1.6" fill={tier1?.currentState ? '#34D399' : '#EF4444'} />
              <circle cx="31" cy="31" r="1.6" fill={tier1?.currentState ? '#34D399' : '#5B6661'} />
              {tier1?.currentState && (
                <g fill="none" stroke="#34D399" strokeWidth="1.3" strokeLinecap="round" opacity="0.8">
                  <path d="M 22 7 Q 30 0 38 7" />
                  <path d="M 16 2 Q 30 -9 44 2" opacity="0.5" />
                </g>
              )}
            </g>

            {/* Desk Silhouette */}
            <line x1="214" y1="236" x2="334" y2="236" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
            <line x1="226" y1="236" x2="226" y2="278" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />
            <line x1="322" y1="236" x2="322" y2="278" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />

            {/* Room 1 Label Pill */}
            <text x="198" y="166" fontSize="9" fontWeight="600" fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">
              TIER 1 · CRITICAL
            </text>
            <text x="198" y="178" fontSize="8.5" fill="#8C9892" fontFamily="Inter, sans-serif">
              Emergency Light &amp; Wi-Fi
            </text>
            <rect
              x="198"
              y="256"
              width="74"
              height="18"
              rx="4"
              fill={tier1?.currentState ? 'rgba(52,211,153,0.18)' : 'rgba(239,68,68,0.18)'}
              stroke={tier1?.currentState ? 'rgba(52,211,153,0.45)' : 'rgba(239,68,68,0.45)'}
            />
            <text
              x="235"
              y="268"
              textAnchor="middle"
              fontSize="8"
              fontWeight="600"
              fill={tier1?.currentState ? '#34D399' : '#FCA5A5'}
              fontFamily="JetBrains Mono, monospace"
            >
              {tier1?.currentState ? 'PROTECTED' : 'CUTOFF'}
            </text>
          </g>

          {/* ==================== ROOM 2: TIER 2 ESSENTIAL LIVING ROOM / FAN (CLICKABLE!) ==================== */}
          <g
            onClick={() => handleRoomClick(tier2)}
            onMouseEnter={() => setHoveredTier(2)}
            onMouseLeave={() => setHoveredTier(null)}
            className={canOperate ? 'cursor-pointer' : ''}
          >
            <rect
              x="368"
              y="144"
              width="188"
              height="138"
              fill={tier2?.currentState ? 'url(#roomT2Glow)' : '#080B0A'}
              stroke={hoveredTier === 2 ? 'rgba(255,255,255,0.35)' : 'none'}
              strokeWidth="1.2"
            />

            {/* Recessed Ceiling LED Bar Light (Positioned Cleanly on Right Side — Zero Text Overlap!) */}
            <rect
              x="484"
              y="149"
              width="52"
              height="5"
              rx="2.5"
              fill={tier2?.currentState ? '#F2F5F4' : '#262E2B'}
            />

            {/* Animated Stand Fan (Spins when Tier 2 is ON, Stops when Auto-OFF!) */}
            <g transform="translate(490, 186)">
              {/* Fan Cage */}
              <circle
                cx="22"
                cy="22"
                r="19"
                fill="#0D1110"
                stroke={tier2?.currentState ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)'}
                strokeWidth="1.2"
              />
              {/* Rotating Fan Blades */}
              <g className={tier2?.currentState ? 'animate-fan-spin' : ''}>
                <ellipse cx="22" cy="11" rx="3.8" ry="8.5" fill={tier2?.currentState ? '#34D399' : '#35403C'} />
                <ellipse cx="22" cy="33" rx="3.8" ry="8.5" fill={tier2?.currentState ? '#34D399' : '#35403C'} />
                <ellipse cx="11" cy="22" rx="8.5" ry="3.8" fill={tier2?.currentState ? '#34D399' : '#35403C'} />
                <ellipse cx="33" cy="22" rx="8.5" ry="3.8" fill={tier2?.currentState ? '#34D399' : '#35403C'} />
                <circle cx="22" cy="22" r="3.2" fill="#F2F5F4" />
              </g>
              {/* Fan Stand */}
              <line x1="22" y1="41" x2="22" y2="86" stroke="rgba(255,255,255,0.20)" strokeWidth="2.4" />
              <line x1="8" y1="86" x2="36" y2="86" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Minimal Sofa Silhouette */}
            <rect x="386" y="242" width="78" height="22" rx="4" fill="#161C1A" stroke="rgba(255,255,255,0.12)" />
            <rect x="386" y="232" width="78" height="12" rx="3" fill="#111615" stroke="rgba(255,255,255,0.10)" />

            <text x="380" y="166" fontSize="9" fontWeight="600" fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">
              TIER 2 · RELAY 1
            </text>
            <text x="380" y="178" fontSize="8.5" fill="#8C9892" fontFamily="Inter, sans-serif">
              Living / Fan (GPIO 26)
            </text>

            <rect
              x="380"
              y="190"
              width="78"
              height="18"
              rx="4"
              fill={tier2?.currentState ? 'rgba(52,211,153,0.16)' : 'rgba(239,68,68,0.16)'}
              stroke={tier2?.currentState ? 'rgba(52,211,153,0.45)' : 'rgba(239,68,68,0.45)'}
            />
            <text
              x="419"
              y="202"
              textAnchor="middle"
              fontSize="8"
              fontWeight="600"
              fill={tier2?.currentState ? '#34D399' : '#FCA5A5'}
              fontFamily="JetBrains Mono, monospace"
            >
              {tier2?.currentState ? 'ACTIVE ON' : isHysteresisHold(tier2) ? 'HYST HOLD' : 'AUTO-OFF'}
            </text>
            <text x="380" y="221" fontSize="8" fill="#7C8883" fontFamily="JetBrains Mono, monospace">
              {isHysteresisHold(tier2)
                ? `Holds until ≥${tier2?.restoreAboveSocPct ?? 50}%`
                : `OFF <${tier2?.shedBelowSocPct ?? 40}% · ~${tier2?.estimatedWatts.toFixed(1) ?? '1.6'}W`}
            </text>
          </g>

          {/* ==================== ROOM 3: TIER 3 EXTERIOR PORCH & LIGHT BEAM (CLICKABLE!) ==================== */}
          <g
            onClick={() => handleRoomClick(tier3)}
            onMouseEnter={() => setHoveredTier(3)}
            onMouseLeave={() => setHoveredTier(null)}
            className={canOperate ? 'cursor-pointer' : ''}
          >
            {/* Porch Canopy Roof Overhang */}
            <polygon
              points="558,158 688,166 688,174 558,168"
              fill="#161C1A"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1"
            />
            {/* Porch Support Column */}
            <line x1="674" y1="174" x2="674" y2="284" stroke="rgba(255,255,255,0.22)" strokeWidth="2.8" />

            {/* Clickable Hit Area */}
            <rect
              x="560"
              y="168"
              width="126"
              height="116"
              fill="transparent"
              stroke={hoveredTier === 3 ? 'rgba(255,255,255,0.3)' : 'none'}
              strokeDasharray="3 3"
            />

            {/* Soft Porch Light Beam Cone (Only visible when Tier 3 is ON!) */}
            {tier3?.currentState && (
              <polygon points="614,174 630,174 668,284 574,284" fill="url(#porchBeam)" />
            )}

            {/* Porch Ceiling Sconce Lamp */}
            <rect
              x="612"
              y="170"
              width="20"
              height="6"
              rx="2"
              fill={tier3?.currentState ? '#FDE68A' : '#262E2B'}
            />

            {/* Porch Label & Status */}
            <text x="622" y="206" textAnchor="middle" fontSize="9" fontWeight="600" fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">
              TIER 3 · RELAY 2
            </text>
            <text x="622" y="218" textAnchor="middle" fontSize="8.5" fill="#8C9892" fontFamily="Inter, sans-serif">
              Porch Light (G27)
            </text>
            <rect
              x="584"
              y="228"
              width="76"
              height="18"
              rx="4"
              fill={tier3?.currentState ? 'rgba(52,211,153,0.16)' : 'rgba(239,68,68,0.16)'}
              stroke={tier3?.currentState ? 'rgba(52,211,153,0.45)' : 'rgba(239,68,68,0.45)'}
            />
            <text
              x="622"
              y="240"
              textAnchor="middle"
              fontSize="8"
              fontWeight="600"
              fill={tier3?.currentState ? '#34D399' : '#FCA5A5'}
              fontFamily="JetBrains Mono, monospace"
            >
              {tier3?.currentState ? 'ACTIVE ON' : isHysteresisHold(tier3) ? 'HYST HOLD' : 'AUTO-OFF'}
            </text>
            <text x="622" y="260" textAnchor="middle" fontSize="8" fill="#7C8883" fontFamily="JetBrains Mono, monospace">
              {isHysteresisHold(tier3)
                ? `Holds until ≥${tier3?.restoreAboveSocPct ?? 75}%`
                : `OFF <${tier3?.shedBelowSocPct ?? 65}% · ~${tier3?.estimatedWatts.toFixed(1) ?? '1.4'}W`}
            </text>
          </g>

          {/* ==================== UNDER-SLAB LIVE DC DISTRIBUTION BUS CONDUITS ==================== */}
          {/* Main Bus from Powerwall -> Under House */}
          <path d="M 160 220 L 184 220" fill="none" stroke="#F2F5F4" strokeWidth="2" className="animate-flow" />

          {/* Bus Conduit -> Tier 1 (Always Connected) */}
          <path
            d="M 107 284 L 107 314 L 274 314 L 274 284"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.8"
            className={tier1?.currentState ? 'animate-flow' : ''}
          />

          {/* Bus Conduit -> Tier 2 (Animates when ON, Broken Dashed Dim when OFF) */}
          <path
            d="M 274 314 L 460 314 L 460 284"
            fill="none"
            stroke={tier2?.currentState ? '#F2F5F4' : 'rgba(239,68,68,0.35)'}
            strokeWidth="1.6"
            strokeDasharray={tier2?.currentState ? undefined : '2 5'}
            className={tier2?.currentState ? 'animate-flow' : ''}
          />

          {/* Bus Conduit -> Tier 3 (Animates when ON, Broken Dashed Dim when OFF) */}
          <path
            d="M 460 314 L 622 314 L 622 284"
            fill="none"
            stroke={tier3?.currentState ? '#FDE68A' : 'rgba(239,68,68,0.35)'}
            strokeWidth="1.6"
            strokeDasharray={tier3?.currentState ? undefined : '2 5'}
            className={tier3?.currentState ? 'animate-flow' : ''}
          />

          {/* Junction Nodes along Under-Slab Bus */}
          <circle cx="274" cy="314" r="3.5" fill="#34D399" />
          <circle cx="460" cy="314" r="3.5" fill={tier2?.currentState ? '#F2F5F4' : '#EF4444'} />
          <circle cx="622" cy="314" r="3.5" fill={tier3?.currentState ? '#FDE68A' : '#EF4444'} />

          <text x="380" y="334" textAnchor="middle" fontSize="8.5" fill="#5B6661" fontFamily="JetBrains Mono, monospace">
            3-TIER PRIORITY DC MICROGRID DISTRIBUTION BUS · AUTO-SHED HYSTERESIS ENABLED
          </text>
        </svg>
      </div>
    </div>
  );
}
