import React, { useState } from 'react';
import {
  BookOpen,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Printer,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';

type GuideSection =
  | 'overview'
  | 'architecture'
  | 'hardware'
  | 'security'
  | 'defense'
  | 'setup';

interface Props {
  open: boolean;
  lang: 'fil' | 'en';
  onClose: () => void;
}

const SECTIONS: { id: GuideSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'System Overview', icon: BookOpen },
  { id: 'architecture', label: 'Architecture & DB', icon: Database },
  { id: 'hardware', label: 'Hardware & Pinout', icon: Cpu },
  { id: 'security', label: 'Security & ISO 25010', icon: ShieldCheck },
  { id: 'defense', label: 'Defense Flow & Q&A', icon: Layers },
  { id: 'setup', label: 'Setup & Print Papers', icon: Printer },
];

export function SystemGuideModal({ open, lang, onClose }: Props) {
  const [section, setSection] = useState<GuideSection>('overview');
  const t = (fil: string, en: string) => (lang === 'fil' ? fil : en);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] rounded-2xl sg-card-elevated flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#34D399]/15 text-[#34D399] flex items-center justify-center shrink-0">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-white truncate">
                {t('SinagGrid PH — Kumpletong Impormasyon at Dokumentasyon', 'SinagGrid PH — System Guide & Capstone Documentation')}
              </h2>
              <p className="font-mono text-[10px] text-[#7C8883] truncate">
                ARCHITECTURE · HARDWARE BOM · SECURITY · DEFENSE GUIDE · PRINTABLE PAPERS
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7C8883] hover:text-white cursor-pointer shrink-0"
            aria-label="Close documentation reader"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          <aside className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#0B0F0E]/60 p-2.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto shrink-0">
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-left whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#34D399]/15 text-[#34D399] font-medium border border-[#34D399]/30'
                      : 'text-[#9AA8A2] hover:bg-white/[0.05] hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="hidden md:block mt-auto pt-3 border-t border-white/[0.07] space-y-1.5">
              <a
                href="/docs/CAPSTONE_MANUSCRIPT_PRINT.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-white/[0.10] bg-[#111514] hover:border-[#34D399]/40 px-3 py-2 text-[11px] text-white transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Print Manuscript</span>
                </span>
                <ExternalLink className="h-3 w-3 text-[#7C8883]" />
              </a>
              <a
                href="/docs/ISO_25010_EVALUATION_AND_FORMS.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-white/[0.10] bg-[#111514] hover:border-[#34D399]/40 px-3 py-2 text-[11px] text-white transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Printer className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Print Survey Forms</span>
                </span>
                <ExternalLink className="h-3 w-3 text-[#7C8883]" />
              </a>
            </div>
          </aside>

          <div className="md:col-span-8 lg:col-span-9 p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-[#C8D1CD] leading-relaxed">
            {section === 'overview' && (
              <>
                <div>
                  <h3 className="text-sm font-medium text-white mb-1">
                    SinagGrid PH: Autonomous Smart Solar Microgrid Platform
                  </h3>
                  <p>
                    {t(
                      'Solusyon para sa mga lugar sa Pilipinas na madalas mag-brownout at daanan ng bagyo (tulad ng Eastern Visayas / Leyte). Pinagsasama nito ang ESP32 edge controller, 3-tier priority load-shedding, at 12-hour typhoon weather intelligence para hindi maubos agad ang backup battery sa mga hindi kritikal na gamit.',
                      'Built for brownout-prone and typhoon-exposed Philippine communities. It pairs an ESP32 edge controller with deterministic 3-tier priority load-shedding and 12-hour typhoon weather intelligence so non-essential appliances never drain backup reserves needed by critical loads.'
                    )}
                  </p>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#34D399] mb-2">
                    3-Tier Priority Load-Shedding &amp; Anti-Chatter Hysteresis (10% Deadband)
                  </div>
                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-1">
                      <span className="text-white">Tier 1 · Critical Bus (Protected)</span>
                      <span className="text-[#34D399]">Always ON above 15% reserve</span>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-1">
                      <span className="text-white">Tier 2 · Essential Zone (GPIO 26)</span>
                      <span className="text-[#F59E0B]">OFF &lt; 40% SoC · ON &ge; 50% SoC</span>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-1">
                      <span className="text-white">Tier 3 · Comfort Zone (GPIO 27)</span>
                      <span className="text-red-300">OFF &lt; 65% SoC · ON &ge; 75% SoC</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-white">Thermal Overheat Protection</span>
                      <span className="text-red-400">Auto-shed &ge; 46°C · Restore &lt; 43°C</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-white font-medium mb-1">Typhoon Weather Guard</div>
                    <p className="text-[11px] text-[#9AA8A2]">
                      Uses Open-Meteo 12-hour forecast (Asia/Manila) to assess storm risk and raise battery
                      reserve floors proactively before storms arrive.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-white font-medium mb-1">ESG &amp; Carbon Factor</div>
                    <p className="text-[11px] text-[#9AA8A2]">
                      Avoided CO₂ is computed using the Philippine DOE Luzon-Visayas grid emission factor
                      (<span className="font-mono text-white">0.7122 kg CO₂e/kWh</span>) and signed with
                      SHA-256.
                    </p>
                  </div>
                </div>
              </>
            )}

            {section === 'architecture' && (
              <>
                <h3 className="text-sm font-medium text-white">4-Layer Technical Architecture</h3>
                <div className="space-y-2">
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-[#34D399] font-mono text-[10px] uppercase">1. Edge Hardware Layer</div>
                    <p className="mt-1">ESP32 DevKit v1 + 2.4&quot; ILI9341 TFT SPI + 2-Channel Relay + LittleFS offline ring buffer (<span className="font-mono">POST /api/v1/iot/sync-batch</span>).</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-[#34D399] font-mono text-[10px] uppercase">2. Backend REST &amp; IoT API</div>
                    <p className="mt-1">Node.js 22+ &amp; Express 4 (TypeScript), Zod request validation, Helmet CSP, Rate Limiting, scrypt + HttpOnly JWT, Google OAuth 2.0, and WebAuthn Passkeys.</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-[#34D399] font-mono text-[10px] uppercase">3. Persistence Layer (9 Tables · Migrations 001–009)</div>
                    <p className="mt-1">PostgreSQL 16 via Neon (cloud) or zero-install embedded PGlite (local offline fallback): <span className="font-mono">users, workspaces, workspace_members, devices, load_zones, telemetry_readings, alerts_events, device_commands, audit_logs</span>.</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                    <div className="text-[#34D399] font-mono text-[10px] uppercase">4. Installable Client PWA</div>
                    <p className="mt-1">React 19, Vite 6, Tailwind CSS v4, Natural Earth 48-island PH map, Solar House digital twin, and Service Worker app shell (<span className="font-mono">sw.js</span>).</p>
                  </div>
                </div>
              </>
            )}

            {section === 'hardware' && (
              <>
                <h3 className="text-sm font-medium text-white">ESP32 GPIO Pinout &amp; Prototype BOM</h3>
                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3 font-mono text-[11px] space-y-1.5">
                  <div className="flex justify-between gap-2"><span>2.4&quot; TFT SPI (ILI9341)</span><span className="text-[#34D399]">SCK 18 · MOSI 23 · MISO 19 · CS 5 · DC 16 · RST 17</span></div>
                  <div className="flex justify-between gap-2"><span>Relay 1 (Tier 2 Essential)</span><span className="text-[#34D399]">GPIO 26</span></div>
                  <div className="flex justify-between gap-2"><span>Relay 2 (Tier 3 Comfort)</span><span className="text-[#34D399]">GPIO 27</span></div>
                  <div className="flex justify-between gap-2"><span>Solar / Battery Voltage (ADC1)</span><span className="text-[#34D399]">GPIO 34 &amp; GPIO 35 (via 10kΩ dividers)</span></div>
                  <div className="flex justify-between gap-2"><span>LDR &amp; DHT11/22 Temp</span><span className="text-[#34D399]">GPIO 32 &amp; GPIO 33</span></div>
                  <div className="flex justify-between gap-2"><span>Buzzer &amp; Screen Button</span><span className="text-[#34D399]">GPIO 25 &amp; GPIO 14</span></div>
                </div>

                <div className="rounded-xl border border-red-500/25 bg-red-500/[0.06] p-3 text-[11px]">
                  <strong className="text-red-300">Electrical Safety Rules:</strong>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[#D8E2DD]">
                    <li>ESP32 ADC pins accept <strong>3.3V max</strong> — always use voltage dividers for PV/battery inputs.</li>
                    <li>Use <strong>ADC1</strong> pins (GPIO 32–39) only so Wi-Fi never conflicts with analog reads.</li>
                    <li>Classroom tabletop demos must drive safe <strong>5V–12V DC</strong> loads, not exposed 220V AC mains.</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                  <div className="text-white font-medium mb-1">Estimated Hardware Prototype BOM: ~₱1,280 – ₱1,910</div>
                  <p className="text-[11px] text-[#9AA8A2]">
                    ESP32 DevKit v1 (₱280–₱380), 2.4&quot; ILI9341 TFT (₱350–₱480), 2-Ch Relay (₱95–₱140), Mini 5V–6V PV + TP4056 + 18650 (₱300–₱450), DHT + LDR + Resistors + Buzzer/Button (₱255–₱460).
                  </p>
                </div>
              </>
            )}

            {section === 'security' && (
              <>
                <h3 className="text-sm font-medium text-white">Security Controls &amp; ISO/IEC 25010 Alignment</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    ['Authentication', 'Salted scrypt password hashing, HttpOnly SameSite=Lax JWT cookies, Google OAuth 2.0 CSRF state check, WebAuthn replay-protected passkeys.'],
                    ['RBAC & Isolation', '3-role backend enforcement (ADMIN, OPERATOR, VIEWER) + strict workspace ownership checks (403 on cross-project access).'],
                    ['IoT Device Keys', 'One-time sg_live_... device keys stored strictly as SHA-256 hashes with instant key rotation and audit logging.'],
                    ['Data & Injection', '100% parameterized SQL ($1, $2), Zod input validation, Helmet CSP, dual-layer Express rate limiting, RA 10173 data minimization.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                      <div className="text-[#34D399] font-medium mb-1">{title}</div>
                      <p className="text-[11px] text-[#9AA8A2]">{desc}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3">
                  <div className="text-white font-medium mb-1">Automated Proof (9/9 Passing Vitest + Supertest)</div>
                  <p className="text-[11px] text-[#9AA8A2]">
                    Verifies invalid device key rejection (401), 32% brownout shedding &amp; 45% hysteresis retention, LittleFS offline batch sync, Typhoon Weather Guard policy sync, RBAC (401/403), key rotation, SHA-256 ESG report signing, multi-workspace isolation, Google OAuth, and Passkeys.
                  </p>
                </div>
              </>
            )}

            {section === 'defense' && (
              <>
                <h3 className="text-sm font-medium text-white">Capstone Process Flow &amp; 5-Minute Live Demo</h3>
                <ol className="list-decimal pl-4 space-y-1.5 text-[11.5px]">
                  <li><strong>Title &amp; Proposal (Ch. 1–3):</strong> Print manuscript Ch. 1–3, present Architecture/ERD and hardware pinout.</li>
                  <li><strong>Testing &amp; Survey (Ch. 4):</strong> Run <span className="font-mono text-white">npm run verify</span> (9/9 passing) and gather ISO/IEC 25010 survey tallies using Form 1.</li>
                  <li><strong>Night Before Defense:</strong> Start <span className="font-mono text-white">npm run dev</span> (offline PGlite works even without Wi-Fi) and print 3–4 copies of the manuscript &amp; forms.</li>
                  <li><strong>5-Minute Demo Script:</strong> Install App / Login &rarr; Project Switcher &rarr; Live PH Map &amp; Solar House Room Click &rarr; Simulate Brownout 32% &rarr; Weather Guard Storm Reserve &rarr; Executive ESG PDF (SHA-256) &rarr; Viewer RBAC Proof (403).</li>
                  <li><strong>Post-Defense:</strong> Complete Panel Revision Sheet, update manuscript, bind hardbound, and sign Approval Sheet.</li>
                </ol>
              </>
            )}

            {section === 'setup' && (
              <>
                <h3 className="text-sm font-medium text-white">Quickstart Commands, Demo Accounts &amp; Print-Ready Papers</h3>
                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3 font-mono text-[11px] space-y-1">
                  <div className="flex items-center gap-1.5 text-[#34D399] mb-1">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>VS Code Setup Commands</span>
                  </div>
                  <div>Copy-Item .env.example .env</div>
                  <div>npm install</div>
                  <div>npm run verify   # typecheck + 9/9 tests + build</div>
                  <div>npm run dev      # Web :5174 + API :4001 (PGlite offline ready)</div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3 text-[11px]">
                  <div className="text-white font-medium mb-1">Sandbox Test Accounts</div>
                  <div className="font-mono space-y-0.5 text-[#9AA8A2]">
                    <div>Admin: <span className="text-white">admin@sinaggrid.ph</span> / <span className="text-white">Admin@2026!</span></div>
                    <div>Operator: <span className="text-white">operator@sinaggrid.ph</span> / <span className="text-white">Operator@2026!</span></div>
                    <div>Viewer: <span className="text-white">viewer@sinaggrid.ph</span> / <span className="text-white">Viewer@2026!</span></div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <a
                    href="/docs/CAPSTONE_MANUSCRIPT_PRINT.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#34D399] hover:bg-[#4ee8ab] px-4 py-2 text-xs font-semibold text-[#090C0B]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Open Printable Manuscript (PDF)</span>
                  </a>
                  <a
                    href="/docs/ISO_25010_EVALUATION_AND_FORMS.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/[0.14] bg-[#111514] hover:border-white/30 px-4 py-2 text-xs font-medium text-white"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#34D399]" />
                    <span>Open Defense Forms &amp; ISO Survey (PDF)</span>
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
