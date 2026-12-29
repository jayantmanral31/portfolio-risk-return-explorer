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
    document.getElementById("rangeLabel").textContent = `${result.rows} shared daily observations`;
    message.textContent = "Historical calculation complete.";
    if (scrollToResults) document.querySelector(".results").scrollIntoView({behavior:"smooth",block:"start"});
  } catch (error) { message.textContent = error.message; message.classList.add("error"); }
  finally { button.disabled = false; button.innerHTML = 'Calculate portfolio <span>→</span>'; }
}

buttons.forEach(button => button.addEventListener("click", () => showGroup(button.dataset.group)));
document.getElementById("calculateButton").addEventListener("click", calculate);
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









