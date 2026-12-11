import React from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
}

/**
 * Clean Light Architectural Blueprint of Paul's Miniature Smart Solar House.
 * Harmonizes all 6 emerald swatches (#051F20, #0B2B26, #163832, #235347, #8EB69B, #DAF1DE)
 * without heavy dark walls or unnecessary shadows.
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
    <div className="rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)] overflow-hidden">
      <div className="px-6 py-4 border-b border-[#D4E6D9] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#051F20]">
            {lang === 'fil' ? 'Smart Solar House — Live Relay Topology' : 'Smart Solar House — Live Relay Topology'}
          </h2>
          <p className="text-[11px] text-[#235347]/80 mt-0.5">
            {lang === 'fil'
              ? 'Real-time power flow mula mini solar panel hanggang 2-relay priority zones'
              : 'Real-time power flow from mini solar panel through battery to 2-relay priority zones'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {analytics.runtimeBonusPct > 0 && (
            <span className="rounded-md bg-[#DAF1DE] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#051F20]">
              +{analytics.runtimeBonusPct}% RUNTIME
            </span>
          )}
          <span className="rounded-md bg-[#0B2B26] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#DAF1DE]">
            {latest.operatingMode.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Crisp Architectural Light Blueprint Stage */}
      <div className="p-5 bg-[#F6FAF7]">
        <svg viewBox="0 0 560 264" className="w-full h-auto">
          {/* Weather / PV Status Indicator */}
          <g>
            <circle
              cx="66"
              cy="46"
              r={isHarvesting ? 18 : 13}
              fill={isHarvesting ? '#DAF1DE' : '#E7EFEA'}
            />
            <circle
              cx="66"
              cy="46"
              r="8"
              fill={isStorm ? '#B91C1C' : isHarvesting ? '#235347' : '#8EB69B'}
            />
            <text x="66" y="76" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0B2B26" fontFamily="monospace">
              {isStorm ? 'BROWNOUT' : `${latest.solarPowerW.toFixed(1)}W PV`}
            </text>
          </g>

          {/* Roof Silhouette */}
          <polygon points="134,100 286,28 438,100" fill="#0B2B26" />
          {/* Roof-Mounted Mini Solar Panel */}
          <polygon
            points="182,78 286,32 354,64 250,110"
            fill={isHarvesting ? '#235347' : '#163832'}
            stroke="#DAF1DE"
            strokeWidth="1.6"
          />
          <line x1="217" y1="63" x2="286" y2="95" stroke="#8EB69B" strokeWidth="0.9" opacity="0.65" />
          <line x1="252" y1="47" x2="320" y2="79" stroke="#8EB69B" strokeWidth="0.9" opacity="0.65" />
          <text x="268" y="74" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            MINI SOLAR PV
          </text>

          {/* Animated Flow Line: Solar -> Battery */}
          <path
            d="M 244 102 L 100 102 L 100 142"
            fill="none"
            stroke={isHarvesting ? '#235347' : '#8EB69B'}
            strokeWidth="2.2"
            className={isHarvesting ? 'animate-flow' : ''}
          />

          {/* Battery Bank Module */}
          <rect
            x="48"
            y="142"
            width="104"
            height="98"
            rx="10"
            fill="#FFFFFF"
            stroke={isThermal ? '#B91C1C' : '#0B2B26'}
            strokeWidth="1.4"
          />
          <text x="100" y="161" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#235347" fontFamily="monospace">
            BATTERY PACK
          </text>
          <rect x="64" y="171" width="72" height="26" rx="5" fill="#F4FAF5" stroke="#DCE8E0" />
          <rect
            x="66"
            y="173"
            width={Math.max(4, (68 * latest.batterySocPct) / 100)}
            height="22"
            rx="4"
            fill={latest.batterySocPct <= 35 ? '#B91C1C' : latest.batterySocPct < 65 ? '#8EB69B' : '#235347'}
          />
          <text
            x="100"
            y="188"
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="700"
            fill={latest.batterySocPct > 52 ? '#FFFFFF' : '#051F20'}
            fontFamily="monospace"
          >
            {Math.round(latest.batterySocPct)}%
          </text>
          <text x="100" y="215" textAnchor="middle" fontSize="9" fill={isThermal ? '#B91C1C' : '#051F20'} fontFamily="monospace">
            {latest.batteryVoltageV.toFixed(2)}V · {latest.tempCelsius.toFixed(1)}°C
          </text>
          <text x="100" y="229" textAnchor="middle" fontSize="8" fill="#235347" fontFamily="monospace">
            {analytics.remainingWh} Wh usable
          </text>

          {/* Animated Flow Line: Battery -> House Bus */}
          <path
            d="M 152 190 L 178 190"
            fill="none"
            stroke="#235347"
            strokeWidth="2.2"
            className="animate-flow"
          />

          {/* Main House Frame */}
          <rect x="178" y="100" width="236" height="140" rx="8" fill="#FFFFFF" stroke="#0B2B26" strokeWidth="1.4" />

          {/* TIER 1 CRITICAL ROOM */}
          <rect
            x="189"
            y="112"
            width="102"
            height="116"
            rx="7"
            fill={tier1?.currentState ? '#DAF1DE' : '#F4FAF5'}
            stroke={tier1?.currentState ? '#235347' : '#DCE8E0'}
            strokeWidth="1.2"
          />
          <circle
            cx="240"
            cy="140"
            r="10"
            fill={tier1?.currentState ? '#0B2B26' : '#DCE8E0'}
          />
          <text x="240" y="169" textAnchor="middle" fontSize="9" fontWeight="700" fill="#051F20" fontFamily="monospace">
            TIER 1 · CRIT
          </text>
          <text x="240" y="183" textAnchor="middle" fontSize="8" fill="#163832">
            Emergency + Wi-Fi
          </text>
          <rect x="208" y="196" width="64" height="18" rx="5" fill={tier1?.currentState ? '#0B2B26' : '#B91C1C'} />
          <text x="240" y="208" textAnchor="middle" fontSize="8" fontWeight="700" fill="#DAF1DE" fontFamily="monospace">
            {tier1?.currentState ? 'PROTECTED' : 'CUTOFF'}
          </text>

          {/* TIER 2 ESSENTIAL ROOM (RELAY 1) */}
          <rect
            x="301"
            y="112"
            width="102"
            height="116"
            rx="7"
            fill={tier2?.currentState ? '#EDF7F0' : '#F8FAFC'}
            stroke={tier2?.currentState ? '#8EB69B' : '#DCE8E0'}
            strokeWidth="1.2"
          />
          <circle
            cx="352"
            cy="140"
            r="10"
            fill={tier2?.currentState ? '#235347' : '#DCE8E0'}
          />
          <text x="352" y="169" textAnchor="middle" fontSize="9" fontWeight="700" fill="#051F20" fontFamily="monospace">
            TIER 2 · RLY1
          </text>
          <text x="352" y="183" textAnchor="middle" fontSize="8" fill="#235347">
            Living / Fan (G26)
          </text>
          <rect x="320" y="196" width="64" height="18" rx="5" fill={tier2?.currentState ? '#235347' : '#FEF2F2'} stroke={tier2?.currentState ? 'none' : '#FECACA'} />
          <text
            x="352"
            y="208"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier2?.currentState ? '#DAF1DE' : '#B91C1C'}
            fontFamily="monospace"
          >
            {tier2?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>

          {/* TIER 3 COMFORT PORCH (RELAY 2) */}
          <rect
            x="428"
            y="128"
            width="100"
            height="112"
            rx="8"
            fill={tier3?.currentState ? '#EDF7F0' : '#FFFFFF'}
            stroke={tier3?.currentState ? '#8EB69B' : '#DCE8E0'}
            strokeWidth="1.2"
            strokeDasharray={tier3?.currentState ? '' : '4 3'}
          />
          <circle
            cx="478"
            cy="156"
            r="9.5"
            fill={tier3?.currentState ? '#235347' : '#DCE8E0'}
          />
          <text x="478" y="183" textAnchor="middle" fontSize="9" fontWeight="700" fill="#051F20" fontFamily="monospace">
            TIER 3 · RLY2
          </text>
          <text x="478" y="197" textAnchor="middle" fontSize="8" fill="#235347">
            Porch Light (G27)
          </text>
          <rect x="446" y="209" width="64" height="18" rx="5" fill={tier3?.currentState ? '#235347' : '#FEF2F2'} stroke={tier3?.currentState ? 'none' : '#FECACA'} />
          <text
            x="478"
            y="221"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={tier3?.currentState ? '#DAF1DE' : '#B91C1C'}
            fontFamily="monospace"
          >
            {tier3?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>
        </svg>
      </div>
    </div>
  );
}
