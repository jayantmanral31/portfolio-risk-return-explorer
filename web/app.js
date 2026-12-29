const API_BASE = window.PORTFOLIO_API_BASE || "https://portfolio-risk-return-explorer.onrender.com";
const examples = {
  // Historical grid-search examples: highest CAGR within each drawdown band.
  beginner: {Nifty_50:30, Bank_Nifty:10, Gold:55, Ethereum:5},
  intermediate: {Bank_Nifty:5, Gold:65, Bitcoin:20, Ethereum:10},
  advanced: {Gold:55, Bitcoin:30, Ethereum:15}
};
let config;
let weights = {...examples.intermediate};
let lastChart = [];
let lastReport = null;
const popover = document.getElementById("assetPopover");
const buttons = [...document.querySelectorAll(".group-button")];
const message = document.getElementById("formMessage");

function setupHelpTips(root) {
  root.querySelectorAll(".help-wrap").forEach(wrap => {
    const button = wrap.querySelector(".help-button");
    const popup = wrap.querySelector(".help-popup");
    if (!button || !popup || button.dataset.helpReady) return;
    button.dataset.helpReady = "true";
    button.addEventListener("mouseenter", () => { popup.hidden = false; });
    button.addEventListener("mouseleave", () => { if (document.activeElement !== button) popup.hidden = true; });
    button.addEventListener("focus", () => { popup.hidden = false; });
    button.addEventListener("blur", () => { popup.hidden = true; });
  });
}
setupHelpTips(document);

async function loadConfig() {
  const response = await fetch(`${API_BASE}/api/config`);
  config = await response.json();
  ["startDate", "endDate"].forEach(id => {
    const input = document.getElementById(id);
    input.min = config.firstDate;
    input.max = config.lastDate;
  });
  document.getElementById("startDate").value = config.firstDate;
  document.getElementById("endDate").value = config.lastDate;
  updateTotal();
  calculate(false);
}

function updateTotal() {
  const total = Object.values(weights).reduce((sum, value) => sum + Number(value), 0);
  document.getElementById("weightTotal").textContent = `${total}%`;
  const summary = Object.entries(weights).map(([key, value]) => `${config.assets[key].label} ${value}%`).join(" · ");
  document.getElementById("selectedSummary").textContent = summary || "No assets selected yet.";
  lastReport = null;
  document.getElementById("downloadReportButton").disabled = true;
}

function closeAssetPopover() {
  popover.hidden = true;
  buttons.forEach(button => button.setAttribute("aria-expanded", "false"));
}

function showGroup(group) {
  const open = popover.dataset.group === group && !popover.hidden;
  buttons.forEach(button => button.setAttribute("aria-expanded", "false"));
  if (open) { popover.hidden = true; return; }
  const button = buttons.find(item => item.dataset.group === group);
  button.setAttribute("aria-expanded", "true");
  popover.dataset.group = group;
  popover.innerHTML = Object.entries(config.assets)
    .filter(([, asset]) => asset.group === group)
    .map(([key, asset]) => `<label class="asset-row">
      <input type="checkbox" data-check="${key}" ${weights[key] ? "checked" : ""}>
      <span>${asset.label}</span>
      <input type="number" min="0" max="100" step="1" value="${weights[key] || 0}" data-weight="${key}" aria-label="${asset.label} weight percent">
      <span class="asset-unit">%</span>
    </label>`).join("");
  popover.hidden = false;
  popover.querySelectorAll("[data-check]").forEach(check => check.addEventListener("change", () => {
    const key = check.dataset.check;
    const input = popover.querySelector(`[data-weight="${key}"]`);
    if (check.checked) { input.value = input.value || 1; weights[key] = Number(input.value); }
    else { delete weights[key]; input.value = 0; }
    updateTotal();
  }));
  popover.querySelectorAll("[data-weight]").forEach(input => input.addEventListener("input", () => {
    const key = input.dataset.weight;
    const value = Math.max(0, Math.min(100, Number(input.value || 0)));
    input.value = value;
    const check = popover.querySelector(`[data-check="${key}"]`);
    if (value) { weights[key] = value; check.checked = true; }
    else { delete weights[key]; check.checked = false; }
    updateTotal();
  }));
}

function money(value, compact = false) {
  return new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", maximumFractionDigits:compact ? 0 : 2, notation:compact ? "compact" : "standard"}).format(value);
}

