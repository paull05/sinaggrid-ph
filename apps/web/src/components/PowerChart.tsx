import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type { LoadZone, TelemetryPoint } from '../lib/api';

interface Props {
  history: TelemetryPoint[];
  zones?: LoadZone[];
  lang: 'fil' | 'en';
}

export function PowerChart({ history, zones = [], lang }: Props) {
  const [view, setView] = useState<'power' | 'soc' | 'table'>('power');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (history.length === 0) {
    return (
      <div className="h-full min-h-[240px] rounded-2xl sg-glass flex items-center justify-center p-6 text-xs font-mono text-[#7C8883]">
        Waiting for first telemetry snapshot...
      </div>
    );
  }

  const tier2Cut = zones.find((z) => z.priorityTier === 2)?.shedBelowSocPct ?? 40;
  const tier3Cut = zones.find((z) => z.priorityTier === 3)?.shedBelowSocPct ?? 65;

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
  const xAt = (i: number) =>
    history.length <= 1 ? padL + plotW / 2 : padL + (i / (history.length - 1)) * plotW;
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
    <div className="h-full min-h-[280px] rounded-2xl sg-glass overflow-hidden flex flex-col">
      <div className="px-4 sm:px-5 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-sm font-medium text-white">
            {view === 'power'
              ? lang === 'fil'
                ? 'Solar Input vs. House Usage'
                : 'Solar Input vs. House Usage'
              : view === 'soc'
              ? 'Battery Charge & Auto-Off Thresholds'
              : 'Recorded Readings (PostgreSQL)'}
          </h2>
          <p className="text-[11px] text-[#7C8883]">
            {view === 'power'
              ? 'Solid white curve above dashed gray line indicates net battery charging'
              : view === 'soc'
              ? `Shows automatic cutoff limits for Porch (${tier3Cut}%) and Living/Fan (${tier2Cut}%)`
              : 'Direct time-series snapshots stored in cloud PostgreSQL'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-[#090C0B] border border-white/[0.08] p-0.5 text-[11px]">
            {(
              [
                ['power', 'Power (W)'],
                ['soc', 'Battery (%)'],
                ['table', 'Table'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  view === k ? 'bg-white text-[#090C0B] font-semibold' : 'text-[#7C8883] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-[#161B19] hover:border-white/20 px-2.5 py-1 text-[11px] text-white cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#7C8883]" />
            CSV
          </button>
        </div>
      </div>

      {view !== 'table' ? (
        <div className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-3.5 text-[#7C8883]">
              {view === 'power' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <span className="h-2 w-2 rounded-full bg-white" />
                    Solar Input
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t border-dashed border-[#7C8883]" />
                    House Load
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                  Battery SoC (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                LittleFS Sync
              </span>
            </div>

            <div className="font-mono text-[10.5px] text-white bg-[#090C0B] border border-white/[0.07] rounded-md px-2.5 py-0.5">
              {hovered ? (
                <span>
                  {formatTime(hovered.recordedAt)} · PV <strong>{hovered.solarPowerW.toFixed(1)}W</strong> · Load{' '}
                  <strong>{hovered.loadPowerW.toFixed(1)}W</strong> · Batt{' '}
                  <strong>{Math.round(hovered.batterySocPct)}%</strong>
                </span>
              ) : (
                <span className="text-[#7C8883]">Hover any point for telemetry</span>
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
                <linearGradient id="obsArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const lbl = view === 'power' ? `${(t * maxW).toFixed(1)}W` : `${Math.round(t * 100)}%`;
                return (
                  <g key={t}>
                    <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                    <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#7C8883" fontFamily="monospace">
                      {lbl}
                    </text>
                  </g>
                );
              })}

              {view === 'power' ? (
                <>
                  <path d={solarFill} fill="url(#obsArea)" />
                  <path d={solarPath} fill="none" stroke="#F2F5F4" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d={loadPath} fill="none" stroke="#7C8883" strokeWidth="1.4" strokeDasharray="3 4" strokeLinejoin="round" />
                </>
              ) : (
                <>
                  <line x1={padL} y1={yAtSoc(tier3Cut)} x2={w - padR} y2={yAtSoc(tier3Cut)} stroke="#F59E0B" strokeOpacity="0.5" strokeDasharray="3 4" />
                  <text x={w - padR} y={yAtSoc(tier3Cut) - 4} textAnchor="end" fontSize="8.5" fill="#F59E0B" fontFamily="monospace">
                    Porch Auto-Off ({tier3Cut}%)
                  </text>
                  <line x1={padL} y1={yAtSoc(tier2Cut)} x2={w - padR} y2={yAtSoc(tier2Cut)} stroke="#EF4444" strokeOpacity="0.55" strokeDasharray="3 4" />
                  <text x={w - padR} y={yAtSoc(tier2Cut) - 4} textAnchor="end" fontSize="8.5" fill="#FCA5A5" fontFamily="monospace">
                    Living/Fan Auto-Off ({tier2Cut}%)
                  </text>

                  <path d={socFill} fill="url(#obsArea)" />
                  <path d={socPath} fill="none" stroke="#34D399" strokeWidth="1.9" strokeLinejoin="round" />
                </>
              )}

              {hoverIdx !== null && (
                <line
                  x1={xAt(hoverIdx)}
                  y1={padT}
                  x2={xAt(hoverIdx)}
                  y2={padT + plotH}
                  stroke="rgba(255,255,255,0.22)"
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
                      r={active ? 4.5 : p.syncedFromOffline ? 3.5 : 2.2}
                      fill={p.syncedFromOffline ? '#F59E0B' : '#FFFFFF'}
                    />
                    {view === 'power' && active && <circle cx={x} cy={yAtW(p.loadPowerW)} r="3.2" fill="#7C8883" />}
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

              {(history.length === 1
                ? [0]
                : [0, Math.floor((history.length - 1) / 3), Math.floor(((history.length - 1) * 2) / 3), history.length - 1]
              ).map((idx, n, arr) => (
                <text
                  key={`${idx}-${n}`}
                  x={xAt(idx)}
                  y={h - 6}
                  textAnchor={arr.length === 1 ? 'middle' : n === 0 ? 'start' : n === arr.length - 1 ? 'end' : 'middle'}
                  fontSize="9"
                  fill="#7C8883"
                  fontFamily="monospace"
                >
                  {formatTime(history[idx].recordedAt)}
                </text>
              ))}
            </svg>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-h-[340px] lg:max-h-none overflow-auto">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead className="sticky top-0 bg-[#090C0B] border-b border-white/[0.08] text-[10px] font-mono uppercase text-[#7C8883]">
              <tr>
                <th className="px-4 py-2">Time</th>
                <th className="px-3 py-2">Solar</th>
                <th className="px-3 py-2">Load</th>
                <th className="px-3 py-2">Battery</th>
                <th className="px-3 py-2">Temp</th>
                <th className="px-4 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
              {[...history].reverse().map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-1.5 text-[#7C8883]">{formatTime(p.recordedAt)}</td>
                  <td className="px-3 py-1.5 text-white">{p.solarPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-[#9AA8A2]">{p.loadPowerW.toFixed(2)}W</td>
                  <td className="px-3 py-1.5 text-white">{Math.round(p.batterySocPct)}%</td>
                  <td className="px-3 py-1.5 text-[#7C8883]">{p.tempCelsius.toFixed(1)}°C</td>
                  <td className="px-4 py-1.5">
                    {p.syncedFromOffline ? (
                      <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] text-[#F59E0B]">LittleFS</span>
                    ) : (
                      <span className="text-[#34D399]">Live</span>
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
