import React, { useState } from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
}

/**
 * Pixel-proportioned 240x320 ILI9341 2.4" TFT SPI Hardware Screen Simulator.
 * Shows the exact 3-screen color HUD rendered on Paul's physical ESP32 TFT display!
 */
export function TftHudSimulator({ data }: Props) {
  const [screen, setScreen] = useState<0 | 1 | 2>(0);
  const { latest, analytics, zones, device, alerts } = data;
  const activeAlerts = alerts.filter((a) => !a.resolved);

  const modeColor =
    latest.operatingMode === 'THERMAL_PROTECT' || latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? '#EF4444'
      : latest.operatingMode === 'ECO_SHED'
      ? '#F59E0B'
      : '#22C55E';

  const modeLabel =
    latest.operatingMode === 'SOLAR_SURPLUS'
      ? 'SURPLUS CHG'
      : latest.operatingMode === 'BALANCED'
      ? 'BALANCED'
      : latest.operatingMode === 'ECO_SHED'
      ? 'ECO SHED'
      : latest.operatingMode === 'BROWNOUT_CRITICAL'
      ? 'BROWNOUT'
      : 'THERMAL!!';

  const socColor =
    latest.batterySocPct <= 35
      ? '#EF4444'
      : latest.batterySocPct < 65
      ? '#F59E0B'
      : '#22C55E';

  return (
    <div className="flex flex-col items-center">
      {/* Realistic Red/Dark 2.4" SPI TFT PCB Module Frame */}
      <div className="rounded-2xl bg-[#18181B] p-3.5 shadow-xl border-2 border-stone-700/80 relative">
        {/* Top SPI Header Pins Strip */}
        <div className="flex items-center justify-between px-1 pb-2 text-[9px] font-mono text-stone-400">
          <span>2.4&quot; TFT SPI · ILI9341</span>
          <span className="text-amber-400">240×320</span>
        </div>

        {/* Actual 240x320 Screen Viewport */}
        <div
          className="w-[240px] h-[320px] rounded-md overflow-hidden bg-[#06120E] border border-emerald-950 font-mono text-white flex flex-col justify-between select-none"
          style={{ boxShadow: 'inset 0 0 24px rgba(16, 185, 129, 0.12)' }}
        >
          {/* TFT Top Status Bar (28px) */}
          <div className="h-7 px-2.5 bg-[#0B221A] border-b border-emerald-900/80 flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-emerald-300">
              SINAGGRID <span className="text-amber-400">PH</span>
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[8px] font-bold text-black"
              style={{ backgroundColor: modeColor }}
            >
              {modeLabel}
            </span>
          </div>

          {/* SCREEN 1: MAIN ENERGY FLOW HUD */}
          {screen === 0 && (
            <div className="flex-1 p-2.5 flex flex-col justify-between">
              {/* Battery Gauge Block */}
              <div className="rounded bg-[#0B1F18] border border-emerald-900/70 p-2">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[8px] text-emerald-400/70">BATTERY SOC</div>
                    <div className="text-2xl font-bold leading-none mt-0.5" style={{ color: socColor }}>
                      {Math.round(latest.batterySocPct)}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-stone-300">{latest.batteryVoltageV.toFixed(2)}V</div>
                    <div className="text-[8px] text-stone-400">
                      {analytics.estimatedRuntimeHours !== null
                        ? `EST ${analytics.estimatedRuntimeHours}h LEFT`
                        : analytics.estimatedTimeToFullHours !== null
                        ? `FULL IN ${analytics.estimatedTimeToFullHours}h`
                        : 'CHARGED'}
                    </div>
                  </div>
                </div>
                <div className="h-2.5 w-full bg-stone-900 rounded-sm mt-2 overflow-hidden border border-stone-800">
                  <div
                    className="h-full transition-all duration-500"
                    style={{ width: `${Math.max(4, latest.batterySocPct)}%`, backgroundColor: socColor }}
                  />
                </div>
              </div>

              {/* Dual Power Tiles: SOLAR IN vs HOUSE LOAD */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded bg-[#19150A] border border-amber-700/60 p-2">
                  <div className="text-[8px] text-amber-400">SOLAR IN</div>
                  <div className="text-base font-bold text-amber-300 mt-0.5">
                    {latest.solarPowerW.toFixed(2)}W
                  </div>
                  <div className="text-[8px] text-amber-200/60">
                    {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                  </div>
                </div>
                <div className="rounded bg-[#0A1916] border border-emerald-700/60 p-2">
                  <div className="text-[8px] text-emerald-400">HOUSE LOAD</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    {latest.loadPowerW.toFixed(2)}W
                  </div>
                  <div className="text-[8px] text-emerald-200/60">
                    {latest.loadVoltageV.toFixed(1)}V · {latest.loadCurrentA.toFixed(2)}A
                  </div>
                </div>
              </div>

              {/* Compact 3-Tier Relay Pill Strip */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {zones.map((z) => (
                  <div
                    key={z.channelNum}
                    className={`rounded py-1.5 px-1 border text-[8px] font-bold ${
                      z.currentState
                        ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                        : 'bg-red-950/80 border-red-600/70 text-red-300'
                    }`}
                  >
                    <div>T{z.priorityTier}</div>
                    <div className="text-[9px] mt-0.5">{z.currentState ? 'ON' : 'SHED'}</div>
                  </div>
                ))}
              </div>

              {/* Net Balance + Temp Strip */}
              <div className="flex items-center justify-between text-[9px] text-stone-400 border-t border-emerald-950 pt-1.5">
                <span>
                  NET:{' '}
                  <strong className={analytics.netPowerW >= 0 ? 'text-amber-300' : 'text-red-400'}>
                    {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W
                  </strong>
                </span>
                <span>
                  TEMP:{' '}
                  <strong className={latest.tempCelsius >= 45 ? 'text-red-400' : 'text-emerald-300'}>
                    {latest.tempCelsius.toFixed(1)}C
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* SCREEN 2: PRIORITY ZONE CONTROL MATRIX */}
          {screen === 1 && (
            <div className="flex-1 p-2.5 flex flex-col gap-2">
              <div className="text-[9px] font-bold text-amber-400 tracking-wider">
                LOAD-SHEDDING ZONES
              </div>
              {zones.map((z) => (
                <div
                  key={z.channelNum}
                  className="rounded bg-[#0B1F18] border border-emerald-900/70 p-2 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-white truncate">
                      T{z.priorityTier} {z.zoneName.split('·')[1]?.trim() ?? z.zoneName}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${
                        z.currentState ? 'bg-emerald-500 text-black' : 'bg-red-600 text-white'
                      }`}
                    >
                      {z.currentState ? 'ON' : z.shedByAutomation ? 'AUTO SHED' : 'OFF'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[8px] text-stone-400">
                    <span>{z.relayGpio ? `RELAY GPIO${z.relayGpio}` : 'PROTECTED BUS'}</span>
                    <span>CUT&lt;{z.shedBelowSocPct}% · ON&gt;{z.restoreAboveSocPct}%</span>
                  </div>
                </div>
              ))}
              <div className="mt-auto text-[8px] text-emerald-300/70">
                RUNTIME BONUS: +{analytics.runtimeBonusPct}% EMERGENCY LIFE
              </div>
            </div>
          )}

          {/* SCREEN 3: HEALTH, SAVINGS & SYNC TELEMETRY */}
          {screen === 2 && (
            <div className="flex-1 p-2.5 flex flex-col justify-between text-[9px]">
              <div className="text-[9px] font-bold text-amber-400 tracking-wider">
                SYSTEM &amp; SYNC HEALTH
              </div>
              <div className="space-y-1.5 bg-[#0B1F18] border border-emerald-900/70 rounded p-2">
                <div className="flex justify-between">
                  <span className="text-stone-400">DEVICE</span>
                  <span className="text-emerald-300">{device.deviceCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">WIFI / API</span>
                  <span className="text-emerald-400 font-bold">ONLINE SYNC</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">LDR LIGHT</span>
                  <span className="text-amber-300">{Math.round(latest.ldrLightPct)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">BATT TEMP</span>
                  <span className={latest.tempCelsius >= 45 ? 'text-red-400 font-bold' : 'text-white'}>
                    {latest.tempCelsius.toFixed(1)} °C
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">HARVEST</span>
                  <span className="text-amber-300">{device.totalSolarKwh.toFixed(3)} kWh</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">EST SAVED</span>
                  <span className="text-emerald-300 font-bold">PHP {analytics.estimatedSavingsPhp.toFixed(2)}</span>
                </div>
              </div>

              <div className="rounded bg-stone-950 border border-stone-800 p-2">
                <div className="text-[8px] text-stone-400">ACTIVE ALERTS ({activeAlerts.length})</div>
                <div className="text-[8px] text-amber-300 mt-0.5 line-clamp-2">
                  {activeAlerts[0]?.message ?? 'All systems nominal. No faults detected.'}
                </div>
              </div>
            </div>
          )}

          {/* TFT Bottom Footer Navigation Dots (22px) */}
          <div className="h-5.5 px-2.5 bg-[#071913] border-t border-emerald-950 flex items-center justify-between text-[8px] text-stone-400">
            <span>SCR {screen + 1}/3</span>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 w-3 rounded-full ${screen === i ? 'bg-amber-400' : 'bg-stone-700'}`}
                />
              ))}
            </div>
            <span>ESP32</span>
          </div>
        </div>

        {/* Clickable Physical Tactile Button Simulation (GPIO 14) */}
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="text-[10px] font-mono text-stone-400">BTN · GPIO 14</span>
          <button
            type="button"
            onClick={() => setScreen((s) => ((s + 1) % 3) as 0 | 1 | 2)}
            className="rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 px-3 py-1 font-mono text-[10px] font-bold text-stone-950 shadow transition-all cursor-pointer"
          >
            NEXT SCREEN ▸
          </button>
        </div>
      </div>
    </div>
  );
}
