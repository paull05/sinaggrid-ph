import React, { useState } from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
}

/**
 * Pixel-proportioned 320x240 LANDSCAPE ILI9341 2.4" TFT SPI Hardware Screen Simulator
 * Matches physical ESP32 tft.setRotation(1) landscape orientation cleanly.
 */
export function TftHudSimulator({ data }: Props) {
  const [screen, setScreen] = useState<0 | 1 | 2>(0);
  const { latest, analytics, zones, device, alerts } = data;
  const activeAlerts = alerts.filter((a) => !a.resolved);

  const isCritical =
    latest.operatingMode === 'THERMAL_PROTECT' || latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isEco = latest.operatingMode === 'ECO_SHED';

  const modeBg = isCritical ? '#EF4444' : isEco ? '#F59E0B' : '#34D399';
  const modeText = isCritical ? '#FFFFFF' : '#090C0B';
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

  const socBarColor =
    latest.batterySocPct <= 35 ? '#EF4444' : latest.batterySocPct < 65 ? '#F59E0B' : '#34D399';

  return (
    <div className="flex flex-col items-center">
      {/* Authentic 2.4" Landscape Matte Hardware Bezel */}
      <div className="rounded-2xl bg-[#111514] p-3.5 border border-white/[0.12] shadow-2xl">
        <div className="flex items-center justify-between px-1 pb-2 text-[9.5px] font-mono text-[#7C8883]">
          <span>ILI9341 · 2.4&quot; SPI · ROTATION(1)</span>
          <span>320×240 LANDSCAPE</span>
        </div>

        {/* Exact 320x240 Landscape Display Viewport */}
        <div className="relative w-[320px] h-[240px] rounded-lg overflow-hidden bg-[#070B0A] border border-white/[0.14] font-mono text-[#F2F5F4] flex flex-col justify-between select-none">
          {/* Subtle Hardware TFT Micro-Scanline Overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-[0.06]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, #FFFFFF 0px, #FFFFFF 1px, transparent 1px, transparent 3px)',
            }}
          />

          {/* Top 26px Status Bar */}
          <div className="relative z-20 h-6.5 px-2.5 bg-[#0E1312] border-b border-white/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
              <span className="text-[10px] font-bold tracking-wider text-white">
                SINAGGRID<span className="text-[#34D399]">.PH</span>
              </span>
              <span className="text-[8.5px] text-[#7C8883]">{device.deviceCode}</span>
            </div>
            <span
              className="rounded px-1.5 py-0.5 text-[8px] font-bold transition-colors duration-300"
              style={{ backgroundColor: modeBg, color: modeText }}
            >
              {modeLabel}
            </span>
          </div>

          {/* SCREEN 1: MAIN ENERGY HUD (2-COLUMN LANDSCAPE LAYOUT) */}
          {screen === 0 && (
            <div key="scr-0" className="animate-tft-in flex-1 p-2.5 flex flex-col justify-between gap-2 min-h-0">
              <div className="flex-1 grid grid-cols-12 gap-2 min-h-0">
                {/* Left 7 Cols: Battery SoC + Bar + 3-Tier Strip */}
                <div className="col-span-7 rounded-lg bg-[#0E1312] border border-white/[0.08] p-2.5 flex flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[8px] text-[#7C8883]">BATTERY SOC</div>
                      <div
                        className="text-[28px] font-bold leading-none mt-1"
                        style={{ color: socBarColor }}
                      >
                        {Math.round(latest.batterySocPct)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-white">{latest.batteryVoltageV.toFixed(2)}V</div>
                      <div className="text-[8px] text-[#7C8883] mt-0.5">
                        {analytics.estimatedRuntimeHours !== null
                          ? `${analytics.estimatedRuntimeHours}H LEFT`
                          : analytics.estimatedTimeToFullHours !== null
                          ? `FULL ${analytics.estimatedTimeToFullHours}H`
                          : 'CHARGED'}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="h-2 w-full bg-[#070B0A] rounded-full overflow-hidden border border-white/[0.08]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          analytics.netPowerW > 0 ? 'sg-tft-charging-bar' : ''
                        }`}
                        style={{
                          width: `${Math.max(4, latest.batterySocPct)}%`,
                          backgroundColor: socBarColor,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1 mt-2 text-center">
                      {zones.map((z) => (
                        <div
                          key={z.channelNum}
                          className={`rounded py-1 border text-[8px] font-bold ${
                            z.currentState
                              ? 'bg-[#34D399]/12 border-[#34D399]/35 text-[#34D399]'
                              : 'bg-red-500/12 border-red-500/40 text-red-400'
                          }`}
                        >
                          T{z.priorityTier} {z.currentState ? 'ON' : 'OFF'}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right 5 Cols: Solar PV + House Load Stacked */}
                <div className="col-span-5 flex flex-col gap-2">
                  <div className="flex-1 rounded-lg bg-[#0E1312] border border-[#34D399]/25 p-2 flex flex-col justify-between">
                    <div className="text-[8px] text-[#7C8883]">SOLAR IN</div>
                    <div className="text-base font-bold text-[#34D399] leading-none">
                      {latest.solarPowerW.toFixed(2)}W
                    </div>
                    <div className="text-[8px] text-[#7C8883]">
                      {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                    </div>
                  </div>

                  <div className="flex-1 rounded-lg bg-[#0E1312] border border-white/[0.08] p-2 flex flex-col justify-between">
                    <div className="text-[8px] text-[#7C8883]">HOUSE LOAD</div>
                    <div className="text-base font-bold text-white leading-none">
                      {latest.loadPowerW.toFixed(2)}W
                    </div>
                    <div className="text-[8px] text-[#7C8883]">
                      {latest.loadVoltageV.toFixed(1)}V · {latest.loadCurrentA.toFixed(2)}A
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Telemetry Strip */}
              <div className="flex items-center justify-between text-[8.5px] text-[#7C8883] border-t border-white/[0.08] pt-1.5">
                <span>
                  NET{' '}
                  <strong className={analytics.netPowerW >= 0 ? 'text-[#34D399]' : 'text-red-400'}>
                    {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W
                  </strong>
                </span>
                <span>
                  TEMP{' '}
                  <strong className={latest.tempCelsius >= 45 ? 'text-red-400' : 'text-white'}>
                    {latest.tempCelsius.toFixed(1)}°C
                  </strong>
                </span>
                <span>
                  SAVED <strong className="text-white">₱{analytics.estimatedSavingsPhp.toFixed(1)}</strong>
                </span>
              </div>
            </div>
          )}

          {/* SCREEN 2: 3-TIER PRIORITY RELAYS (WIDE LANDSCAPE TABLE) */}
          {screen === 1 && (
            <div key="scr-1" className="animate-tft-in flex-1 p-2.5 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between text-[8.5px] font-bold text-[#7C8883] tracking-wider">
                <span>PRIORITY LOAD ZONES</span>
                <span className="text-[#34D399]">+{analytics.runtimeBonusPct}% LIFE</span>
              </div>

              <div className="flex-1 flex flex-col justify-between gap-1.5">
                {zones.map((z) => (
                  <div
                    key={z.channelNum}
                    className="rounded-lg bg-[#0E1312] border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-bold text-white truncate">
                        T{z.priorityTier} · {z.zoneName.split('·')[1]?.trim() ?? z.zoneName}
                      </div>
                      <div className="text-[8px] text-[#7C8883]">
                        {z.relayGpio ? `GPIO ${z.relayGpio}` : 'PROTECTED BUS'} · OFF &lt;{z.shedBelowSocPct}% / ON ≥{z.restoreAboveSocPct}%
                      </div>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[8.5px] font-bold shrink-0 ${
                        z.currentState ? 'bg-[#34D399] text-[#090C0B]' : 'bg-red-500 text-white'
                      }`}
                    >
                      {z.currentState ? 'ON' : 'SHED'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCREEN 3: EDGE HEALTH & ALERTS (LANDSCAPE 2-COL) */}
          {screen === 2 && (
            <div key="scr-2" className="animate-tft-in flex-1 p-2.5 grid grid-cols-12 gap-2 text-[9px]">
              <div className="col-span-6 rounded-lg bg-[#0E1312] border border-white/[0.08] p-2.5 flex flex-col justify-between">
                <div className="text-[8px] font-bold text-[#7C8883] tracking-wider">EDGE DIAGNOSTICS</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">LINK</span>
                    <span className="text-[#34D399] font-bold">ONLINE</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">LDR</span>
                    <span className="text-white">{Math.round(latest.ldrLightPct)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">TEMP</span>
                    <span className={latest.tempCelsius >= 45 ? 'text-red-400 font-bold' : 'text-white'}>
                      {latest.tempCelsius.toFixed(1)}°C
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7C8883]">SAVED</span>
                    <span className="text-white font-bold">₱{analytics.estimatedSavingsPhp.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="col-span-6 rounded-lg bg-[#0E1312] border border-white/[0.08] p-2.5 flex flex-col justify-between">
                <div className="text-[8px] font-bold text-[#7C8883] tracking-wider">
                  ACTIVE ALERTS ({activeAlerts.length})
                </div>
                <div className="text-[8.5px] text-white/90 leading-relaxed line-clamp-4">
                  {activeAlerts[0]?.message ?? 'System nominal. All priority relays and sensors healthy.'}
                </div>
                <div className="text-[8px] text-[#34D399] border-t border-white/[0.08] pt-1">
                  LITTLEFS BUFFER: READY
                </div>
              </div>
            </div>
          )}

          {/* Bottom 22px Pager Strip */}
          <div className="h-5.5 px-2.5 bg-[#0E1312] border-t border-white/[0.08] flex items-center justify-between text-[8px] text-[#7C8883] shrink-0">
            <span>SCR 0{screen + 1}/03</span>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    screen === i ? 'w-4 bg-[#34D399]' : 'w-1.5 bg-white/15'
                  }`}
                />
              ))}
            </div>
            <span>ESP32-SPI</span>
          </div>
        </div>

        {/* Physical Hardware Button Row */}
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="text-[10px] font-mono text-[#7C8883]">BOOT / GPIO14 · SCREEN SWITCH</span>
          <button
            type="button"
            onClick={() => setScreen((s) => ((s + 1) % 3) as 0 | 1 | 2)}
            className="rounded-lg bg-white hover:bg-[#E6ECE9] active:scale-95 px-3 py-1 font-mono text-[10px] font-bold text-[#090C0B] transition-all cursor-pointer"
          >
            NEXT ▸
          </button>
        </div>
      </div>
    </div>
  );
}
