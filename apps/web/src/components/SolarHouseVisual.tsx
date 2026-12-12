import React from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
}

export function SolarHouseVisual({ data, lang }: Props) {
  const { latest, zones, analytics } = data;
  const tier1 = zones.find((z) => z.priorityTier === 1);
  const tier2 = zones.find((z) => z.priorityTier === 2);
  const tier3 = zones.find((z) => z.priorityTier === 3);

  const isHarvesting = latest.solarPowerW >= 2.0;
  const isStorm = latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isThermal = latest.operatingMode === 'THERMAL_PROTECT';

  return (
    <div className="h-full rounded-2xl sg-card overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-xs font-medium text-white">
            {lang === 'fil' ? 'Smart Solar House · Live Power Flow' : 'Smart Solar House · Live Power Flow'}
          </h2>
          <p className="text-[10.5px] text-[#7C8883]">
            {lang === 'fil'
              ? 'Daloy ng kuryente mula solar panel hanggang 3 priority zones'
              : 'Live energy topology from PV array through battery pack to 3 priority zones'}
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

      <div className="flex-1 min-h-0 p-3 bg-[#090C0B] flex items-center justify-center">
        <svg viewBox="0 0 560 264" className="w-full h-full max-h-[340px]" preserveAspectRatio="xMidYMid meet">
          <g opacity="0.08" stroke="#FFFFFF" strokeWidth="0.6">
            <line x1="20" y1="100" x2="540" y2="100" strokeDasharray="3 5" />
            <line x1="20" y1="240" x2="540" y2="240" strokeDasharray="3 5" />
          </g>

          <g>
            <circle cx="66" cy="46" r={isHarvesting ? 18 : 13} fill={isStorm ? '#EF4444' : '#34D399'} opacity="0.14" />
            <circle cx="66" cy="46" r="7.5" fill={isStorm ? '#EF4444' : isHarvesting ? '#34D399' : '#7C8883'} />
            <text x="66" y="76" textAnchor="middle" fontSize="9.5" fontWeight="500" fill="#F2F5F4" fontFamily="monospace">
              {isStorm ? 'BROWNOUT' : `${latest.solarPowerW.toFixed(1)}W PV`}
            </text>
          </g>

          <polygon points="134,100 286,28 438,100" fill="#111514" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
          <polygon
            points="182,78 286,32 354,64 250,110"
            fill={isHarvesting ? '#13352B' : '#161B19'}
            stroke={isHarvesting ? '#34D399' : 'rgba(255,255,255,0.28)'}
            strokeWidth="1.3"
          />
          <line x1="217" y1="63" x2="286" y2="95" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
          <line x1="252" y1="47" x2="320" y2="79" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
          <text x="268" y="74" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#F2F5F4" fontFamily="monospace">
            SOLAR PV ARRAY
          </text>

          <path d="M 244 102 L 100 102 L 100 142" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="3" />
          <path
            d="M 244 102 L 100 102 L 100 142"
            fill="none"
            stroke={isHarvesting ? '#34D399' : '#7C8883'}
            strokeWidth="1.8"
            className={isHarvesting ? 'animate-flow' : ''}
          />

          <rect
            x="44"
            y="142"
            width="110"
            height="98"
            rx="10"
            fill="#111514"
            stroke={isThermal ? '#EF4444' : 'rgba(255,255,255,0.12)'}
            strokeWidth="1.2"
          />
          <text x="99" y="160" textAnchor="middle" fontSize="8.5" fill="#7C8883" fontFamily="monospace">
            BATTERY PACK
          </text>
          <rect x="61" y="170" width="76" height="24" rx="5" fill="#090C0B" stroke="rgba(255,255,255,0.08)" />
          <rect
            x="63"
            y="172"
            width={Math.max(5, (72 * latest.batterySocPct) / 100)}
            height="20"
            rx="4"
            fill={latest.batterySocPct <= 35 ? '#EF4444' : latest.batterySocPct < 65 ? '#F59E0B' : '#34D399'}
          />
          <text
            x="99"
            y="186"
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill={latest.batterySocPct > 45 ? '#090C0B' : '#F2F5F4'}
            fontFamily="monospace"
          >
            {Math.round(latest.batterySocPct)}%
          </text>
          <text x="99" y="213" textAnchor="middle" fontSize="9" fill={isThermal ? '#FCA5A5' : '#F2F5F4'} fontFamily="monospace">
            {latest.batteryVoltageV.toFixed(2)}V · {latest.tempCelsius.toFixed(1)}°C
          </text>
          <text x="99" y="228" textAnchor="middle" fontSize="8" fill="#7C8883" fontFamily="monospace">
            {analytics.remainingWh} Wh usable
          </text>

          <path d="M 154 190 L 178 190" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="3" />
          <path d="M 154 190 L 178 190" fill="none" stroke="#F2F5F4" strokeWidth="1.6" className="animate-flow" />

          <rect x="178" y="100" width="236" height="140" rx="10" fill="#111514" stroke="rgba(255,255,255,0.10)" strokeWidth="1.2" />

          {/* TIER 1 */}
          <rect
            x="189"
            y="112"
            width="102"
            height="116"
            rx="8"
            fill={tier1?.currentState ? '#151D1A' : '#0D100F'}
            stroke={tier1?.currentState ? 'rgba(52,211,153,0.45)' : 'rgba(255,255,255,0.08)'}
            strokeWidth="1"
          />
          <circle cx="240" cy="140" r="8" fill={tier1?.currentState ? '#34D399' : '#2D3532'} />
          <text x="240" y="168" textAnchor="middle" fontSize="9" fontWeight="600" fill="#F2F5F4" fontFamily="monospace">
            TIER 1 · CRIT
          </text>
          <text x="240" y="182" textAnchor="middle" fontSize="8" fill="#7C8883">
            Emergency + Wi-Fi
          </text>
          <rect x="208" y="196" width="64" height="18" rx="4" fill={tier1?.currentState ? '#34D399' : '#EF4444'} />
          <text x="240" y="208" textAnchor="middle" fontSize="8" fontWeight="700" fill="#090C0B" fontFamily="monospace">
            {tier1?.currentState ? 'PROTECTED' : 'CUTOFF'}
          </text>

          {/* TIER 2 */}
          <rect
            x="301"
            y="112"
            width="102"
            height="116"
            rx="8"
            fill={tier2?.currentState ? '#151B19' : '#0B0E0D'}
            stroke={tier2?.currentState ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)'}
            strokeWidth="1"
          />
          <circle cx="352" cy="140" r="8" fill={tier2?.currentState ? '#34D399' : '#2D3532'} />
          <text x="352" y="168" textAnchor="middle" fontSize="9" fontWeight="600" fill="#F2F5F4" fontFamily="monospace">
            TIER 2 · RLY1
          </text>
          <text x="352" y="182" textAnchor="middle" fontSize="8" fill="#7C8883">
            Living / Fan (G26)
          </text>
          <rect
            x="320"
            y="196"
            width="64"
            height="18"
            rx="4"
            fill={tier2?.currentState ? 'rgba(52,211,153,0.15)' : 'rgba(239,68,68,0.14)'}
          />
          <text
            x="352"
            y="208"
            textAnchor="middle"
            fontSize="8"
            fontWeight="600"
            fill={tier2?.currentState ? '#34D399' : '#FCA5A5'}
            fontFamily="monospace"
          >
            {tier2?.currentState ? 'ACTIVE ON' : 'AUTO OFF'}
          </text>

          {/* TIER 3 */}
          <rect
            x="428"
            y="128"
            width="102"
            height="112"
            rx="8"
            fill={tier3?.currentState ? '#111514' : '#0B0E0D'}
            stroke={tier3?.currentState ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)'}
            strokeWidth="1"
            strokeDasharray={tier3?.currentState ? '' : '4 3'}
          />
          <circle cx="479" cy="156" r="8" fill={tier3?.currentState ? '#34D399' : '#2D3532'} />
          <text x="479" y="183" textAnchor="middle" fontSize="9" fontWeight="600" fill="#F2F5F4" fontFamily="monospace">
            TIER 3 · RLY2
          </text>
          <text x="479" y="197" textAnchor="middle" fontSize="8" fill="#7C8883">
            Porch Light (G27)
          </text>
          <rect
            x="447"
            y="209"
            width="64"
            height="18"
            rx="4"
            fill={tier3?.currentState ? 'rgba(52,211,153,0.15)' : 'rgba(239,68,68,0.14)'}
          />
          <text
            x="479"
            y="221"
            textAnchor="middle"
            fontSize="8"
            fontWeight="600"
            fill={tier3?.currentState ? '#34D399' : '#FCA5A5'}
            fontFamily="monospace"
          >
            {tier3?.currentState ? 'ACTIVE ON' : 'AUTO OFF'}
          </text>
        </svg>
      </div>
    </div>
  );
}
