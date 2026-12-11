import React, { useState } from 'react';
import type { DashboardSnapshot } from '../lib/api';

interface Props {
  data: DashboardSnapshot;
}

/**
 * Pixel-proportioned 240x320 ILI9341 2.4" TFT SPI Hardware Screen Simulator
 * Styled strictly in Paul's 6-tone Emerald Palette (#051F20 -> #0B2B26 -> #163832 -> #235347 -> #8EB69B -> #DAF1DE).
 */
export function TftHudSimulator({ data }: Props) {
  const [screen, setScreen] = useState<0 | 1 | 2>(0);
  const { latest, analytics, zones, device, alerts } = data;
  const activeAlerts = alerts.filter((a) => !a.resolved);

  const isCritical =
    latest.operatingMode === 'THERMAL_PROTECT' || latest.operatingMode === 'BROWNOUT_CRITICAL';
  const isEco = latest.operatingMode === 'ECO_SHED';

  const modeBg = isCritical ? '#EF4444' : isEco ? '#8EB69B' : '#DAF1DE';
  const modeText = isCritical ? '#FFFFFF' : '#051F20';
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
    latest.batterySocPct <= 35 ? '#EF4444' : latest.batterySocPct < 65 ? '#8EB69B' : '#DAF1DE';

  return (
    <div className="flex flex-col items-center">
      {/* Sleek Minimal Matte Hardware Bezel */}
      <div className="rounded-[24px] bg-[#051F20] p-3.5 shadow-[0_18px_36px_-14px_rgba(5,31,32,0.5)] border border-[#235347]/55">
        <div className="flex items-center justify-between px-1 pb-2 text-[9px] font-mono text-[#8EB69B]">
          <span>ILI9341 · 2.4&quot; SPI</span>
          <span>240×320</span>
        </div>

        {/* Exact 240x320 Display Viewport */}
        <div className="w-[240px] h-[320px] rounded-xl overflow-hidden bg-[#051F20] border border-[#235347]/60 font-mono text-[#DAF1DE] flex flex-col justify-between select-none">
          {/* Top Bar */}
          <div className="h-7 px-2.5 bg-[#0B2B26] border-b border-[#163832] flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[#DAF1DE]">
              SINAGGRID<span className="text-[#8EB69B]">.PH</span>
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[8px] font-bold"
              style={{ backgroundColor: modeBg, color: modeText }}
            >
              {modeLabel}
            </span>
          </div>

          {/* SCREEN 1: MAIN ENERGY HUD */}
          {screen === 0 && (
            <div className="flex-1 p-2.5 flex flex-col justify-between">
              {/* Battery Card */}
              <div className="rounded-lg bg-[#0B2B26] border border-[#163832] p-2.5">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[8px] text-[#8EB69B]">BATTERY SOC</div>
                    <div
                      className="text-2xl font-bold leading-none mt-1"
                      style={{ color: socBarColor }}
                    >
                      {Math.round(latest.batterySocPct)}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-[#DAF1DE]">{latest.batteryVoltageV.toFixed(2)}V</div>
                    <div className="text-[8px] text-[#8EB69B] mt-0.5">
                      {analytics.estimatedRuntimeHours !== null
                        ? `${analytics.estimatedRuntimeHours}H LEFT`
                        : analytics.estimatedTimeToFullHours !== null
                        ? `FULL ${analytics.estimatedTimeToFullHours}H`
                        : 'CHARGED'}
                    </div>
                  </div>
                </div>
                <div className="h-2 w-full bg-[#051F20] rounded-full mt-2.5 overflow-hidden border border-[#163832]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, latest.batterySocPct)}%`, backgroundColor: socBarColor }}
                  />
                </div>
              </div>

              {/* Dual Power Cards */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-[#0B2B26] border border-[#235347] p-2">
                  <div className="text-[8px] text-[#8EB69B]">SOLAR IN</div>
                  <div className="text-base font-bold text-[#DAF1DE] mt-0.5">
                    {latest.solarPowerW.toFixed(2)}W
                  </div>
                  <div className="text-[8px] text-[#8EB69B]/80">
                    {latest.solarVoltageV.toFixed(1)}V · {latest.solarCurrentA.toFixed(2)}A
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B2B26] border border-[#163832] p-2">
                  <div className="text-[8px] text-[#8EB69B]">HOUSE LOAD</div>
                  <div className="text-base font-bold text-[#DAF1DE] mt-0.5">
                    {latest.loadPowerW.toFixed(2)}W
                  </div>
                  <div className="text-[8px] text-[#8EB69B]/80">
                    {latest.loadVoltageV.toFixed(1)}V · {latest.loadCurrentA.toFixed(2)}A
                  </div>
                </div>
              </div>

              {/* 3-Tier Relay Pills */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {zones.map((z) => (
                  <div
                    key={z.channelNum}
                    className={`rounded-lg py-1.5 px-1 border text-[8px] font-bold ${
                      z.currentState
                        ? 'bg-[#163832] border-[#235347] text-[#DAF1DE]'
                        : 'bg-[#051F20] border-red-500/60 text-red-400'
                    }`}
                  >
                    <div className="text-[#8EB69B]">T{z.priorityTier}</div>
                    <div className="text-[9px] mt-0.5">{z.currentState ? 'ON' : 'SHED'}</div>
                  </div>
                ))}
              </div>

              {/* Net Flow Footer Line */}
              <div className="flex items-center justify-between text-[9px] text-[#8EB69B] border-t border-[#163832] pt-1.5">
                <span>
                  NET{' '}
                  <strong className={analytics.netPowerW >= 0 ? 'text-[#DAF1DE]' : 'text-red-400'}>
                    {analytics.netPowerW >= 0 ? '+' : ''}
                    {analytics.netPowerW.toFixed(1)}W
                  </strong>
                </span>
                <span>
                  TEMP{' '}
                  <strong className={latest.tempCelsius >= 45 ? 'text-red-400' : 'text-[#DAF1DE]'}>
                    {latest.tempCelsius.toFixed(1)}°C
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* SCREEN 2: PRIORITY ZONES */}
          {screen === 1 && (
            <div className="flex-1 p-2.5 flex flex-col gap-2">
              <div className="text-[8px] font-bold text-[#8EB69B] tracking-widest">
                PRIORITY LOAD ZONES
              </div>
              {zones.map((z) => (
                <div
                  key={z.channelNum}
                  className="rounded-lg bg-[#0B2B26] border border-[#163832] p-2 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-[#DAF1DE] truncate">
                      T{z.priorityTier} {z.zoneName.split('·')[1]?.trim() ?? z.zoneName}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${
                        z.currentState ? 'bg-[#DAF1DE] text-[#051F20]' : 'bg-red-500/90 text-white'
                      }`}
                    >
                      {z.currentState ? 'ON' : 'SHED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[8px] text-[#8EB69B]">
                    <span>{z.relayGpio ? `GPIO ${z.relayGpio}` : 'PROTECTED'}</span>
                    <span>&lt;{z.shedBelowSocPct}% / ≥{z.restoreAboveSocPct}%</span>
                  </div>
                </div>
              ))}
              <div className="mt-auto text-[8px] text-[#8EB69B]">
                BONUS: +{analytics.runtimeBonusPct}% EMERGENCY LIFE
              </div>
            </div>
          )}

          {/* SCREEN 3: HEALTH & SYNC */}
          {screen === 2 && (
            <div className="flex-1 p-2.5 flex flex-col justify-between text-[9px]">
              <div className="text-[8px] font-bold text-[#8EB69B] tracking-widest">
                EDGE HEALTH &amp; SYNC
              </div>
              <div className="space-y-1.5 bg-[#0B2B26] border border-[#163832] rounded-lg p-2.5">
                <div className="flex justify-between">
                  <span className="text-[#8EB69B]">NODE</span>
                  <span className="text-[#DAF1DE]">{device.deviceCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8EB69B]">SYNC</span>
                  <span className="text-[#DAF1DE] font-bold">ONLINE</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8EB69B]">SUN LDR</span>
                  <span className="text-[#DAF1DE]">{Math.round(latest.ldrLightPct)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8EB69B]">TEMP</span>
                  <span className={latest.tempCelsius >= 45 ? 'text-red-400 font-bold' : 'text-[#DAF1DE]'}>
                    {latest.tempCelsius.toFixed(1)} °C
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8EB69B]">SAVED</span>
                  <span className="text-[#DAF1DE] font-bold">PHP {analytics.estimatedSavingsPhp.toFixed(2)}</span>
                </div>
              </div>

              <div className="rounded-lg bg-[#0B2B26] border border-[#163832] p-2">
                <div className="text-[8px] text-[#8EB69B]">ALERTS ({activeAlerts.length})</div>
                <div className="text-[8px] text-[#DAF1DE]/90 mt-0.5 line-clamp-2">
                  {activeAlerts[0]?.message ?? 'Nominal. All edge checks green.'}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Bar */}
          <div className="h-5.5 px-2.5 bg-[#0B2B26] border-t border-[#163832] flex items-center justify-between text-[8px] text-[#8EB69B]">
            <span>0{screen + 1}/03</span>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    screen === i ? 'w-4 bg-[#DAF1DE]' : 'w-1.5 bg-[#235347]'
                  }`}
                />
              ))}
            </div>
            <span>ESP32</span>
          </div>
        </div>

        {/* Physical Button Row */}
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="text-[10px] font-mono text-[#8EB69B]">BTN · GPIO14</span>
          <button
            type="button"
            onClick={() => setScreen((s) => ((s + 1) % 3) as 0 | 1 | 2)}
            className="rounded-lg bg-[#DAF1DE] hover:bg-white active:scale-95 px-3 py-1 font-mono text-[10px] font-bold text-[#051F20] transition-all cursor-pointer"
          >
            NEXT ▸
          </button>
        </div>
      </div>
    </div>
  );
}
