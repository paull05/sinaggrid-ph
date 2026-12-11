import React from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
}

/**
 * Ultra-Clean Architectural Smart Solar House Cutaway
 * Unified strictly in Paul's 6-tone Emerald Palette (#051F20 -> #0B2B26 -> #163832 -> #235347 -> #8EB69B -> #DAF1DE).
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
    <div className="rounded-2xl border border-[#235347]/15 bg-white p-6 shadow-[0_2px_12px_-4px_rgba(5,31,32,0.07)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#235347]/80">
            {lang === 'fil' ? 'Live Prototype Topology' : 'Live Prototype Topology'}
          </p>
          <h2 className="text-base font-bold tracking-tight text-[#051F20] mt-0.5">
            {lang === 'fil' ? 'Smart Solar House & Relay Flow' : 'Smart Solar House & Relay Flow'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {analytics.runtimeBonusPct > 0 && (
            <span className="rounded-full bg-[#DAF1DE] border border-[#235347]/20 px-3 py-1 text-[11px] font-semibold text-[#051F20]">
              +{analytics.runtimeBonusPct}% {lang === 'fil' ? 'Runtime Saved' : 'Runtime Saved'}
            </span>
          )}
          <span className="rounded-full bg-[#051F20] px-3 py-1 font-mono text-[10px] font-semibold text-[#DAF1DE]">
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Crisp Dark-Surface Architectural Blueprint Cutaway */}
      <div className="w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#051F20] to-[#0B2B26] p-4 border border-[#235347]/45 shadow-inner">
        <svg viewBox="0 0 560 270" className="w-full h-auto">
          {/* Weather / Solar Status Badge (Top Left) */}
          <g>
            <circle
              cx="66"
              cy="48"
              r={isHarvesting ? 18 : 13}
              fill={isHarvesting ? '#DAF1DE' : '#235347'}
              opacity={isHarvesting ? '0.16' : '0.45'}
            />
            <circle
              cx="66"
              cy="48"
              r="9"
              fill={isStorm ? '#EF4444' : isHarvesting ? '#DAF1DE' : '#8EB69B'}
            />
            <text x="66" y="79" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
              {isStorm ? 'BROWNOUT' : `${latest.solarPowerW.toFixed(1)}W PV`}
            </text>
          </g>

          {/* Roof Structure */}
          <polygon points="132,102 286,28 440,102" fill="#163832" stroke="#235347" strokeWidth="1.5" />
          {/* Mounted Solar Array */}
          <polygon
            points="180,80 286,32 356,64 250,112"
            fill={isHarvesting ? '#235347' : '#0B2B26'}
            stroke={isHarvesting ? '#DAF1DE' : '#8EB69B'}
            strokeWidth="2"
          />
          <line x1="216" y1="64" x2="286" y2="96" stroke="#8EB69B" strokeWidth="0.9" opacity="0.55" />
          <line x1="252" y1="48" x2="322" y2="80" stroke="#8EB69B" strokeWidth="0.9" opacity="0.55" />
          <text x="268" y="76" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            MINI SOLAR PV
          </text>

          {/* Animated Flow: Roof Solar -> Battery Pack */}
          <path
            d="M 244 104 L 106 104 L 106 144"
            fill="none"
            stroke={isHarvesting ? '#DAF1DE' : '#235347'}
            strokeWidth="2.5"
            className={isHarvesting ? 'animate-flow' : ''}
          />

          {/* Battery Bank Module */}
          <rect
            x="48"
            y="144"
            width="104"
            height="98"
            rx="12"
            fill="#051F20"
            stroke={isThermal ? '#EF4444' : '#8EB69B'}
            strokeWidth="1.6"
          />
          <text x="100" y="164" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#8EB69B" fontFamily="monospace">
            BATTERY PACK
          </text>
          <rect x="64" y="174" width="72" height="28" rx="6" fill="#0B2B26" stroke="#163832" />
          <rect
            x="66"
            y="176"
            width={Math.max(4, (68 * latest.batterySocPct) / 100)}
            height="24"
            rx="4.5"
            fill={latest.batterySocPct <= 35 ? '#EF4444' : latest.batterySocPct < 65 ? '#8EB69B' : '#DAF1DE'}
          />
          <text
            x="100"
            y="192"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={latest.batterySocPct > 55 ? '#051F20' : '#DAF1DE'}
            fontFamily="monospace"
          >
            {Math.round(latest.batterySocPct)}%
          </text>
          <text x="100" y="219" textAnchor="middle" fontSize="9" fill={isThermal ? '#EF4444' : '#DAF1DE'} fontFamily="monospace">
            {latest.batteryVoltageV.toFixed(2)}V · {latest.tempCelsius.toFixed(1)}°C
          </text>
          <text x="100" y="233" textAnchor="middle" fontSize="8" fill="#8EB69B" fontFamily="monospace">
            {analytics.remainingWh} Wh usable
          </text>

          {/* Animated Flow: Battery -> House Load Bus */}
          <path
            d="M 152 192 L 178 192"
            fill="none"
            stroke="#8EB69B"
            strokeWidth="2.5"
            className="animate-flow"
          />

          {/* House Main Shell */}
          <rect x="178" y="102" width="236" height="140" rx="10" fill="#0B2B26" stroke="#235347" strokeWidth="1.6" />

          {/* TIER 1 CRITICAL ROOM */}
          <rect
            x="189"
            y="114"
            width="102"
            height="116"
            rx="8"
            fill={tier1?.currentState ? '#163832' : '#051F20'}
            stroke={tier1?.currentState ? '#DAF1DE' : '#235347'}
            strokeWidth="1.3"
          />
          <circle
            cx="240"
            cy="142"
            r="11"
            fill={tier1?.currentState ? '#DAF1DE' : '#235347'}
            opacity={tier1?.currentState ? '0.95' : '0.35'}
          />
          <text x="240" y="172" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 1 · CRIT
          </text>
          <text x="240" y="186" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Emergency + Wi-Fi
          </text>
          <rect x="208" y="199" width="64" height="18" rx="9" fill={tier1?.currentState ? '#DAF1DE' : '#EF4444'} />
          <text
            x="240"
            y="211"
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
            y="114"
            width="102"
            height="116"
            rx="8"
            fill={tier2?.currentState ? '#163832' : '#051F20'}
            stroke={tier2?.currentState ? '#8EB69B' : '#235347'}
            strokeWidth="1.3"
          />
          <circle
            cx="352"
            cy="142"
            r="11"
            fill={tier2?.currentState ? '#DAF1DE' : '#235347'}
            opacity={tier2?.currentState ? '0.9' : '0.3'}
          />
          <text x="352" y="172" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 2 · RLY1
          </text>
          <text x="352" y="186" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Living / Fan (G26)
          </text>
          <rect x="320" y="199" width="64" height="18" rx="9" fill={tier2?.currentState ? '#8EB69B' : '#991B1B'} />
          <text
            x="352"
            y="211"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier2?.currentState ? '#051F20' : '#FFFFFF'}
            fontFamily="monospace"
          >
            {tier2?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>

          {/* TIER 3 COMFORT PORCH (RELAY 2) */}
          <rect
            x="428"
            y="130"
            width="100"
            height="112"
            rx="10"
            fill={tier3?.currentState ? '#163832' : '#051F20'}
            stroke={tier3?.currentState ? '#8EB69B' : '#235347'}
            strokeWidth="1.3"
            strokeDasharray={tier3?.currentState ? '' : '4 3'}
          />
          <circle
            cx="478"
            cy="158"
            r="10"
            fill={tier3?.currentState ? '#DAF1DE' : '#235347'}
            opacity={tier3?.currentState ? '0.88' : '0.3'}
          />
          <text x="478" y="185" textAnchor="middle" fontSize="9" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            TIER 3 · RLY2
          </text>
          <text x="478" y="199" textAnchor="middle" fontSize="8" fill="#8EB69B">
            Porch Light (G27)
          </text>
          <rect x="446" y="211" width="64" height="18" rx="9" fill={tier3?.currentState ? '#8EB69B' : '#991B1B'} />
          <text
            x="478"
            y="223"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier3?.currentState ? '#051F20' : '#FFFFFF'}
            fontFamily="monospace"
          >
            {tier3?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>
        </svg>
      </div>
    </div>
  );
}