function chart(points) {
  lastChart = points;
  const box = document.getElementById("chartWrap");
  if (!points.length) { box.innerHTML = '<div class="empty-chart">No data for these dates.</div>'; return; }
  const width = Math.max(box.clientWidth, 500), height = box.clientHeight || 250;
  const pad = {left:66, right:18, top:18, bottom:28};
  const vals = points.map(point => point.value), low = Math.min(...vals), high = Math.max(...vals);
  const spread = high - low || Math.max(1, high * .05), min = low - spread * .08, max = high + spread * .08;
  const x = i => pad.left + i / Math.max(points.length - 1, 1) * (width - pad.left - pad.right);
  const y = value => pad.top + (max - value) / (max - min) * (height - pad.top - pad.bottom);
  const line = points.map((point, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1)},${height - pad.bottom} L${x(0)},${height - pad.bottom} Z`;
  const grid = [0,1,2,3].map(i => {
    const value = max - (max - min) * i / 3, yy = y(value);
    return `<line class="chart-grid" x1="${pad.left}" y1="${yy}" x2="${width-pad.right}" y2="${yy}"/><text class="chart-label" x="8" y="${yy+4}">${money(value,true)}</text>`;
  }).join("");
  box.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Historical portfolio value chart">${grid}<path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/><text class="chart-label" x="${pad.left}" y="${height-7}">${points[0].date.slice(0,4)}</text><text class="chart-label" text-anchor="end" x="${width-pad.right}" y="${height-7}">${points.at(-1).date.slice(0,4)}</text></svg>`;
}

function showMetrics(m) {
  const items = [
    ["Ending value", money(m.endingValue), "The modeled value on the final date. Example: ₹1,00,000 grows to ₹1,20,000."],
    ["Total return", `${(m.totalReturn * 100).toFixed(2)}%`, "The full-period change. Example: +20% means ₹1,00,000 became ₹1,20,000."],
    ["CAGR", `${(m.cagr * 100).toFixed(2)}%`, "The smoothed average yearly growth for this past period. Example: 10% CAGR means growth averaged about 10% a year."],
    ["Volatility", `${(m.volatility * 100).toFixed(2)}%`, "How much returns moved up and down, scaled to a year. Example: 20% means annualized variation was about 20%; it does not show direction."],
    ["Sharpe ratio", m.sharpe.toFixed(2), "Return compared with volatility, using the page's 0% risk-free assumption. Example: 1.0 means annualized return was about the same size as annualized volatility."],
    ["Maximum drawdown", `${(m.maxDrawdown * 100).toFixed(2)}%`, "The largest fall from a previous peak. Example: a drop from ₹1,00,000 to ₹70,000 is a 30% drawdown."]
  ];
  document.getElementById("metricsGrid").innerHTML = items.map(([label, value, help]) =>
    `<article class="metric"><div class="metric-heading"><span>${label}</span><span class="help-wrap"><button class="help-button" type="button" aria-label="Help: ${label}">?</button><span class="help-popup" role="tooltip" hidden>${help}</span></span></div><strong>${value}</strong></article>`
  ).join("");
  setupHelpTips(document.getElementById("metricsGrid"));
}
async function calculate(scrollToResults = true) {
  const total = Object.values(weights).reduce((sum, value) => sum + Number(value), 0);
  if (Math.abs(total - 100) > .01) { message.textContent = "Weights must add up to 100%."; message.classList.add("error"); return; }
  const button = document.getElementById("calculateButton");
  button.disabled = true; button.textContent = "Calculating…"; message.classList.remove("error");
  try {
    const response = await fetch(`${API_BASE}/api/portfolio`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({weights,startDate:document.getElementById("startDate").value,endDate:document.getElementById("endDate").value,startingValue:Number(document.getElementById("startingValue").value)})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Calculation failed.");
    showMetrics(result.metrics); chart(result.chart);
    lastReport = {
      result,
      weights: {...weights},
      startDate: document.getElementById("startDate").value,
      endDate: document.getElementById("endDate").value,
      startingValue: Number(document.getElementById("startingValue").value)
    };
    document.getElementById("downloadReportButton").disabled = false;
    document.getElementById("rangeLabel").textContent = `${result.rows} shared daily observations`;
    message.textContent = "Historical calculation complete.";
    if (scrollToResults) document.querySelector(".results").scrollIntoView({behavior:"smooth",block:"start"});
  } catch (error) { message.textContent = error.message; message.classList.add("error"); }
  finally { button.disabled = false; button.innerHTML = 'Calculate portfolio <span>→</span>'; }
}


function reportNumber(value, digits = 2) {
  return Number(value).toLocaleString("en-IN", {minimumFractionDigits: digits, maximumFractionDigits: digits});
}

function reportDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {day:"2-digit", month:"short", year:"numeric"});
}

