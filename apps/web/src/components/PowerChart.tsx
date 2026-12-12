import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

/**
 * Luminous Obsidian-Emerald Precision Telemetry Oscilloscope & PostgreSQL Table.
 */
export function PowerChart({ history, lang }: Props) {
  const [view, setView] = useState<'power' | 'soc' | 'table'>('power');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (history.length < 2) return null;

  const w = 680;
  const h = 225;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxW = Math.max(
    7,
    Math.ceil(Math.max(...history.map((p) => Math.max(p.solarPowerW, p.loadPowerW))) + 1)
  );
  const xAt = (i: number) => padL + (i / Math.max(1, history.length - 1)) * plotW;
  const yAtW = (watts: number) => padT + plotH - (watts / maxW) * plotH;
  const yAtSoc = (soc: number) => padT + plotH - (Math.max(0, Math.min(100, soc)) / 100) * plotH;

  const polyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');

  const solarPts = history.map((p, i) => ({ x: xAt(i), y: yAtW(p.solarPowerW) }));
  const loadPts = history.map((p, i) => ({ x: xAt(i), y: yAtW(p.loadPowerW) }));
  const socPts = history.map((p, i) => ({ x: xAt(i), y: yAtSoc(p.batterySocPct) }));

  const solarPath = polyline(solarPts);
  const loadPath = polyline(loadPts);
  const socPath = polyline(socPts);

  const solarFill = `${solarPath} L ${solarPts[solarPts.length - 1].x.toFixed(1)} ${padT + plotH} L ${solarPts[0].x.toFixed(1)} ${padT + plotH} Z`;
  const socFill = `${socPath} L ${socPts[socPts.length - 1].x.toFixed(1)} ${padT + plotH} L ${socPts[0].x.toFixed(1)} ${padT + plotH} Z`;

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '--:--';
    }
  };

  const exportCsv = () => {
    const header = [
      'recorded_at',
      'solar_w',
      'load_w',
      'battery_v',
      'battery_soc_pct',
      'temp_c',
      'operating_mode',
      'synced_from_offline',
    ].join(',');
    const rows = history.map((p) =>
      [
        p.recordedAt,
        p.solarPowerW,
        p.loadPowerW,
        p.batteryVoltageV,
        p.batterySocPct,
        p.tempCelsius,
        p.operatingMode,
        p.syncedFromOffline,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sinaggrid_telemetry_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hovered = hoverIdx !== null ? history[hoverIdx] : null;

  return (
    <div className="h-full rounded-2xl sg-glass overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-5 py-3 border-b border-[#8EB69B]/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-display text-sm font-bold text-[#DAF1DE]">
            {view === 'power'
              ? lang === 'fil'
                ? 'Pasok ng Solar vs. Gamit ng Bahay'
                : 'Solar Input vs. House Usage'
              : view === 'soc'
              ? lang === 'fil'
                ? 'Antas ng Battery & Auto-Off Limits'
                : 'Battery Level & Auto-Off Limits'
              : lang === 'fil'
              ? 'Tala ng Readings (PostgreSQL)'
              : 'Recorded Readings (PostgreSQL)'}
          </h2>
          <p className="text-[11px] text-[#8EB69B]">
            {view === 'power'
              ? lang === 'fil'
                ? 'Mas mataas ang luminous solid line = nagcha-charge ang battery mo'
                : 'Higher solid curve than dashed curve means your battery is charging'
              : view === 'soc'
              ? lang === 'fil'
                ? 'Makikita kung kailan kusang papatayin ang Porch (65%) at Fan (40%)'
                : 'Shows when Porch (65%) and Living/Fan (40%) auto-turn off to save power'
              : lang === 'fil'
              ? 'Direktang history mula sa cloud database'
              : 'Direct time-series history from cloud database'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-xl bg-[#051F20]/80 border border-[#8EB69B]/20 p-0.5 text-[11px] font-medium">
            {(
              [
                ['power', lang === 'fil' ? 'Kuryente (W)' : 'Power (W)'],
                ['soc', 'Battery (%)'],
                ['table', 'Table'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                  view === k ? 'bg-[#DAF1DE] text-[#051F20] font-semibold' : 'text-[#8EB69B] hover:text-[#DAF1DE]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            title="Export CSV for Capstone Thesis"
            className="inline-flex items-center gap-1 rounded-xl border border-[#8EB69B]/30 bg-[#051F20]/70 hover:bg-[#163832] px-2.5 py-1 text-[11px] font-medium text-[#DAF1DE] cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#8EB69B]" />
            CSV
          </button>
        </div>
      </div>

      {/* BODY */}
      {view !== 'table' ? (
        <div className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2">
          {/* Legend + Hover Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-3.5 text-[#8EB69B]">
              {view === 'power' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#DAF1DE]">
                    <span className="h-2 w-2 rounded-full bg-[#DAF1DE]" />
                    Solar Input
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#8EB69B]">
                    <span className="h-0.5 w-3 border-t-2 border-dashed border-[#8EB69B]" />
                    {lang === 'fil' ? 'Gamit ng Bahay' : 'House Usage'}
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#DAF1DE]">
                  <span className="h-2 w-2 rounded-full bg-[#DAF1DE]" />
                  Battery (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[#8EB69B]">
                <span className="h-2 w-2 rounded-full bg-[#235347] ring-1 ring-[#DAF1DE]" />
                Offline Sync
              </span>
            </div>

            <div className="font-mono text-[10.5px] text-[#DAF1DE] bg-[#051F20]/75 border border-[#8EB69B]/20 rounded-lg px-2.5 py-0.5">
              {hovered ? (
                <span>
                  {formatTime(hovered.recordedAt)} · PV <strong>{hovered.solarPowerW.toFixed(1)}W</strong> · Load{' '}
                  <strong>{hovered.loadPowerW.toFixed(1)}W</strong> · Batt{' '}
                  <strong>{Math.round(hovered.batterySocPct)}%</strong>
                </span>
              ) : (
                <span className="text-[#8EB69B]">
                  {lang === 'fil' ? 'I-hover ang tuldok para sa detalye' : 'Hover any point for details'}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 flex items-center">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-full max-h-[270px]"
              preserveAspectRatio="xMidYMid meet"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="sgDarkArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#DAF1DE" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#235347" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const lbl = view === 'power' ? `${(t * maxW).toFixed(1)}W` : `${Math.round(t * 100)}%`;
                return (
                  <g key={t}>
                    <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#8EB69B" strokeOpacity="0.14" strokeWidth="1" />
                    <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#8EB69B" fontFamily="monospace">
                      {lbl}
                    </text>
                  </g>
                );
              })}

              {view === 'power' ? (
                <>
                  <path d={solarFill} fill="url(#sgDarkArea)" />
                  <path d={solarPath} fill="none" stroke="#DAF1DE" strokeWidth="2.4" strokeLinejoin="round" />
                  <path d={loadPath} fill="none" stroke="#8EB69B" strokeWidth="1.8" strokeDasharray="4 4" strokeLinejoin="round" />
                </>
              ) : (
                <>
                  <line x1={padL} y1={yAtSoc(65)} x2={w - padR} y2={yAtSoc(65)} stroke="#8EB69B" strokeOpacity="0.55" strokeDasharray="4 4" />
                  <text x={w - padR} y={yAtSoc(65) - 4} textAnchor="end" fontSize="8.5" fill="#8EB69B" fontFamily="monospace">
                    Porch Auto-Off (65%)
                  </text>
                  <line x1={padL} y1={yAtSoc(40)} x2={w - padR} y2={yAtSoc(40)} stroke="#F87171" strokeOpacity="0.65" strokeDasharray="4 4" />
                  <text x={w - padR} y={yAtSoc(40) - 4} textAnchor="end" fontSize="8.5" fill="#FCA5A5" fontFamily="monospace">
                    Living/Fan Auto-Off (40%)
                  </text>

                  <path d={socFill} fill="url(#sgDarkArea)" />
                  <path d={socPath} fill="none" stroke="#DAF1DE" strokeWidth="2.4" strokeLinejoin="round" />
                </>
              )}

              {hoverIdx !== null && (
                <line
                  x1={xAt(hoverIdx)}
                  y1={padT}
                  x2={xAt(hoverIdx)}
                  y2={padT + plotH}
                  stroke="#DAF1DE"
                  strokeOpacity="0.35"
                  strokeDasharray="3 3"
                />
              )}

              {history.map((p, i) => {
                const x = xAt(i);
                const y = view === 'power' ? yAtW(p.solarPowerW) : yAtSoc(p.batterySocPct);
                const active = hoverIdx === i;
                const hitW = plotW / Math.max(1, history.length - 1);
                return (
                  <g key={p.id}>
                    <circle
                      cx={x}
                      cy={y}
                      r={active ? 4.8 : p.syncedFromOffline ? 3.8 : 2.5}
                      fill={p.syncedFromOffline ? '#235347' : '#DAF1DE'}
                      stroke={active || p.syncedFromOffline ? '#DAF1DE' : 'none'}
                      strokeWidth={active ? 2 : 1.3}
                    />
                    {view === 'power' && active && <circle cx={x} cy={yAtW(p.loadPowerW)} r="3.6" fill="#8EB69B" />}
                    <rect
                      x={x - hitW / 2}
                      y={padT}
                      width={hitW}
                      height={plotH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoverIdx(i)}
                      onClick={() => setHoverIdx(i)}
                    />
                  </g>
                );
              })}

              {[0, Math.floor((history.length - 1) / 3), Math.floor(((history.length - 1) * 2) / 3), history.length - 1].map(
                (idx, n) => (
                  <text
                    key={`${idx}-${n}`}
                    x={xAt(idx)}
                    y={h - 6}
                    textAnchor={n === 0 ? 'start' : n === 3 ? 'end' : 'middle'}
                    fontSize="9"
                    fill="#8EB69B"
                    fontFamily="monospace"
                  >
                    {formatTime(history[idx].recordedAt)}
                  </text>
                )
              )}
            </svg>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#051F20] border-b border-[#8EB69B]/20 text-[10px] font-mono uppercase text-[#8EB69B]">
              <tr>
                <th className="px-4 py-2">Time</th>
                <th className="px-3 py-2">Solar</th>
                <th className="px-3 py-2">Load</th>
                <th className="px-3 py-2">Battery</th>
                <th className="px-3 py-2">Temp</th>
                <th className="px-4 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#8EB69B]/10 font-mono text-[11px]">
              {[...history].reverse().map((p) => (
                <tr key={p.id} className="hover:bg-[#163832]/45">
                  <td className="px-4 py-1.5 text-[#8EB69B]">{formatTime(p.recordedAt)}</td>
                  <td className="px-3 py-1.5 font-semibold text-[#DAF1DE]">{p.solarPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-[#8EB69B]">{p.loadPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-[#DAF1DE]">{Math.round(p.batterySocPct)}%</td>
                  <td className="px-3 py-1.5 text-[#8EB69B]">{p.tempCelsius.toFixed(1)}°C</td>
                  <td className="px-4 py-1.5">
                    {p.syncedFromOffline ? (
                      <span className="rounded bg-[#DAF1DE] px-1.5 py-0.5 text-[10px] font-bold text-[#051F20]">LittleFS</span>
                    ) : (
                      <span className="text-[#8EB69B]">Live</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
