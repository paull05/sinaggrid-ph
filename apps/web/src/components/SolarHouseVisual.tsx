import React from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
  lang: 'fil' | 'en';
}

/**
 * Interactive Architectural SVG of Paul's Miniature Smart Solar House.
 * Lights up / dims Tier 1, Tier 2 (Relay 1), and Tier 3 (Relay 2) dynamically!
 */
export function SolarHouseVisual({ data, lang }: Props) {
  const { latest, zones, analytics } = data;
  const tier1 = zones.find((z) => z.priorityTier === 1);
  const tier2 = zones.find((z) => z.priorityTier === 2);
  const tier3 = zones.find((z) => z.priorityTier === 3);

  const isSunny = latest.solarPowerW >= 2.0;
  const isStorm = latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isThermal = latest.operatingMode === 'THERMAL_PROTECT';

  return (
    <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            {lang === 'fil'
              ? 'Live Smart Solar House — Energy & Relay Map'
              : 'Live Smart Solar House — Energy & Relay Map'}
          </h2>
          <p className="text-[11px] text-stone-500">
            {lang === 'fil'
              ? 'Makikita rito nang live ang 3-Tier Priority Load-Shedding ng miniature house ninyo.'
              : 'Real-time visual state of your miniature solar panel, battery pack, and 2-relay priority zones.'}
          </p>
        </div>
        {analytics.runtimeBonusPct > 0 && (
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-semibold text-[#0F3D2E]">
            +{analytics.runtimeBonusPct}% {lang === 'fil' ? 'Dagdag Emergency Runtime' : 'Emergency Runtime Saved'}
          </span>
        )}
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-stone-200/70 bg-gradient-to-b from-[#F5F2EB] to-[#FAF8F4] p-3">
        <svg viewBox="0 0 560 280" className="w-full h-auto">
          {/* Sky Weather Indicator */}
          {isSunny ? (
            <g>
              <circle cx="72" cy="48" r="22" fill="#F59E0B" opacity="0.22" />
              <circle cx="72" cy="48" r="14" fill="#F59E0B" />
              <text x="72" y="84" textAnchor="middle" fontSize="10" fontWeight="700" fill="#B45309">
                SOLAR {latest.solarPowerW.toFixed(1)}W
              </text>
            </g>
          ) : (
            <g>
              <rect x="44" y="38" width="56" height="22" rx="11" fill={isStorm ? '#64748B' : '#94A3B8'} />
              <circle cx="62" cy="38" r="12" fill={isStorm ? '#475569' : '#94A3B8'} />
              <circle cx="80" cy="40" r="10" fill={isStorm ? '#64748B' : '#CBD5E1'} />
              <text x="72" y="78" textAnchor="middle" fontSize="10" fontWeight="700" fill={isStorm ? '#B91C1C' : '#64748B'}>
                {isStorm ? 'TYPHOON / LOW SUN' : `CLOUDY ${latest.solarPowerW.toFixed(1)}W`}
              </text>
            </g>
          )}

          {/* House Roof Structure */}
          <polygon points="130,108 285,34 440,108" fill="#1C1917" />
          {/* Mounted Roof Solar Panel */}
          <polygon
            points="178,86 285,38 355,70 248,118"
            fill={isSunny ? '#0F3D2E' : '#334155'}
            stroke={isSunny ? '#F59E0B' : '#94A3B8'}
            strokeWidth="2.5"
          />
          <line x1="215" y1="69" x2="285" y2="101" stroke="#F59E0B" strokeWidth="1" opacity="0.5" />
          <line x1="250" y1="53" x2="320" y2="85" stroke="#F59E0B" strokeWidth="1" opacity="0.5" />
          <text x="268" y="82" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FDE68A">
            MINI SOLAR PV
          </text>

          {/* Animated Power Line: Solar -> Battery Pack */}
          <path
            d="M 245 110 L 118 110 L 118 152"
            fill="none"
            stroke={isSunny ? '#D97706' : '#CBD5E1'}
            strokeWidth="3"
            className={isSunny ? 'animate-flow' : ''}
          />

          {/* Battery Bank Box (Left Side of House) */}
          <rect
            x="56"
            y="152"
            width="92"
            height="96"
            rx="10"
            fill="#FFFFFF"
            stroke={isThermal ? '#DC2626' : '#0F3D2E'}
            strokeWidth="2"
          />
          <text x="102" y="170" textAnchor="middle" fontSize="9" fontWeight="700" fill="#57534E">
            BATTERY PACK
          </text>
          {/* Battery Fill Bar */}
          <rect x="70" y="178" width="64" height="34" rx="5" fill="#F5F5F4" stroke="#D6D3D1" />
          <rect
            x="72"
            y="180"
            width={Math.max(4, (60 * latest.batterySocPct) / 100)}
            height="30"
            rx="4"
            fill={latest.batterySocPct <= 35 ? '#DC2626' : latest.batterySocPct < 65 ? '#F59E0B' : '#16A34A'}
          />
          <text x="102" y="199" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1C1917">
            {Math.round(latest.batterySocPct)}%
          </text>
          <text x="102" y="228" textAnchor="middle" fontSize="9" fontWeight="600" fill={isThermal ? '#DC2626' : '#0F3D2E'}>
            {latest.batteryVoltageV.toFixed(2)}V · {latest.tempCelsius.toFixed(1)}°C
          </text>
          <text x="102" y="241" textAnchor="middle" fontSize="8" fill="#78716C">
            {analytics.remainingWh} Wh usable
          </text>

          {/* Animated Power Bus: Battery -> House Zones */}
          <path
            d="M 148 196 L 176 196"
            fill="none"
            stroke="#15803D"
            strokeWidth="3"
            className="animate-flow"
          />

          {/* House Main Body */}
          <rect x="176" y="108" width="234" height="140" rx="8" fill="#FFFFFF" stroke="#D6D3D1" strokeWidth="2" />

          {/* ROOM 1: TIER 1 CRITICAL (Emergency + Wi-Fi) */}
          <rect
            x="186"
            y="120"
            width="102"
            height="116"
            rx="6"
            fill={tier1?.currentState ? '#ECFDF5' : '#F5F5F4'}
            stroke={tier1?.currentState ? '#15803D' : '#A8A29E'}
            strokeWidth="1.5"
          />
          <circle
            cx="237"
            cy="148"
            r="12"
            fill={tier1?.currentState ? '#22C55E' : '#D6D3D1'}
            opacity={tier1?.currentState ? '0.9' : '0.4'}
          />
          <text x="237" y="177" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F3D2E">
            TIER 1 · CRITICAL
          </text>
          <text x="237" y="191" textAnchor="middle" fontSize="8.5" fill="#57534E">
            Emergency + Wi-Fi
          </text>
          <rect
            x="206"
            y="204"
            width="62"
            height="18"
            rx="9"
            fill={tier1?.currentState ? '#0F3D2E' : '#DC2626'}
          />
          <text x="237" y="216" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">
            {tier1?.currentState ? 'PROTECTED' : 'CUTOFF'}
          </text>

          {/* ROOM 2: TIER 2 ESSENTIAL (Relay 1 · GPIO 26) */}
          <rect
            x="298"
            y="120"
            width="102"
            height="116"
            rx="6"
            fill={tier2?.currentState ? '#FFFBEB' : '#F5F5F4'}
            stroke={tier2?.currentState ? '#D97706' : '#A8A29E'}
            strokeWidth="1.5"
          />
          <circle
            cx="349"
            cy="148"
            r="12"
            fill={tier2?.currentState ? '#F59E0B' : '#D6D3D1'}
            opacity={tier2?.currentState ? '0.9' : '0.35'}
          />
          <text x="349" y="177" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1C1917">
            TIER 2 · RELAY 1
          </text>
          <text x="349" y="191" textAnchor="middle" fontSize="8.5" fill="#57534E">
            Living / Fan (G26)
          </text>
          <rect
            x="318"
            y="204"
            width="62"
            height="18"
            rx="9"
            fill={tier2?.currentState ? '#D97706' : '#991B1B'}
          />
          <text x="349" y="216" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">
            {tier2?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>

          {/* OUTDOOR PORCH: TIER 3 COMFORT (Relay 2 · GPIO 27) */}
          <rect
            x="426"
            y="136"
            width="102"
            height="112"
            rx="8"
            fill={tier3?.currentState ? '#FFFBEB' : '#F5F5F4'}
            stroke={tier3?.currentState ? '#F59E0B' : '#D6D3D1'}
            strokeWidth="1.5"
            strokeDasharray={tier3?.currentState ? '' : '4 3'}
          />
          <circle
            cx="477"
            cy="164"
            r="11"
            fill={tier3?.currentState ? '#FBBF24' : '#D6D3D1'}
            opacity={tier3?.currentState ? '0.95' : '0.35'}
          />
          <text x="477" y="190" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1C1917">
            TIER 3 · RELAY 2
          </text>
          <text x="477" y="204" textAnchor="middle" fontSize="8.5" fill="#57534E">
            Porch Light (G27)
          </text>
          <rect
            x="446"
            y="216"
            width="62"
            height="18"
            rx="9"
            fill={tier3?.currentState ? '#D97706' : '#991B1B'}
          />
          <text x="477" y="228" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">
            {tier3?.currentState ? 'ACTIVE ON' : 'AUTO SHED'}
          </text>
        </svg>
      </div>
    </div>
  );
}
