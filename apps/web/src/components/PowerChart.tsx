import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type { TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  lang: 'fil' | 'en';
}

/**
 * Clean White Precision Telemetry Chart — Fills its fixed viewport card height cleanly on laptop!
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
    <div className="h-full rounded-2xl border border-[#8EB69B]/75 bg-white shadow-[0_1px_3px_rgba(5,31,32,0.06)] overflow-hidden flex flex-col">
      {/* Clean Header */}
      <div className="px-5 py-3 border-b border-[#D4E6D9] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-[#051F20]">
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
          <p className="text-[11px] text-[#235347]/80">
            {view === 'power'
              ? lang === 'fil'
                ? 'Mas mataas ang solid line = nagcha-charge ang battery mo'
                : 'Higher solid line than dashed line means your battery is charging'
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
          <div className="inline-flex rounded-lg bg-[#F4FAF5] border border-[#DCE8E0] p-0.5 text-[11px] font-medium">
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
            title="Export CSV for Capstone Thesis"
            className="inline-flex items-center gap-1 rounded-lg border border-[#8EB69B]/75 bg-white hover:bg-[#F4FAF5] px-2.5 py-1 text-[11px] font-medium text-[#0B2B26] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#235347]" />
            CSV
          </button>
        </div>
      </div>

      {/* BODY */}
      {view !== 'table' ? (
        <div className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2">
          {/* Legend + Hover Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-3.5 text-[#235347]">
              {view === 'power' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#051F20]">
                    <span className="h-2 w-2 rounded-full bg-[#235347]" />
                    {lang === 'fil' ? 'Solar Input' : 'Solar Input'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#235347]">
                    <span className="h-0.5 w-3 border-t-2 border-dashed border-[#051F20]" />
                    {lang === 'fil' ? 'Gamit ng Bahay' : 'House Usage'}
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#051F20]">
                  <span className="h-2 w-2 rounded-full bg-[#0B2B26]" />
                  Battery (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[#235347]">
                <span className="h-2 w-2 rounded-full bg-[#DAF1DE] ring-1 ring-[#0B2B26]" />
                Offline Sync
              </span>
            </div>

            <div className="font-mono text-[10.5px] text-[#051F20] bg-[#F4FAF5] border border-[#DCE8E0] rounded-md px-2.5 py-0.5">
              {hovered ? (
                <span>
                  {formatTime(hovered.recordedAt)} · PV <strong>{hovered.solarPowerW.toFixed(1)}W</strong> · Load{' '}
                  <strong>{hovered.loadPowerW.toFixed(1)}W</strong> · Batt{' '}
                  <strong>{Math.round(hovered.batterySocPct)}%</strong>
                </span>
              ) : (
                <span className="text-[#235347]">
                  {lang === 'fil' ? 'I-hover ang tuldok para sa detalye' : 'Hover any point for details'}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 flex items-center">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-full max-h-[260px]"
              preserveAspectRatio="xMidYMid meet"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="sgLightArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8EB69B" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#DAF1DE" stopOpacity="0.03" />
                </linearGradient>
              </defs>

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
                  <path d={solarPath} fill="none" stroke="#235347" strokeWidth="2.3" strokeLinejoin="round" />
                  <path d={loadPath} fill="none" stroke="#051F20" strokeWidth="1.8" strokeDasharray="4 4" strokeLinejoin="round" />
                </>
              ) : (
                <>
                  <line x1={padL} y1={yAtSoc(65)} x2={w - padR} y2={yAtSoc(65)} stroke="#8EB69B" strokeDasharray="4 4" />
                  <text x={w - padR} y={yAtSoc(65) - 4} textAnchor="end" fontSize="8.5" fill="#235347" fontFamily="monospace">
                    Porch Auto-Off (65%)
                  </text>
                  <line x1={padL} y1={yAtSoc(40)} x2={w - padR} y2={yAtSoc(40)} stroke="#DC2626" strokeOpacity="0.55" strokeDasharray="4 4" />
                  <text x={w - padR} y={yAtSoc(40) - 4} textAnchor="end" fontSize="8.5" fill="#B91C1C" fontFamily="monospace">
                    Living/Fan Auto-Off (40%)
                  </text>

                  <path d={socFill} fill="url(#sgLightArea)" />
                  <path d={socPath} fill="none" stroke="#0B2B26" strokeWidth="2.3" strokeLinejoin="round" />
                </>
              )}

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
                      r={active ? 4.5 : p.syncedFromOffline ? 3.6 : 2.3}
                      fill={p.syncedFromOffline ? '#DAF1DE' : view === 'power' ? '#235347' : '#0B2B26'}
                      stroke={active || p.syncedFromOffline ? '#051F20' : 'none'}
                      strokeWidth={active ? 1.8 : 1.2}
                    />
                    {view === 'power' && active && <circle cx={x} cy={yAtW(p.loadPowerW)} r="3.5" fill="#051F20" />}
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
                    fill="#235347"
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
            <thead className="sticky top-0 bg-[#F4FAF5] border-b border-[#DCE8E0] text-[10px] font-mono uppercase text-[#235347]">
              <tr>
                <th className="px-4 py-2">Time</th>
                <th className="px-3 py-2">Solar</th>
                <th className="px-3 py-2">Load</th>
                <th className="px-3 py-2">Battery</th>
                <th className="px-3 py-2">Temp</th>
                <th className="px-4 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAF2EC] font-mono text-[11px]">
              {[...history].reverse().map((p) => (
                <tr key={p.id} className="hover:bg-[#F6FAF7]">
                  <td className="px-4 py-1.5 text-[#235347]">{formatTime(p.recordedAt)}</td>
                  <td className="px-3 py-1.5 font-semibold text-[#051F20]">{p.solarPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-[#163832]">{p.loadPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-[#051F20]">{Math.round(p.batterySocPct)}%</td>
                  <td className="px-3 py-1.5 text-[#235347]">{p.tempCelsius.toFixed(1)}°C</td>
                  <td className="px-4 py-1.5">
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
