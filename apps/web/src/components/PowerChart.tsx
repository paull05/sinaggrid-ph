import React, { useState } from 'react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

/**
 * Precision Dark-Emerald Telemetry Chart (Tesla Energy / Industrial Grade)
 * Supports interactive point inspection + switching between Power Flow (W) and Battery SoC (%) with Shed Thresholds!
 */
export function PowerChart({ history, lang }: Props) {
  const [chartMode, setChartMode] = useState<'power' | 'soc'>('power');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (history.length < 2) return null;

  const w = 720;
  const h = 230;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 28;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const maxW = Math.max(7, Math.ceil(Math.max(...history.map((p) => Math.max(p.solarPowerW, p.loadPowerW))) + 1));
  const xAt = (i: number) => padLeft + (i / Math.max(1, history.length - 1)) * plotW;
  const yAtW = (watts: number) => padTop + plotH - (watts / maxW) * plotH;
  const yAtSoc = (soc: number) => padTop + plotH - (Math.max(0, Math.min(100, soc)) / 100) * plotH;

  // Smooth cubic bezier path builder
  const smoothPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return d;
  };

  const solarPts = history.map((p, i) => ({ x: xAt(i), y: yAtW(p.solarPowerW) }));
  const loadPts = history.map((p, i) => ({ x: xAt(i), y: yAtW(p.loadPowerW) }));
  const socPts = history.map((p, i) => ({ x: xAt(i), y: yAtSoc(p.batterySocPct) }));

  const solarLine = smoothPath(solarPts);
  const loadLine = smoothPath(loadPts);
  const socLine = smoothPath(socPts);

  const solarArea = `${solarLine} L ${solarPts[solarPts.length - 1].x} ${padTop + plotH} L ${solarPts[0].x} ${padTop + plotH} Z`;
  const socArea = `${socLine} L ${socPts[socPts.length - 1].x} ${padTop + plotH} L ${socPts[0].x} ${padTop + plotH} Z`;

  const peakSolar = Math.max(...history.map((p) => p.solarPowerW));
  const avgLoad = history.reduce((sum, p) => sum + p.loadPowerW, 0) / history.length;
  const offlineCount = history.filter((p) => p.syncedFromOffline).length;

  const activePoint = hoverIdx !== null ? history[hoverIdx] : history[history.length - 1];
  const activeIdx = hoverIdx !== null ? hoverIdx : history.length - 1;

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '--:--';
    }
  };

  return (
    <div className="rounded-2xl bg-[#051F20] border border-[#235347]/50 text-[#DAF1DE] p-6 shadow-[0_12px_32px_-12px_rgba(5,31,32,0.35)] space-y-5">
      {/* Top Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#8EB69B]">
            PostgreSQL 16 · Precision Telemetry Stream
          </p>
          <h3 className="text-base font-bold tracking-tight text-[#DAF1DE] mt-0.5">
            {chartMode === 'power'
              ? lang === 'fil'
                ? 'Solar Harvest vs. House Load'
                : 'Solar Harvest vs. House Load'
              : lang === 'fil'
              ? 'Battery State of Charge & Auto-Shed Lines'
              : 'Battery State of Charge & Auto-Shed Thresholds'}
          </h3>
        </div>

        <div className="inline-flex rounded-xl bg-[#0B2B26] border border-[#163832] p-1 text-[11px] font-semibold w-fit">
          <button
            type="button"
            onClick={() => setChartMode('power')}
            className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
              chartMode === 'power' ? 'bg-[#DAF1DE] text-[#051F20]' : 'text-[#8EB69B] hover:text-[#DAF1DE]'
            }`}
          >
            {lang === 'fil' ? 'Power (W)' : 'Power (W)'}
          </button>
          <button
            type="button"
            onClick={() => setChartMode('soc')}
            className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
              chartMode === 'soc' ? 'bg-[#DAF1DE] text-[#051F20]' : 'text-[#8EB69B] hover:text-[#DAF1DE]'
            }`}
          >
            {lang === 'fil' ? 'Battery (%)' : 'Battery (%)'}
          </button>
        </div>
      </div>

      {/* Live Inspected Snapshot Strip (Updates seamlessly on hover!) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl bg-[#0B2B26] border border-[#163832] p-3.5 text-xs">
        <div>
          <p className="text-[10px] font-mono text-[#8EB69B] uppercase">
            {hoverIdx !== null ? formatTime(activePoint.recordedAt) : lang === 'fil' ? 'Pinakabago' : 'Latest Point'}
          </p>
          <p className="font-mono text-sm font-bold text-[#DAF1DE] mt-0.5">
            {activePoint.solarPowerW.toFixed(2)}W <span className="text-[#8EB69B] font-normal">PV</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] font-mono text-[#8EB69B] uppercase">House Load</p>
          <p className="font-mono text-sm font-bold text-[#DAF1DE] mt-0.5">
            {activePoint.loadPowerW.toFixed(2)}W{' '}
            <span className="text-[#8EB69B] font-normal">({Math.round(activePoint.batterySocPct)}%)</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] font-mono text-[#8EB69B] uppercase">Peak / Avg</p>
          <p className="font-mono text-sm font-bold text-[#DAF1DE] mt-0.5">
            {peakSolar.toFixed(1)}W <span className="text-[#8EB69B] font-normal">/ {avgLoad.toFixed(1)}W</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] font-mono text-[#8EB69B] uppercase">LittleFS Sync</p>
          <p className="font-mono text-sm font-bold text-[#DAF1DE] mt-0.5">
            {offlineCount}{' '}
            <span className="text-[#8EB69B] font-normal">
              {activePoint.syncedFromOffline ? '· Buffered Pt' : 'pts buffered'}
            </span>
          </p>
        </div>
      </div>

      {/* Crisp Interactive SVG Canvas */}
      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-auto overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="sgSolarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DAF1DE" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#235347" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="sgSocGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8EB69B" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0B2B26" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Reference Grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + plotH - t * plotH;
            const label = chartMode === 'power' ? `${(t * maxW).toFixed(1)}W` : `${Math.round(t * 100)}%`;
            return (
              <g key={t}>
                <line x1={padLeft} y1={y} x2={w - padRight} y2={y} stroke="#163832" strokeWidth="1" />
                <text x={padLeft - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#8EB69B" fontFamily="monospace">
                  {label}
                </text>
              </g>
            );
          })}

          {chartMode === 'power' ? (
            <>
              <path d={solarArea} fill="url(#sgSolarGrad)" />
              <path d={solarLine} fill="none" stroke="#DAF1DE" strokeWidth="2.5" strokeLinecap="round" />
              <path d={loadLine} fill="none" stroke="#8EB69B" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
            </>
          ) : (
            <>
              {/* Tier 3 (65%) & Tier 2 (40%) Auto-Shed Reference Thresholds */}
              <line
                x1={padLeft}
                y1={yAtSoc(65)}
                x2={w - padRight}
                y2={yAtSoc(65)}
                stroke="#8EB69B"
                strokeDasharray="4 4"
                strokeOpacity="0.55"
              />
              <text x={w - padRight} y={yAtSoc(65) - 5} textAnchor="end" fontSize="8.5" fill="#8EB69B" fontFamily="monospace">
                T3 SHED 65%
              </text>
              <line
                x1={padLeft}
                y1={yAtSoc(40)}
                x2={w - padRight}
                y2={yAtSoc(40)}
                stroke="#EF4444"
                strokeDasharray="4 4"
                strokeOpacity="0.65"
              />
              <text x={w - padRight} y={yAtSoc(40) - 5} textAnchor="end" fontSize="8.5" fill="#FCA5A5" fontFamily="monospace">
                T2 SHED 40%
              </text>

              <path d={socArea} fill="url(#sgSocGrad)" />
              <path d={socLine} fill="none" stroke="#DAF1DE" strokeWidth="2.6" strokeLinecap="round" />
            </>
          )}

          {/* Active Hover Vertical Crosshair */}
          <line
            x1={xAt(activeIdx)}
            y1={padTop}
            x2={xAt(activeIdx)}
            y2={padTop + plotH}
            stroke="#8EB69B"
            strokeOpacity="0.35"
            strokeDasharray="3 3"
          />

          {/* Interactive Data Nodes + Wide Hover Hit Strips */}
          {history.map((p, i) => {
            const x = xAt(i);
            const yMain = chartMode === 'power' ? yAtW(p.solarPowerW) : yAtSoc(p.batterySocPct);
            const isActive = i === activeIdx;
            const stripW = plotW / Math.max(1, history.length - 1);

            return (
              <g key={p.id}>
                <circle
                  cx={x}
                  cy={yMain}
                  r={isActive ? 5.2 : p.syncedFromOffline ? 4 : 2.5}
                  fill={p.syncedFromOffline ? '#8EB69B' : '#DAF1DE'}
                  stroke={isActive ? '#051F20' : p.syncedFromOffline ? '#DAF1DE' : 'none'}
                  strokeWidth={isActive ? 2 : 1.2}
                />
                {chartMode === 'power' && isActive && (
                  <circle cx={x} cy={yAtW(p.loadPowerW)} r="4" fill="#8EB69B" stroke="#051F20" strokeWidth="1.5" />
                )}
                <rect
                  x={x - stripW / 2}
                  y={padTop}
                  width={stripW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => setHoverIdx(i)}
                />
              </g>
            );
          })}

          {/* Bottom Time Labels (Start, Middle, End) */}
          {[0, Math.floor((history.length - 1) / 2), history.length - 1].map((idx) => (
            <text
              key={idx}
              x={xAt(idx)}
              y={h - 6}
              textAnchor={idx === 0 ? 'start' : idx === history.length - 1 ? 'end' : 'middle'}
              fontSize="9"
              fill="#8EB69B"
              fontFamily="monospace"
            >
              {formatTime(history[idx].recordedAt)}
            </text>
          ))}
        </svg>
      </div>

      {/* Minimal Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#163832] text-[11px] text-[#8EB69B]">
        <div className="flex items-center gap-4">
          {chartMode === 'power' ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-[#DAF1DE]">
                <span className="h-2 w-2 rounded-full bg-[#DAF1DE]" />
                Solar Harvest (W)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#8EB69B]" />
                House Load (W)
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[#DAF1DE]">
              <span className="h-2 w-2 rounded-full bg-[#DAF1DE]" />
              Battery SoC (%)
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#8EB69B] ring-1 ring-[#DAF1DE]" />
            LittleFS Offline Sync
          </span>
        </div>
        <span className="font-mono text-[10px]">
          {lang === 'fil' ? 'I-hover o i-tap ang chart para silipin ang detalye' : 'Hover or tap chart points to inspect'}
        </span>
      </div>
    </div>
  );
}