function makeReportChart(points) {
  const width = 1100, height = 360, pad = {left:80, right:25, top:20, bottom:42};
  const values = points.map(point => point.value);
  const low = Math.min(...values), high = Math.max(...values);
  const span = high - low || 1, min = low - span * .08, max = high + span * .08;
  const x = i => pad.left + i / Math.max(points.length - 1, 1) * (width - pad.left - pad.right);
  const y = value => pad.top + (max - value) / (max - min) * (height - pad.top - pad.bottom);
  const path = points.map((point, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join(" ");
  const grid = [0, 1, 2, 3].map(i => {
    const value = max - (max - min) * i / 3, yy = y(value);
    return `<line x1="${pad.left}" y1="${yy}" x2="${width-pad.right}" y2="${yy}" stroke="#dfe3e7"/><text x="8" y="${yy+5}" font-size="15" fill="#60656b">₹${(value/100000).toFixed(1)}L</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Historical portfolio value chart">${grid}<path d="${path}" fill="none" stroke="#202327" stroke-width="3"/><text x="${pad.left}" y="${height-10}" font-size="15" fill="#60656b">${points[0].date.slice(0,4)}</text><text x="${width-pad.right}" y="${height-10}" text-anchor="end" font-size="15" fill="#60656b">${points.at(-1).date.slice(0,4)}</text></svg>`;
}

function downloadReport() {
  if (!lastReport) return;
  const reportWindow = window.open("", "_blank");
  if (!reportWindow) {
    message.textContent = "Your browser blocked the report window. Allow pop-ups for this site, then try again.";
    message.classList.add("error");
    return;
  }
  const {result, weights: reportWeights, startDate, endDate, startingValue} = lastReport;
  const metrics = result.metrics;
  const selected = Object.keys(reportWeights);
  const allocationRows = selected.map(key => `<tr><td>${config.assets[key].label}</td><td>${config.assets[key].group}</td><td>${reportWeights[key]}%</td><td>${config.assets[key].unit}</td></tr>`).join("");
  const priceHead = `<tr><th>Date</th>${selected.map(key => `<th>${config.assets[key].label}<br><small>${config.assets[key].unit}</small></th>`).join("")}</tr>`;
  const priceRows = result.history.map(row => `<tr><td>${reportDate(row.date)}</td>${selected.map(key => `<td>${row.assetPrices[key] == null ? "—" : reportNumber(row.assetPrices[key])}</td>`).join("")}</tr>`).join("");
  const returnHead = `<tr><th>Date</th><th>Portfolio daily return</th><th>Portfolio value (INR)</th>${selected.map(key => `<th>${config.assets[key].label}<br>daily return</th>`).join("")}</tr>`;
  const returnRows = result.history.map(row => `<tr><td>${reportDate(row.date)}</td><td>${(row.portfolioReturn * 100).toFixed(4)}%</td><td>${reportNumber(row.portfolioValue)}</td>${selected.map(key => `<td>${(row.assetReturns[key] * 100).toFixed(4)}%</td>`).join("")}</tr>`).join("");
  const chartSvg = makeReportChart(result.chart);
  const safeTitle = "Portfolio Risk and Return Report";
  const reportHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title><style>
    @page { size: A4 landscape; margin: 14mm; }
    * { box-sizing:border-box; } body { margin:0; color:#202327; font:11pt Arial,sans-serif; }
    h1 { margin:0 0 5px; font-size:25pt; letter-spacing:-.5px; } h2 { margin:22px 0 9px; font-size:15pt; }
    p { margin:5px 0; color:#50565c; } .eyebrow { color:#69727b; font-size:9pt; font-weight:bold; letter-spacing:1.5px; }
    .notice { margin:14px 0; padding:9px 12px; border-left:3px solid #25292d; background:#f2f4f6; }
    .summary { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:12px; }
    .stat { border:1px solid #dfe3e7; border-radius:7px; padding:10px; } .stat span { display:block; color:#69727b; font-size:9pt; margin-bottom:5px; } .stat strong { font-size:13pt; }
    .chart { margin-top:10px; border:1px solid #e4e7ea; border-radius:7px; padding:10px; } .chart svg { width:100%; height:250px; }
    table { width:100%; border-collapse:collapse; font-size:8pt; } th,td { border-bottom:1px solid #dfe3e7; padding:5px 6px; text-align:right; vertical-align:top; }
    th { background:#f1f3f5; color:#30363b; font-size:7.5pt; text-align:right; } th:first-child, td:first-child { text-align:left; }
    small { color:#69727b; font-weight:normal; } .page-break { break-before:page; } .foot { margin-top:12px; font-size:8.5pt; }
    tr { break-inside:avoid; } thead { display:table-header-group; }
    .section-note { margin-bottom:8px; font-size:9pt; }
    </style></head><body>
    <p class="eyebrow">HISTORICAL PORTFOLIO ANALYSIS</p><h1>${safeTitle}</h1>
    <p>${reportDate(startDate)} – ${reportDate(endDate)} · ${result.rows.toLocaleString("en-IN")} shared daily observations</p>
    <p class="notice"><strong>Historical analysis only.</strong> This report describes past data and is not investment advice or a prediction of future returns.</p>
    <h2>Portfolio results</h2><div class="summary">
      <div class="stat"><span>Starting value</span><strong>${money(startingValue)}</strong></div><div class="stat"><span>Ending value</span><strong>${money(metrics.endingValue)}</strong></div><div class="stat"><span>Total return</span><strong>${(metrics.totalReturn*100).toFixed(2)}%</strong></div>
      <div class="stat"><span>CAGR</span><strong>${(metrics.cagr*100).toFixed(2)}%</strong></div><div class="stat"><span>Annualized volatility</span><strong>${(metrics.volatility*100).toFixed(2)}%</strong></div><div class="stat"><span>Maximum drawdown</span><strong>${(metrics.maxDrawdown*100).toFixed(2)}%</strong></div>
      <div class="stat"><span>Sharpe ratio</span><strong>${metrics.sharpe.toFixed(2)}</strong></div><div class="stat"><span>Calculation basis</span><strong>Daily close returns</strong></div><div class="stat"><span>Risk-free assumption</span><strong>0%</strong></div>
    </div>
    <h2>Portfolio growth</h2><div class="chart">${chartSvg}</div>
    <h2>Selected assets and weights</h2><table><thead><tr><th>Asset</th><th>Asset class</th><th>Portfolio weight</th><th>Price unit</th></tr></thead><tbody>${allocationRows}</tbody></table>
    <p class="foot">Source: Yahoo Finance data downloaded using yfinance. Prices use daily Close without adjustment. Index returns are historical proxies; dividends, fees, taxes and slippage are not included. Crypto weekend returns are excluded because only shared dates are used.</p>
    <section class="page-break"><p class="eyebrow">FULL HISTORICAL DATA</p><h1>Daily asset closing prices</h1><p class="section-note">Daily closing prices for the selected assets. Values use each asset’s unit shown in the column heading.</p><table><thead>${priceHead}</thead><tbody>${priceRows}</tbody></table></section>
    <section class="page-break"><p class="eyebrow">FULL HISTORICAL DATA</p><h1>Daily returns and portfolio value</h1><p class="section-note">Returns are shown as percentages. Portfolio value starts at ${money(startingValue)} and compounds using the selected weights.</p><table><thead>${returnHead}</thead><tbody>${returnRows}</tbody></table></section>
    <script>window.addEventListener("load",()=>setTimeout(()=>window.print(),350));<\/script></body></html>`;
  reportWindow.document.open();
  reportWindow.document.write(reportHtml);
  reportWindow.document.close();
}

buttons.forEach(button => button.addEventListener("click", () => showGroup(button.dataset.group)));
document.getElementById("calculateButton").addEventListener("click", calculate);
document.getElementById("downloadReportButton").addEventListener("click", downloadReport);
["startDate", "endDate", "startingValue"].forEach(id => document.getElementById(id).addEventListener("input", () => { lastReport = null; document.getElementById("downloadReportButton").disabled = true; }));
document.querySelectorAll(".example-button").forEach(button => button.addEventListener("click", () => {
  weights = {...examples[button.dataset.example]}; updateTotal(); closeAssetPopover(); calculate();
}));
document.addEventListener("click", event => {
  if (!event.target.closest(".asset-control")) closeAssetPopover();
});
document.querySelector(".asset-control").addEventListener("pointerleave", event => {
  if (event.pointerType === "mouse" || event.pointerType === "pen") closeAssetPopover();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAssetPopover();
});
window.addEventListener("resize", () => { if (lastChart.length) chart(lastChart); });
loadConfig().catch(error => { message.textContent = `Could not load data: ${error.message}`; message.classList.add("error"); });









