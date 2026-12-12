import React, { useState } from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
}

/**
 * Precision 320x240 LANDSCAPE ILI9341 2.4" TFT SPI Hardware Instrument Simulator
 * Matches ESP32 tft.setRotation(1) landscape orientation with clean embedded telemetry cluster.
 */
export function TftHudSimulator({ data }: Props) {
  const [screen, setScreen] = useState<0 | 1 | 2>(0);
  const { latest, analytics, zones, device, alerts } = data;
  const activeAlerts = alerts.filter((a) => !a.resolved);

  const isCritical =
    latest.operatingMode === 'THERMAL_PROTECT' || latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isEco = latest.operatingMode === 'ECO_SHED';

  const modeColor = isCritical ? '#EF4444' : isEco ? '#F59E0B' : '#34D399';
  const modeLabel =
    latest.operatingMode === 'SOLAR_SURPLUS'
      ? 'SURPLUS'
      : latest.operatingMode === 'BALANCED'
      ? 'BALANCED'
      : latest.operatingMode === 'ECO_SHED'
      ? 'ECO SHED'
      : latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? 'BROWNOUT'
      : 'THERMAL!';

  const socPct = Math.min(100, Math.max(0, Math.round(latest.batterySocPct)));
  const socColor = socPct <= 35 ? '#EF4444' : socPct < 65 ? '#F59E0B' : '#34D399';

  // 270-degree embedded instrument radial arc math (radius 36)
  const r = 36;
  const fullCirc = 2 * Math.PI * r;
  const arcLen = fullCirc * 0.75; // 270 deg sweep
  const filledArc = (socPct / 100) * arcLen;

  return (
    <div className="flex flex-col items-center">
      {/* Precision Matte Embedded Hardware Module Bezel */}
      <div className="relative rounded-2xl bg-[#101413] p-4 border border-white/[0.12] shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
        {/* 4 Subtle Machined Corner Mounting Dots */}
        <span aria-hidden="true" className="absolute top-2 left-2 h-1.5 w-1.5 rounded-full bg-white/[0.12]" />
        <span aria-hidden="true" className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-white/[0.12]" />
        <span aria-hidden="true" className="absolute bottom-2 left-2 h-1.5 w-1.5 rounded-full bg-white/[0.12]" />
        <span aria-hidden="true" className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-white/[0.12]" />

        {/* Top Hardware Silkscreen Label */}
        <div className="flex items-center justify-between px-1 pb-2 text-[9px] font-mono tracking-wider text-[#6E7A75]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
            ILI9341 · 2.4&quot; SPI
          </span>
          <span>320×240 · ROT(1)</span>
        </div>

        {/* Exact 320x240 Landscape Active Display Viewport */}
        <div className="relative w-[320px] h-[240px] rounded-lg overflow-hidden bg-[#060908] border border-white/[0.15] font-mono text-[#F2F5F4] flex flex-col justify-between select-none">
          {/* Ultra-Subtle LCD Pixel Scanline Texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-[0.045]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, #FFFFFF 0px, #FFFFFF 1px, transparent 1px, transparent 3px)',
            }}
          />

          {/* Top 24px Embedded Status Header */}
          <div className="relative z-20 h-6 px-2.5 bg-[#0C100F] border-b border-white/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[9.5px] font-bold tracking-wider text-white">
                SINAGGRID<span className="text-[#34D399]">.PH</span>
              </span>
              <span className="text-[8px] text-[#6E7A75]">· {device.deviceCode}</span>
            </div>
            <span
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[7.5px] font-bold tracking-wider"
              style={{
                backgroundColor: `${modeColor}22`,
                color: modeColor,
                border: `1px solid ${modeColor}55`,
              }}
            >
              <span className="h-1 w-1 rounded-full" style={{ backgroundColor: modeColor }} />
              {modeLabel}
            </span>
          </div>

          {/* ==================== SCREEN 01: PRECISION INSTRUMENT HUD ==================== */}
          {screen === 0 && (
            <div key="scr-0" className="animate-tft-in flex-1 p-2.5 flex flex-col justify-between gap-2 min-h-0">
              <div className="flex-1 grid grid-cols-12 gap-2.5 min-h-0 items-center">
                {/* Left 6 Cols: 270-Degree Radial Battery Instrument Gauge */}
                <div className="col-span-6 h-full rounded-lg bg-[#0C100F] border border-white/[0.07] p-2 flex flex-col items-center justify-between">
                  <div className="w-full flex items-center justify-between text-[7.5px] text-[#6E7A75]">
                    <span>BATT SOC</span>
                    <span className="text-white/90">{latest.batteryVoltageV.toFixed(2)}V</span>
                  </div>

                  <div className="relative flex items-center justify-center my-0.5">
                    <svg width="92" height="84" viewBox="0 0 92 92">
                      {/* Background 270-deg track */}
                      <circle
                        cx="46"
                        cy="46"
                        r={r}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={`${arcLen} ${fullCirc}`}
                        transform="rotate(135 46 46)"
                      />
                      {/* Live Animated Charge Arc */}
                      <circle
                        cx="46"
                        cy="46"
                        r={r}
                        fill="none"
                        stroke={socColor}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={`${filledArc} ${fullCirc}`}
                        transform="rotate(135 46 46)"
                        className="transition-all duration-700"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
                      <span className="text-[22px] font-bold leading-none text-white">
                        {socPct}
                        <span className="text-[10px] text-[#7C8883]">%</span>
                      </span>
                      <span className="text-[7.5px] text-[#7C8883] mt-1">
                        {analytics.estimatedRuntimeHours !== null
                          ? `${analytics.estimatedRuntimeHours}H LEFT`
                          : analytics.estimatedTimeToFullHours !== null
                          ? `FULL ${analytics.estimatedTimeToFullHours}H`
                          : 'CHARGED'}
                      </span>
                    </div>
                  </div>

                  {/* Thin Charging Activity Strip */}
                  <div className="w-full h-1 rounded-full bg-[#060908] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        analytics.netPowerW > 0 ? 'sg-tft-charging-bar' : ''
                      }`}
                      style={{ width: `${Math.max(6, socPct)}%`, backgroundColor: socColor }}
                    />
                  </div>
                </div>

                {/* Right 6 Cols: Crisp Telemetry Stack + 3-Tier Strip */}
                <div className="col-span-6 h-full flex flex-col justify-between gap-1.5">
                  <div className="rounded-lg bg-[#0C100F] border border-white/[0.07] divide-y divide-white/[0.06] px-2.5 py-1 flex-1 flex flex-col justify-around">
                    <div className="flex items-baseline justify-between py-1">
                      <span className="text-[8px] text-[#7C8883]">SOLAR PV</span>
                      <span className="text-[13px] font-bold text-[#34D399]">
                        {latest.solarPowerW.toFixed(2)}
                        <span className="text-[8px] font-normal ml-0.5">W</span>
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between py-1">
                      <span className="text-[8px] text-[#7C8883]">LOAD BUS</span>
                      <span className="text-[13px] font-bold text-white">
                        {latest.loadPowerW.toFixed(2)}
                        <span className="text-[8px] font-normal text-[#7C8883] ml-0.5">W</span>
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between py-1">
                      <span className="text-[8px] text-[#7C8883]">NET FLOW</span>
                      <span
                        className={`text-[11px] font-bold ${
                          analytics.netPowerW >= 0 ? 'text-[#34D399]' : 'text-red-400'
                        }`}
                      >
                        {analytics.netPowerW >= 0 ? '+' : ''}
                        {analytics.netPowerW.toFixed(1)}W
                      </span>
                    </div>
                  </div>

                  {/* Compact 3-Tier Relay Pills */}
                  <div className="grid grid-cols-3 gap-1 text-center">
                    {zones.map((z) => (
                      <div
                        key={z.channelNum}
                        className={`rounded-md py-1 border text-[7.5px] font-bold transition-colors ${
                          z.currentState
                            ? 'bg-[#34D399]/12 border-[#34D399]/35 text-[#34D399]'
                            : 'bg-red-500/12 border-red-500/35 text-red-400'
                        }`}
                      >
                        T{z.priorityTier} {z.currentState ? 'ON' : 'OFF'}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Clean Footer Telemetry Bar */}
              <div className="flex items-center justify-between text-[8px] text-[#7C8883] border-t border-white/[0.07] pt-1">
                <span>
                  TEMP{' '}
                  <strong className={latest.tempCelsius >= 45 ? 'text-red-400' : 'text-white'}>
                    {latest.tempCelsius.toFixed(1)}°C
                  </strong>
                </span>
                <span>
                  LDR <strong className="text-white">{Math.round(latest.ldrLightPct)}%</strong>
                </span>
                <span>
                  SAVED <strong className="text-[#34D399]">₱{analytics.estimatedSavingsPhp.toFixed(2)}</strong>
                </span>
              </div>
            </div>
          )}

          {/* ==================== SCREEN 02: 3-TIER PRIORITY RELAYS ==================== */}
          {screen === 1 && (
            <div key="scr-1" className="animate-tft-in flex-1 p-2.5 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between text-[8px] text-[#7C8883] tracking-wider">
                <span>PRIORITY LOAD CHANNELS</span>
                <span className="text-[#34D399] font-bold">+{analytics.runtimeBonusPct}% LIFE</span>
              </div>

              <div className="flex-1 flex flex-col justify-between gap-1.5">
                {zones.map((z) => (
                  <div
                    key={z.channelNum}
                    className="rounded-lg bg-[#0C100F] border border-white/[0.07] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            z.currentState ? 'bg-[#34D399]' : 'bg-red-400'
                          }`}
                        />
                        <span className="text-[9px] font-bold text-white truncate">
                          T{z.priorityTier} · {z.zoneName.split('·')[1]?.trim() ?? z.zoneName}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[7.5px] text-[#7C8883]">
                          {z.relayGpio ? `GPIO ${z.relayGpio}` : 'PROTECTED'}
                        </span>
                        <div className="flex-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-white/45"
                            style={{ width: `${z.shedBelowSocPct}%` }}
                          />
                        </div>
                        <span className="text-[7.5px] text-[#9AA8A2]">&lt;{z.shedBelowSocPct}%</span>
                      </div>
                    </div>

                    <span
                      className={`rounded px-1.5 py-0.5 text-[8px] font-bold shrink-0 ${
                        z.currentState
                          ? 'bg-[#34D399]/18 text-[#34D399] border border-[#34D399]/35'
                          : 'bg-red-500/20 text-red-300 border border-red-500/35'
                      }`}
                    >
                      {z.currentState ? 'ON' : 'SHED'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== SCREEN 03: EDGE DIAGNOSTICS & ALERTS ==================== */}
          {screen === 2 && (
            <div key="scr-2" className="animate-tft-in flex-1 p-2.5 grid grid-cols-12 gap-2 text-[8.5px]">
              <div className="col-span-6 rounded-lg bg-[#0C100F] border border-white/[0.07] p-2.5 flex flex-col justify-between">
                <div className="text-[7.5px] text-[#7C8883] tracking-wider">ESP32 LINK &amp; HEALTH</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">CLOUD</span>
                    <span className="text-[#34D399] font-bold">CONNECTED</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">BUFFER</span>
                    <span className="text-white">LITTLEFS OK</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">TEMP</span>
                    <span className={latest.tempCelsius >= 45 ? 'text-red-400 font-bold' : 'text-white'}>
                      {latest.tempCelsius.toFixed(1)}°C
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">HARVEST</span>
                    <span className="text-white">{device.totalSolarKwh.toFixed(3)}kWh</span>
                  </div>
                </div>
              </div>

              <div className="col-span-6 rounded-lg bg-[#0C100F] border border-white/[0.07] p-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[7.5px] text-[#7C8883] tracking-wider">
                  <span>ALERTS</span>
                  <span className={activeAlerts.length > 0 ? 'text-amber-300 font-bold' : 'text-[#34D399]'}>
                    {activeAlerts.length} OPEN
                  </span>
                </div>
                <div className="text-[8.5px] text-white/90 leading-relaxed line-clamp-4">
                  {activeAlerts[0]?.message ?? 'All priority relays and edge sensors operating nominally.'}
                </div>
                <div className="text-[7.5px] text-[#6E7A75] border-t border-white/[0.07] pt-1">
                  FW {device.firmwareVersion.slice(0, 14)}
                </div>
              </div>
            </div>
          )}

          {/* Bottom 20px Pager Bar */}
          <div className="relative z-20 h-5 px-2.5 bg-[#0C100F] border-t border-white/[0.08] flex items-center justify-between text-[7.5px] text-[#6E7A75] shrink-0">
            <span>SCR 0{screen + 1}/03</span>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1 rounded-full transition-all ${
                    screen === i ? 'w-4 bg-[#34D399]' : 'w-1.5 bg-white/15'
                  }`}
                />
              ))}
            </div>
            <span>SPI · 40MHz</span>
          </div>
        </div>

        {/* Clean Tactile 3-Screen Hardware Control Strip */}
        <div className="mt-3 flex items-center justify-between gap-2 px-0.5">
          <div className="inline-flex rounded-lg bg-[#090C0B] border border-white/[0.08] p-0.5 font-mono text-[9.5px]">
            {(
              [
                [0, '01 HUD'],
                [1, '02 RELAYS'],
                [2, '03 LINK'],
              ] as const
            ).map(([idx, lbl]) => (
              <button
                key={idx}
                type="button"
                onClick={() => setScreen(idx)}
                className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                  screen === idx ? 'bg-white text-[#090C0B] font-bold' : 'text-[#7C8883] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setScreen((s) => ((s + 1) % 3) as 0 | 1 | 2)}
            className="rounded-lg border border-white/[0.12] bg-[#161B19] hover:border-white/30 active:scale-95 px-2.5 py-1 font-mono text-[9.5px] font-semibold text-white transition-all cursor-pointer"
          >
            NEXT ▸
          </button>
        </div>
      </div>
    </div>
  );
}
