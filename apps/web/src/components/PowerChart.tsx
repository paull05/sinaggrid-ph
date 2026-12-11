import React from 'react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

export function PowerChart({ history, lang }: Props) {
  if (history.length < 2) return null;

  const w = 620;
  const h = 185;
  const padX = 34;
  const padY = 18;
  const maxW = Math.max(
    7,
    ...history.map((p) => Math.max(p.solarPowerW, p.loadPowerW))
  );

  const xAt = (i: number) =>
    padX + (i / Math.max(1, history.length - 1)) * (w - padX * 2);
  const yAtW = (watts: number) =>
    h - padY - (watts / maxW) * (h - padY * 2);

  const solarLine = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAtW(p.solarPowerW)}`).join(' ');
  const loadLine = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAtW(p.loadPowerW)}`).join(' ');
  const solarArea = `${solarLine} L ${xAt(history.length - 1)} ${h - padY} L ${xAt(0)} ${h - padY} Z`;

  return (
    <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-stone-900">
            {lang === 'fil'
              ? 'Solar Harvest vs. House Load (Live PostgreSQL Telemetry)'
              : 'Solar Harvest vs. House Load (Live PostgreSQL Telemetry)'}
          </h3>
          <p className="text-[11px] text-stone-500">
            {lang === 'fil'
              ? `Huling ${history.length} readings · May purple dots kapag galing sa ESP32 LittleFS offline buffer.`
              : `Latest ${history.length} snapshots · Purple markers indicate ESP32 LittleFS offline-synced points.`}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            Solar (W)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0F3D2E]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F3D2E]" />
            Load (W)
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = h - padY - t * (h - padY * 2);
          return (
            <g key={t}>
              <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="#E7E5E4" strokeDasharray="3 3" />
              <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#78716C">
                {(t * maxW).toFixed(1)}W
              </text>
            </g>
          );
        })}

        <path d={solarArea} fill="rgba(217, 119, 6, 0.12)" />
        <path d={solarLine} fill="none" stroke="#D97706" strokeWidth="2.4" strokeLinejoin="round" />
        <path d={loadLine} fill="none" stroke="#0F3D2E" strokeWidth="2.4" strokeLinejoin="round" />

        {history.map((p, i) => (
          <g key={p.id}>
            <circle
              cx={xAt(i)}
              cy={yAtW(p.solarPowerW)}
              r={p.syncedFromOffline ? 4.2 : 2.6}
              fill={p.syncedFromOffline ? '#7C3AED' : '#D97706'}
            />
            <circle cx={xAt(i)} cy={yAtW(p.loadPowerW)} r="2.4" fill="#0F3D2E" />
          </g>
        ))}
      </svg>
    </div>
  );
}
