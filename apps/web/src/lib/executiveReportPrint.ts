import type { ExecutiveReport } from './api';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableExecutivePdf(report: ExecutiveReport): void {
  const win = window.open('', '_blank', 'width=960,height=1050');
  if (!win) {
    window.alert('Please allow pop-ups for this site to print or save the Executive PDF Report.');
    return;
  }

  const generatedFormatted = new Date(report.generatedAt).toLocaleString('en-PH', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const zoneRows = report.zones
    .map(
      (z) => `
      <tr>
        <td class="mono bold">Tier ${z.priorityTier}</td>
        <td><strong>${escapeHtml(z.zoneName)}</strong><br/><span class="muted">${escapeHtml(z.applianceHint)}</span></td>
        <td class="mono">${z.relayGpio ? `GPIO ${z.relayGpio}` : 'Protected Bus'}</td>
        <td class="mono">${z.currentState ? '<span class="pill ok">ON</span>' : '<span class="pill warn">OFF</span>'}</td>
        <td class="mono">&lt;${z.shedBelowSocPct}% / ≥${z.restoreAboveSocPct}%</td>
        <td class="mono right">${z.estimatedWatts.toFixed(1)} W</td>
      </tr>`
    )
    .join('');

  const alertRows =
    report.recentAlerts.length === 0
      ? `<tr><td colspan="4" class="muted">No recorded system alerts for this site.</td></tr>`
      : report.recentAlerts
          .map(
            (a) => `
        <tr>
          <td class="mono">${escapeHtml(a.severity)}</td>
          <td class="mono">${escapeHtml(a.alert_type)}</td>
          <td>${escapeHtml(a.message)}</td>
          <td class="mono">${a.resolved ? 'Resolved' : 'Open'}</td>
        </tr>`
          )
          .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(report.reportId)} — SinagGrid PH Executive Report</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #051F20;
      background: #fff;
      margin: 0;
      padding: 24px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mono { font-family: 'Consolas', 'Courier New', monospace; font-size: 11px; }
    .bold { font-weight: 700; }
    .muted { color: #235347; font-size: 11px; }
    .right { text-align: right; }
    .header {
      background: #0B2B26;
      color: #DAF1DE;
      padding: 20px 24px;
      border-radius: 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: space-between;
      align-items: flex-start;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .tag { display: inline-block; background: #235347; color: #DAF1DE; padding: 2px 7px; border-radius: 5px; font-size: 10px; margin-left: 6px; }
    .meta { text-align: right; font-size: 11px; color: #8EB69B; }
    .meta strong { color: #DAF1DE; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 18px 0; }
    @media (max-width: 720px) {
      .grid { grid-template-columns: repeat(2, 1fr); }
      .meta { text-align: left; }
    }
    .kpi { border: 1px solid #8EB69B; border-radius: 10px; padding: 12px; background: #F6FAF7; break-inside: avoid; page-break-inside: avoid; }
    .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #235347; font-weight: 700; }
    .kpi-val { font-size: 20px; font-weight: 800; margin-top: 4px; color: #051F20; }
    .kpi-sub { font-size: 10.5px; color: #235347; margin-top: 2px; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #0B2B26; border-bottom: 1.5px solid #8EB69B; padding-bottom: 5px; margin: 20px 0 10px; break-after: avoid; page-break-after: avoid; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th { text-align: left; background: #EDF5EF; color: #051F20; padding: 7px 8px; border-bottom: 1px solid #8EB69B; font-size: 10px; text-transform: uppercase; }
    td { padding: 7px 8px; border-bottom: 1px solid #DCE8E0; vertical-align: top; }
    .pill { display: inline-block; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 10px; }
    .pill.ok { background: #DAF1DE; color: #051F20; }
    .pill.warn { background: #FEF2F2; color: #B91C1C; }
    .box { border: 1px solid #8EB69B; border-radius: 10px; padding: 12px 14px; background: #F6FAF7; font-size: 12px; break-inside: avoid; page-break-inside: avoid; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #8EB69B; font-size: 10.5px; color: #235347; display: flex; justify-content: space-between; gap: 12px; break-inside: avoid; page-break-inside: avoid; }
    .print-bar { margin-bottom: 16px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { background: #0B2B26; color: #DAF1DE; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    @media print { .print-bar { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="header">
    <div>
      <div class="brand">SinagGrid <span class="tag">PH ENTERPRISE</span></div>
      <div style="font-size:13px; margin-top:4px; color:#DAF1DE;">Executive Energy Resilience &amp; ESG Audit Dossier</div>
      <div class="mono" style="color:#8EB69B; margin-top:4px;">Site: ${escapeHtml(report.site.houseName)} (${escapeHtml(report.site.deviceCode)}) · ${escapeHtml(report.site.siteTier)}</div>
    </div>
    <div class="meta">
      <div>Report ID: <strong class="mono">${escapeHtml(report.reportId)}</strong></div>
      <div>Generated: <strong>${escapeHtml(generatedFormatted)}</strong></div>
      <div>Prepared By: <strong>${escapeHtml(report.generatedBy.fullName)} (${escapeHtml(report.generatedBy.role)})</strong></div>
      <div>Org: ${escapeHtml(report.generatedBy.organization)}</div>
    </div>
  </div>

  <div class="grid">
    <div class="kpi">
      <div class="kpi-label">Solar Energy Harvested</div>
      <div class="kpi-val mono">${report.esgAndFinancial.totalSolarKwh.toFixed(3)} kWh</div>
      <div class="kpi-sub">Battery Bank: ${report.site.batteryCapacityWh} Wh</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Est. Utility Bill Saved</div>
      <div class="kpi-val mono">₱${report.esgAndFinancial.estimatedSavingsPhp.toFixed(2)}</div>
      <div class="kpi-sub">Tariff: ₱${report.esgAndFinancial.utilityRatePhp}/kWh</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">CO₂ Emissions Avoided</div>
      <div class="kpi-val mono">${report.esgAndFinancial.co2AvoidedKg.toFixed(3)} kg</div>
      <div class="kpi-sub">PH DOE Factor: 0.7122 kg/kWh</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Brownout Runtime Gain</div>
      <div class="kpi-val mono">+${report.esgAndFinancial.runtimeBonusPct}%</div>
      <div class="kpi-sub">${report.esgAndFinancial.unoptimizedRuntimeHrs}h → ${report.esgAndFinancial.protectedRuntimeHrs}h protected</div>
    </div>
  </div>

  <h2>1. Live Microgrid Telemetry &amp; Weather Guard Risk Assessment</h2>
  <div class="box">
    <strong>Current Telemetry:</strong>
    Solar Input <span class="mono">${report.latestTelemetry.solarPowerW.toFixed(2)} W</span> ·
    House Load <span class="mono">${report.latestTelemetry.loadPowerW.toFixed(2)} W</span> ·
    Battery SoC <span class="mono">${Math.round(report.latestTelemetry.batterySocPct)}%</span> (${report.latestTelemetry.batteryVoltageV.toFixed(2)}V) ·
    Temp <span class="mono">${report.latestTelemetry.tempCelsius.toFixed(1)}°C</span> ·
    Mode <span class="mono">${escapeHtml(report.latestTelemetry.operatingMode)}</span>
    <br/><br/>
    <strong>Weather Guard (${escapeHtml(report.weatherOutlook.city)} · ${escapeHtml(report.weatherOutlook.source)}):</strong>
    Risk Level <span class="mono bold">${escapeHtml(report.weatherOutlook.riskLevel)}</span> ·
    Temp <span class="mono">${report.weatherOutlook.tempC.toFixed(1)}°C</span> ·
    12h Peak Rain <span class="mono">${report.weatherOutlook.peakRainProbPct}%</span> ·
    Peak Solar <span class="mono">${report.weatherOutlook.peakSolarWm2} W/m²</span>.
    ${escapeHtml(report.weatherOutlook.adviceEn)}
  </div>

  <h2>2. 3-Tier Autonomous Priority Load-Shedding Policy</h2>
  <table>
    <thead>
      <tr>
        <th>Priority</th>
        <th>Zone / Appliance Bus</th>
        <th>Hardware Pin</th>
        <th>State</th>
        <th>Auto-OFF / Auto-ON</th>
        <th class="right">Est. Load</th>
      </tr>
    </thead>
    <tbody>${zoneRows}</tbody>
  </table>

  <h2>3. Security &amp; Operational Alerts Summary</h2>
  <table>
    <thead>
      <tr>
        <th>Severity</th>
        <th>Event Type</th>
        <th>Description</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>${alertRows}</tbody>
  </table>

  <div class="footer">
    <div>
      <strong>Tamper-Evident Audit Fingerprint (SHA-256):</strong><br/>
      <span class="mono">${escapeHtml(report.integritySha256)}</span>
    </div>
    <div class="right">
      SinagGrid PH · Autonomous Smart Solar Microgrid<br/>
      Verified PostgreSQL 16 Snapshot · ${escapeHtml(report.site.firmwareVersion)}
    </div>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function downloadExecutiveJson(report: ExecutiveReport): void {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.reportId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
