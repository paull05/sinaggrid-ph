import React from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
}

/**
 * Luminous Obsidian-Emerald Architectural Smart Solar House Blueprint.
 */
export function SolarHouseVisual({ data, lang }: Props) {
  const { latest, zones, analytics } = data;
  const tier1 = zones.find((z) => z.priorityTier === 1);
  const tier2 = zones.find((z) => z.priorityTier === 2);
  const tier3 = zones.find((z) => z.priorityTier === 3);

  const isHarvesting = latest.solarPowerW >= 2.0;
  const isStorm = latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isThermal = latest.operatingMode === 'THERMAL_PROTECT';

  return (
    <div className="h-full rounded-2xl sg-glass overflow-hidden flex flex-col">
      <div className="px-5 py-3 border-b border-[#8EB69B]/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-display text-sm font-bold text-[#DAF1DE]">
            {lang === 'fil' ? 'Smart Solar House · Live Power Flow' : 'Smart Solar House · Live Power Flow'}
          </h2>
          <p className="text-[11px] text-[#8EB69B]">
            {lang === 'fil'
              ? 'Real-time daloy ng kuryente mula solar panel hanggang 3 priority zones'
              : 'Live energy flow from PV array through battery bank to all 3 priority zones'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {analytics.runtimeBonusPct > 0 && (
            <span className="rounded-lg bg-[#DAF1DE]/15 border border-[#DAF1DE]/35 px-2 py-0.5 font-mono text-[10px] font-bold text-[#DAF1DE]">
              +{analytics.runtimeBonusPct}% LIFE
            </span>
          )}
          <span
            className={`rounded-lg px-2.5 py-0.5 font-mono text-[10px] font-bold ${
              isStorm || isThermal
                ? 'bg-red-500/20 border border-red-400/50 text-red-200'
                : 'bg-[#DAF1DE] text-[#051F20]'
            }`}
          >
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Luminous Dark Architectural Blueprint Stage */}
      <div className="flex-1 min-h-0 p-3.5 bg-[#051F20]/65 flex items-center justify-center relative">
        <svg viewBox="0 0 560 264" className="w-full h-full max-h-[360px]" preserveAspectRatio="xMidYMid meet">
          <defs>
            <filter id="sgGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="pvGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isHarvesting ? '#235347' : '#0B2B26'} />
              <stop offset="100%" stopColor={isHarvesting ? '#8EB69B' : '#163832'} stopOpacity="0.65" />
            </linearGradient>
          </defs>

          {/* Subtle Blueprint Crosshair Grid */}
          <g opacity="0.14" stroke="#8EB69B" strokeWidth="0.6">
            <line x1="20" y1="100" x2="540" y2="100" strokeDasharray="3 5" />
            <line x1="20" y1="240" x2="540" y2="240" strokeDasharray="3 5" />
          </g>

          {/* Luminous Weather / PV Core Orb */}
          <g>
            <circle
              cx="66"
              cy="46"
              r={isHarvesting ? 22 : 15}
              fill={isStorm ? '#EF4444' : '#DAF1DE'}
              opacity={isHarvesting ? '0.16' : '0.10'}
            />
            <circle
              cx="66"
              cy="46"
              r="9"
              fill={isStorm ? '#EF4444' : isHarvesting ? '#DAF1DE' : '#8EB69B'}
              filter={isHarvesting || isStorm ? 'url(#sgGlow)' : undefined}
            />
            <text x="66" y="78" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
              {isStorm ? 'BROWNOUT' : `${latest.solarPowerW.toFixed(1)}W PV`}
            </text>
          </g>

          {/* Roof Architectural Silhouette */}
          <polygon points="134,100 286,28 438,100" fill="#0B2B26" stroke="#235347" strokeWidth="1.4" />

          {/* Roof-Mounted Solar Array */}
          <polygon
            points="182,78 286,32 354,64 250,110"
            fill="url(#pvGrad)"
            stroke="#DAF1DE"
            strokeWidth="1.6"
            filter={isHarvesting ? 'url(#sgGlow)' : undefined}
          />
          <line x1="217" y1="63" x2="286" y2="95" stroke="#DAF1DE" strokeWidth="0.9" opacity="0.55" />
          <line x1="252" y1="47" x2="320" y2="79" stroke="#DAF1DE" strokeWidth="0.9" opacity="0.55" />
          <text x="268" y="74" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            SOLAR PV ARRAY
          </text>

          {/* Animated Luminous Flow Conduit: Solar -> Battery */}
          <path
            d="M 244 102 L 100 102 L 100 142"
            fill="none"
            stroke="#163832"
            strokeWidth="4"
          />
          <path
            d="M 244 102 L 100 102 L 100 142"
            fill="none"
            stroke={isHarvesting ? '#DAF1DE' : '#8EB69B'}
            strokeWidth="2.2"
            className={isHarvesting ? 'animate-flow' : ''}
            filter={isHarvesting ? 'url(#sgGlow)' : undefined}
          />

          {/* Battery Bank Chamber */}
          <rect
            x="44"
            y="142"
            width="110"
            height="98"
            rx="12"
            fill="#0B2B26"
            stroke={isThermal ? '#EF4444' : '#8EB69B'}
            strokeOpacity={isThermal ? '0.9' : '0.45'}
            strokeWidth="1.4"
          />
          <text x="99" y="160" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#8EB69B" fontFamily="monospace">
            BATTERY PACK
          </text>
          <rect x="61" y="170" width="76" height="26" rx="6" fill="#051F20" stroke="#235347" />
          <rect
            x="63"
            y="172"
            width={Math.max(5, (72 * latest.batterySocPct) / 100)}
            height="22"
            rx="5"
            fill={latest.batterySocPct <= 35 ? '#EF4444' : latest.batterySocPct < 65 ? '#8EB69B' : '#DAF1DE'}
          />
          <text
            x="99"
            y="187"
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="700"
            fill={latest.batterySocPct > 45 ? '#051F20' : '#DAF1DE'}
            fontFamily="monospace"
          >
            {Math.round(latest.batterySocPct)}%
          </text>
          <text x="99" y="214" textAnchor="middle" fontSize="9" fill={isThermal ? '#FCA5A5' : '#DAF1DE'} fontFamily="monospace">
            {latest.batteryVoltageV.toFixed(2)}V · {latest.tempCelsius.toFixed(1)}°C
          </text>
          <text x="99" y="229" textAnchor="middle" fontSize="8" fill="#8EB69B" fontFamily="monospace">
            {analytics.remainingWh} Wh usable
          </text>

          {/* Animated Flow Conduit: Battery -> House Bus */}
          <path d="M 154 190 L 178 190" fill="none" stroke="#163832" strokeWidth="4" />
          <path d="M 154 190 L 178 190" fill="none" stroke="#DAF1DE" strokeWidth="2.2" className="animate-flow" />

          {/* Main House Frame */}
          <rect
            x="178"
            y="100"
            width="236"
            height="140"
            rx="12"
            fill="#0B2B26"
            stroke="#8EB69B"
            strokeOpacity="0.35"
            strokeWidth="1.3"
          />

          {/* TIER 1 CRITICAL ROOM */}
          <rect
            x="189"
            y="112"
            width="102"
            height="116"
            rx="9"
            fill={tier1?.currentState ? '#163832' : '#071D1D'}
            stroke={tier1?.currentState ? '#DAF1DE' : '#235347'}
            strokeOpacity={tier1?.currentState ? '0.65' : '0.4'}
            strokeWidth="1.2"
          />
          <circle
            cx="240"
            cy="140"
            r="10"
            fill={tier1?.currentState ? '#DAF1DE' : '#163832'}
            filter={tier1?.currentState ? 'url(#sgGlow)' : undefined}
          />
          <text x="240" y="169" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 1 · CRIT
          </text>
          <text x="240" y="183" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Emergency + Wi-Fi
          </text>
          <rect
            x="208"
            y="196"
            width="64"
            height="18"
            rx="5"
            fill={tier1?.currentState ? '#DAF1DE' : '#EF4444'}
          />
          <text
            x="240"
            y="208"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier1?.currentState ? '#051F20' : '#FFFFFF'}
            fontFamily="monospace"
          >
            {tier1?.currentState ? 'PROTECTED' : 'CUTOFF'}
          </text>

          {/* TIER 2 ESSENTIAL ROOM (RELAY 1) */}
          <rect
            x="301"
            y="112"
            width="102"
            height="116"
            rx="9"
            fill={tier2?.currentState ? '#163832' : '#051F20'}
            stroke={tier2?.currentState ? '#8EB69B' : '#235347'}
            strokeOpacity={tier2?.currentState ? '0.65' : '0.45'}
            strokeWidth="1.2"
          />
          <circle
            cx="352"
            cy="140"
            r="10"
            fill={tier2?.currentState ? '#8EB69B' : '#163832'}
            filter={tier2?.currentState ? 'url(#sgGlow)' : undefined}
          />
          <text x="352" y="169" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 2 · RLY1
          </text>
          <text x="352" y="183" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Living / Fan (G26)
          </text>
          <rect
            x="320"
            y="196"
            width="64"
            height="18"
            rx="5"
            fill={tier2?.currentState ? '#235347' : 'rgba(239,68,68,0.18)'}
            stroke={tier2?.currentState ? '#8EB69B' : '#EF4444'}
            strokeOpacity="0.6"
          />
          <text
            x="352"
            y="208"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier2?.currentState ? '#DAF1DE' : '#FCA5A5'}
            fontFamily="monospace"
          >
            {tier2?.currentState ? 'ACTIVE ON' : 'AUTO OFF'}
          </text>

          {/* TIER 3 COMFORT PORCH (RELAY 2) */}
          <rect
            x="428"
            y="128"
            width="102"
            height="112"
            rx="10"
            fill={tier3?.currentState ? '#0B2B26' : '#051F20'}
            stroke={tier3?.currentState ? '#8EB69B' : '#235347'}
            strokeOpacity={tier3?.currentState ? '0.6' : '0.4'}
            strokeWidth="1.2"
            strokeDasharray={tier3?.currentState ? '' : '4 3'}
          />
          <circle
            cx="479"
            cy="156"
            r="9.5"
            fill={tier3?.currentState ? '#8EB69B' : '#163832'}
            filter={tier3?.currentState ? 'url(#sgGlow)' : undefined}
          />
          <text x="479" y="183" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 3 · RLY2
          </text>
          <text x="479" y="197" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Porch Light (G27)
          </text>
          <rect
            x="447"
            y="209"
            width="64"
            height="18"
            rx="5"
            fill={tier3?.currentState ? '#235347' : 'rgba(239,68,68,0.18)'}
            stroke={tier3?.currentState ? '#8EB69B' : '#EF4444'}
            strokeOpacity="0.6"
          />
          <text
            x="479"
            y="221"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier3?.currentState ? '#DAF1DE' : '#FCA5A5'}
            fontFamily="monospace"
          >
            {tier3?.currentState ? 'ACTIVE ON' : 'AUTO OFF'}
          </text>
        </svg>
      </div>
    </div>
  );
}
