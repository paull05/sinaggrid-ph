import React from 'react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

export function PowerChart({ history, lang }: Props) {
  if (history.length < 2) return null;

  const w = 680;
  const h = 210;
  const padX = 38;
  const padY = 20;
  const maxW = Math.max(7, ...history.map((p) => Math.max(p.solarPowerW, p.loadPowerW)));

  const xAt = (i: number) => padX + (i / Math.max(1, history.length - 1)) * (w - padX * 2);
  const yAtW = (watts: number) => h - padY - (watts / maxW) * (h - padY * 2);

  const solarLine = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAtW(p.solarPowerW)}`).join(' ');
  const loadLine = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAtW(p.loadPowerW)}`).join(' ');
  const solarArea = `${solarLine} L ${xAt(history.length - 1)} ${h - padY} L ${xAt(0)} ${h - padY} Z`;

  return (
    <div className="rounded-2xl border border-[#8EB69B]/40 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#235347]">
            PostgreSQL 16 Time-Series
          </p>
          <h3 className="text-base font-bold tracking-tight text-[#051F20] mt-0.5">
            {lang === 'fil' ? 'Solar Harvest vs. House Load' : 'Solar Harvest vs. House Load'}
          </h3>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-[#235347]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#235347]" />
            Solar Input (W)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#051F20]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#8EB69B]" />
            House Load (W)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#163832]">
            <span className="h-2.5 w-2.5 rounded-full ring-2 ring-[#051F20] bg-[#DAF1DE]" />
            LittleFS Sync
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = h - padY - t * (h - padY * 2);
          return (
            <g key={t}>
              <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="#DAF1DE" strokeDasharray="3 3" />
              <text x={padX - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#235347" fontFamily="monospace">
                {(t * maxW).toFixed(1)}W
              </text>
            </g>
          );
        })}

        <path d={solarArea} fill="rgba(142, 182, 155, 0.24)" />
        <path d={solarLine} fill="none" stroke="#235347" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={loadLine} fill="none" stroke="#051F20" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />

        {history.map((p, i) => (
          <g key={p.id}>
            <circle
              cx={xAt(i)}
              cy={yAtW(p.solarPowerW)}
              r={p.syncedFromOffline ? 4.5 : 2.6}
              fill={p.syncedFromOffline ? '#DAF1DE' : '#235347'}
              stroke={p.syncedFromOffline ? '#051F20' : 'none'}
              strokeWidth={p.syncedFromOffline ? 1.8 : 0}
            />
            <circle cx={xAt(i)} cy={yAtW(p.loadPowerW)} r="2.2" fill="#051F20" />
          </g>
        ))}
      </svg>
    </div>
  );
}
