import React, { useEffect, useState } from 'react';
import {
  Activity,
  FlaskConical,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Thermometer,
  X,
  Zap,
} from 'lucide-react';
import type { DashboardSnapshot } from '../lib/api';

interface CustomSimValues {
  batterySocPct: number;
  solarPowerW: number;
  tempCelsius: number;
  ldrLightPct: number;
}

interface Props {
  open: boolean;
  data: DashboardSnapshot;
  busy: boolean;
  timelapseActive: boolean;
  lang: 'fil' | 'en';
  onApplyCustom: (values: CustomSimValues) => Promise<void>;
  onStartTimelapse: () => void;
  onStopTimelapse: () => void;
  onClose: () => void;
}

export function SimulateLabModal({
  open,
  data,
  busy,
  timelapseActive,
  lang,
  onApplyCustom,
  onStartTimelapse,
  onStopTimelapse,
  onClose,
}: Props) {
  const { device, latest, zones } = data;
  const maxSolarW = device.batteryCapacityWh >= 500 ? 800 : 12;

  const [soc, setSoc] = useState(Math.round(latest.batterySocPct));
  const [solarW, setSolarW] = useState(Number(latest.solarPowerW.toFixed(1)));
  const [tempC, setTempC] = useState(Number(latest.tempCelsius.toFixed(1)));
  const [ldrPct, setLdrPct] = useState(Math.round(latest.ldrLightPct));

  useEffect(() => {
    if (!open) return;
    setSoc(Math.round(latest.batterySocPct));
    setSolarW(Math.min(maxSolarW, Number(latest.solarPowerW.toFixed(1))));
    setTempC(Number(latest.tempCelsius.toFixed(1)));
    setLdrPct(Math.round(latest.ldrLightPct));
  }, [open]);

  if (!open) return null;

  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);
  const thermalEmergency = tempC >= 46;
  const reserveFloor = device.reserveSocPct;

  const predictZone = (z: (typeof zones)[number]) => {
    if (z.priorityTier === 1) {
      return soc <= reserveFloor - 5
        ? { on: false, note: 'DEEP RESERVE CUTOFF' }
        : { on: true, note: 'PROTECTED BUS' };
    }
    if (thermalEmergency) return { on: false, note: 'THERMAL PROTECT (>=46°C)' };
    if (soc < z.shedBelowSocPct) return { on: false, note: `AUTO-SHED (<${z.shedBelowSocPct}%)` };
    if (!z.currentState && z.shedByAutomation && soc < z.restoreAboveSocPct) {
      return { on: false, note: `HYSTERESIS HOLD (<${z.restoreAboveSocPct}%)` };
    }
    return { on: true, note: 'ACTIVE ON' };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90dvh] rounded-2xl sg-card-elevated overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#34D399]/12 border border-[#34D399]/30 flex items-center justify-center">
              <FlaskConical className="h-4 w-4 text-[#34D399]" />
            </div>
            <div>
              <h2 className="text-sm font-medium text-white">
                {t('Interactive Hardware Simulation Lab', 'Interactive Hardware Simulation Lab')}
              </h2>
              <p className="font-mono text-[10px] text-[#7C8883]">
                {device.deviceCode} · LIVE EDGE HYSTERESIS &amp; TELEMETRY SANDBOX
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7C8883] hover:text-white cursor-pointer"
            aria-label="Close simulation lab"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 24h Automated Defense Timelapse Demo */}
          <div className="rounded-xl border border-[#34D399]/25 bg-[#34D399]/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-white font-medium">
                <Activity className="h-3.5 w-3.5 text-[#34D399]" />
                <span>{t('Auto-Cycle Defense Demo (24h Weather → Brownout → Recovery)', 'Auto-Cycle Defense Demo (24h Weather → Brownout → Recovery)')}</span>
              </div>
              <p className="text-[11px] text-[#9AA8A2]">
                {t(
                  'Automatic na nagpapalit ng telemetry para ipakita ang load-shedding at hysteresis nang hands-free.',
                  'Steps automatically through Sunny, Cloudy, Typhoon Brownout, Hysteresis Hold (45%), and Recovery.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (timelapseActive) {
                  onStopTimelapse();
                } else {
                  onStartTimelapse();
                  onClose();
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                timelapseActive
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : 'bg-white text-[#090C0B] hover:bg-[#E6ECE9]'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              {timelapseActive ? t('Ihinto ang Demo', 'Stop Cycle') : t('Simulan ang Demo', 'Run Live Cycle')}
            </button>
          </div>

          {/* Interactive Sensor Sliders */}
          <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#9AA8A2]">
                <Sliders className="h-3 w-3 text-[#34D399]" />
                {t('Custom Sensor Injection', 'Custom Sensor Injection')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '88% Sunny', s: 88, p: Number((maxSolarW * 0.55).toFixed(1)), t: 33, l: 92 },
                  { label: '45% Hysteresis', s: 45, p: Number((maxSolarW * 0.18).toFixed(1)), t: 31, l: 42 },
                  { label: '30% Brownout', s: 30, p: 0.2, t: 29, l: 10 },
                  { label: '49°C Overheat', s: 72, p: Number((maxSolarW * 0.4).toFixed(1)), t: 49, l: 88 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSoc(preset.s);
                      setSolarW(preset.p);
                      setTempC(preset.t);
                      setLdrPct(preset.l);
                    }}
                    className="rounded-md border border-white/[0.09] bg-[#111514] hover:border-white/25 px-2 py-0.5 font-mono text-[9.5px] text-[#C8D1CD] hover:text-white cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9AA8A2]">Battery SoC</span>
                  <span className="font-mono font-semibold text-white">{soc}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={1}
                  value={soc}
                  onChange={(e) => setSoc(Number(e.target.value))}
                  className="sg-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="inline-flex items-center gap-1 text-[#9AA8A2]">
                    <Zap className="h-3 w-3 text-[#34D399]" />
                    Solar PV Power
                  </span>
                  <span className="font-mono font-semibold text-white">{solarW.toFixed(1)} W</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxSolarW}
                  step={maxSolarW > 50 ? 10 : 0.2}
                  value={solarW}
                  onChange={(e) => setSolarW(Number(e.target.value))}
                  className="sg-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="inline-flex items-center gap-1 text-[#9AA8A2]">
                    <Thermometer className="h-3 w-3 text-amber-400" />
                    Battery Enclosure Temp
                  </span>
                  <span className={`font-mono font-semibold ${tempC >= 46 ? 'text-red-400' : 'text-white'}`}>
                    {tempC.toFixed(1)}°C
                  </span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={55}
                  step={0.5}
                  value={tempC}
                  onChange={(e) => setTempC(Number(e.target.value))}
                  className="sg-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9AA8A2]">Ambient Sun (LDR)</span>
                  <span className="font-mono font-semibold text-white">{ldrPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={ldrPct}
                  onChange={(e) => setLdrPct(Number(e.target.value))}
                  className="sg-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Live Predicted Relay Decision Preview */}
          <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3.5 space-y-2">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[#7C8883]">
              <span>Predicted Relay Outcome (Hysteresis Engine)</span>
              <span>Reserve Floor: {reserveFloor}%</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {zones.map((z) => {
                const outcome = predictZone(z);
                return (
                  <div
                    key={z.id}
                    className={`rounded-lg border px-2.5 py-2 ${
                      outcome.on
                        ? 'border-[#34D399]/30 bg-[#34D399]/[0.07]'
                        : 'border-red-500/30 bg-red-500/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-white">
                        Tier {z.priorityTier}
                      </span>
                      {outcome.on ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                      )}
                    </div>
                    <div
                      className={`mt-1 font-mono text-[9.5px] font-medium ${
                        outcome.on ? 'text-[#34D399]' : 'text-red-300'
                      }`}
                    >
                      {outcome.note}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] flex items-center justify-end gap-2 shrink-0 bg-[#111514]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/[0.10] px-3.5 py-2 text-xs text-[#9AA8A2] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await onApplyCustom({
                batterySocPct: soc,
                solarPowerW: solarW,
                tempCelsius: tempC,
                ldrLightPct: ldrPct,
              });
              onClose();
            }}
            className="rounded-xl bg-white hover:bg-[#E6ECE9] px-4 py-2 text-xs font-semibold text-[#090C0B] cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Injecting...' : t('I-apply sa Live Microgrid', 'Inject Telemetry Now')}
          </button>
        </div>
      </div>
    </div>
  );
}
