import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

/**
 * Clean Minimalist Precision Telemetry Chart (Light Surface — Zero Clutter, Zero AI Fluff).
 * Supports: Power (W) line chart, Battery (%) with shed thresholds, Tabular PostgreSQL view, and CSV export.
 */
export function PowerChart({ history, lang }: Props) {
  const [view, setView] = useState<'power' | 'soc' | 'table'>('power');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (history.length < 2) return null;

  const w = 740;
  const h = 236;
  const padL = 46;
  const padR = 18;
  const padT = 20;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxW = Math.max(
    7,
    Math.ceil(Math.max(...history.map((p) => Math.max(p.solarPowerW, p.loadPowerW))) + 1)
  );
  const xAt = (i: number) => padL + (i / Math.max(1, history.length - 1)) * plotW;
  const yAtW = (watts: number) => padT + plotH - (watts / maxW) * plotH;
  const yAtSoc = (soc: number) => padT + plotH - (Math.max(0, Math.min(100, soc)) / 100) * plotH;

  // Crisp straight-segment telemetry polylines (authentic engineering instrumentation look)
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
      'solar_v',
      'solar_a',
      'solar_w',
      'load_v',
      'load_a',
      'load_w',
      'battery_v',
      'battery_soc_pct',
      'temp_c',
      'ldr_pct',
      'operating_mode',
      'synced_from_offline',
    ].join(',');
    const rows = history.map((p) =>
      [
        p.recordedAt,
        p.solarVoltageV,
        p.solarCurrentA,
        p.solarPowerW,
        p.loadVoltageV,
        p.loadCurrentA,
        p.loadPowerW,
        p.batteryVoltageV,
        p.batterySocPct,
        p.tempCelsius,
        p.ldrLightPct,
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

  const peakSolar = Math.max(...history.map((p) => p.solarPowerW));
  const avgLoad = history.reduce((acc, p) => acc + p.loadPowerW, 0) / history.length;
  const offlinePts = history.filter((p) => p.syncedFromOffline).length;
  const hovered = hoverIdx !== null ? history[hoverIdx] : null;

  return (
    <div className="rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)] overflow-hidden">
      {/* Clean Top Bar */}
      <div className="px-6 py-4 border-b border-[#D4E6D9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#051F20]">
            {view === 'power'
              ? lang === 'fil'
                ? 'Solar Harvest vs. House Load'
                : 'Solar Harvest vs. House Load'
              : view === 'soc'
              ? lang === 'fil'
                ? 'Battery SoC & Load-Shedding Thresholds'
                : 'Battery SoC & Load-Shedding Thresholds'
              : lang === 'fil'
              ? 'Recorded PostgreSQL Telemetry Log'
              : 'Recorded PostgreSQL Telemetry Log'}
          </h2>
          <p className="text-[11px] text-[#235347]/80 mt-0.5 font-mono">
            Peak {peakSolar.toFixed(2)}W · Avg Load {avgLoad.toFixed(2)}W · {offlinePts} offline-synced
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#F4FAF5] border border-[#DCE8E0] p-0.5 text-[11px] font-medium">
            {(
              [
                ['power', 'Power (W)'],
                ['soc', 'Battery (%)'],
                ['table', lang === 'fil' ? 'Data Table' : 'Data Table'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  view === k ? 'bg-[#0B2B26] text-[#DAF1DE]' : 'text-[#235347] hover:text-[#051F20]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8E0] bg-white hover:bg-[#F4FAF5] px-3 py-1.5 text-[11px] font-medium text-[#0B2B26] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#235347]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* CHART VIEW */}
      {view !== 'table' ? (
        <div className="p-6 space-y-4">
          {/* Compact Inline Readout Header (Always steady height — zero jump) */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex items-center gap-4 text-[#235347]">
              {view === 'power' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#051F20]">
                    <span className="h-2 w-2 rounded-full bg-[#235347]" />
                    Solar Harvest (W)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#235347]">
                    <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#8EB69B]" />
                    House Load (W)
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#051F20]">
                  <span className="h-2 w-2 rounded-full bg-[#0B2B26]" />
                  Battery State of Charge (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[#235347]">
                <span className="h-2 w-2 rounded-full bg-[#DAF1DE] ring-1 ring-[#0B2B26]" />
                LittleFS Synced
              </span>
            </div>

            <div className="font-mono text-[11px] text-[#051F20] bg-[#F4FAF5] border border-[#DCE8E0] rounded-md px-2.5 py-1">
              {hovered ? (
                <span>
                  {formatTime(hovered.recordedAt)} · PV <strong>{hovered.solarPowerW.toFixed(2)}W</strong> · Load{' '}
                  <strong>{hovered.loadPowerW.toFixed(2)}W</strong> · Batt{' '}
                  <strong>{Math.round(hovered.batterySocPct)}%</strong>
                </span>
              ) : (
                <span className="text-[#235347]">
                  {lang === 'fil' ? 'I-hover ang chart para makita ang exact values' : 'Hover chart points to inspect values'}
                </span>
              )}
            </div>
          </div>

          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="w-full h-auto"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="sgLightArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8EB69B" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#DAF1DE" stopOpacity="0.03" />
              </linearGradient>
            </defs>

            {/* Clean Y-Axis Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + plotH - t * plotH;
              const lbl = view === 'power' ? `${(t * maxW).toFixed(1)}W` : `${Math.round(t * 100)}%`;
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#EAF2EC" strokeWidth="1" />
                  <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#235347" fontFamily="monospace">
                    {lbl}
                  </text>
                </g>
              );
            })}

            {view === 'power' ? (
              <>
                <path d={solarFill} fill="url(#sgLightArea)" />
                <path d={solarPath} fill="none" stroke="#235347" strokeWidth="2.2" strokeLinejoin="round" />
                <path d={loadPath} fill="none" stroke="#051F20" strokeWidth="1.8" strokeDasharray="4 4" strokeLinejoin="round" />
              </>
            ) : (
              <>
                <line x1={padL} y1={yAtSoc(65)} x2={w - padR} y2={yAtSoc(65)} stroke="#8EB69B" strokeDasharray="4 4" />
                <text x={w - padR} y={yAtSoc(65) - 5} textAnchor="end" fontSize="8.5" fill="#235347" fontFamily="monospace">
                  Tier 3 Shed (65%)
                </text>
                <line x1={padL} y1={yAtSoc(40)} x2={w - padR} y2={yAtSoc(40)} stroke="#DC2626" strokeOpacity="0.55" strokeDasharray="4 4" />
                <text x={w - padR} y={yAtSoc(40) - 5} textAnchor="end" fontSize="8.5" fill="#B91C1C" fontFamily="monospace">
                  Tier 2 Shed (40%)
                </text>

                <path d={socFill} fill="url(#sgLightArea)" />
                <path d={socPath} fill="none" stroke="#0B2B26" strokeWidth="2.2" strokeLinejoin="round" />
              </>
            )}

            {/* Hover Guide */}
            {hoverIdx !== null && (
              <line
                x1={xAt(hoverIdx)}
                y1={padT}
                x2={xAt(hoverIdx)}
                y2={padT + plotH}
                stroke="#0B2B26"
                strokeOpacity="0.22"
                strokeDasharray="3 3"
              />
            )}

            {/* Interactive Nodes */}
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
                    r={active ? 4.5 : p.syncedFromOffline ? 3.5 : 2.2}
                    fill={p.syncedFromOffline ? '#DAF1DE' : view === 'power' ? '#235347' : '#0B2B26'}
                    stroke={active || p.syncedFromOffline ? '#051F20' : 'none'}
                    strokeWidth={active ? 1.8 : 1.2}
                  />
                  {view === 'power' && active && (
                    <circle cx={x} cy={yAtW(p.loadPowerW)} r="3.5" fill="#051F20" />
                  )}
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

            {/* Clean Bottom X-Axis Timestamps */}
            {[0, Math.floor((history.length - 1) / 3), Math.floor(((history.length - 1) * 2) / 3), history.length - 1].map(
              (idx, n) => (
                <text
                  key={`${idx}-${n}`}
                  x={xAt(idx)}
                  y={h - 6}
                  textAnchor={n === 0 ? 'start' : n === 3 ? 'end' : 'middle'}
                  fontSize="9"
                  fill="#235347"
                  fontFamily="monospace"
                >
                  {formatTime(history[idx].recordedAt)}
                </text>
              )
            )}
          </svg>
        </div>
      ) : (
        /* TABULAR POSTGRESQL LOG VIEW (Defense-Grade Verification) */
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4FAF5] border-b border-[#DCE8E0] text-[10px] font-mono uppercase text-[#235347]">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-3 py-2.5">Solar (W)</th>
                <th className="px-3 py-2.5">Load (W)</th>
                <th className="px-3 py-2.5">Battery</th>
                <th className="px-3 py-2.5">Temp</th>
                <th className="px-3 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAF2EC] font-mono text-[11px]">
              {[...history].reverse().map((p) => (
                <tr key={p.id} className="hover:bg-[#F6FAF7]">
                  <td className="px-4 py-2 text-[#235347]">{formatTime(p.recordedAt)}</td>
                  <td className="px-3 py-2 font-semibold text-[#051F20]">{p.solarPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-2 text-[#163832]">{p.loadPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-2 text-[#051F20]">
                    {Math.round(p.batterySocPct)}% ({p.batteryVoltageV.toFixed(2)}V)
                  </td>
                  <td className="px-3 py-2 text-[#235347]">{p.tempCelsius.toFixed(1)}°C</td>
                  <td className="px-3 py-2 text-[#0B2B26]">{p.operatingMode}</td>
                  <td className="px-4 py-2">
                    {p.syncedFromOffline ? (
                      <span className="rounded bg-[#DAF1DE] px-1.5 py-0.5 text-[10px] text-[#051F20]">LittleFS</span>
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
