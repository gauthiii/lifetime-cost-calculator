const form = document.getElementById("calculatorForm");
const resultDiv = document.getElementById("result");
const debugLog = document.getElementById("debugLog");
const debugDetails = document.getElementById("debugDetails");
const calculateButton = document.getElementById("calculateButton");
const buttonSpinner = document.getElementById("buttonSpinner");
const buttonLabel = document.getElementById("buttonLabel");
const formStatus = document.getElementById("formStatus");
const modeBadge = document.getElementById("modeBadge");

const formatMoney = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const localDebugEntries = [];
let remoteDebugEntries = [];

function debug(message, details = {}) {
  const entry = {
    at: new Date().toISOString(),
    message,
    details
  };

  localDebugEntries.push(entry);
  console.debug("[lifetime-calculator]", message, details);
  renderDebug(remoteDebugEntries.concat(localDebugEntries));
}

function renderDebug(entries) {
  const merged = Array.isArray(entries) && entries.length ? entries : localDebugEntries;

  debugLog.innerHTML = merged
    .slice()
    .reverse()
    .map((entry) => {
      const details = entry.details && Object.keys(entry.details).length
        ? `<pre class="mt-2 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-slate-100">${escapeHtml(JSON.stringify(entry.details, null, 2))}</pre>`
        : "";

      return `
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p class="font-bold text-slate-900">${escapeHtml(entry.message || "Debug event")}</p>
            <time class="text-xs font-semibold text-slate-500">${escapeHtml(new Date(entry.at).toLocaleTimeString())}</time>
          </div>
          ${details}
        </div>
      `;
    })
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function numberValue(id) {
  return Number(document.getElementById(id).value);
}

function stringValue(id) {
  return document.getElementById(id).value;
}

function getPayload() {
  return {
    currentAge: numberValue("currentAge"),
    retirementAge: numberValue("retirementAge"),
    lifeExpectancy: numberValue("lifeExpectancy"),
    maritalStatus: stringValue("maritalStatus"),
    children: numberValue("children"),
    lifestyle: stringValue("lifestyle"),
    homeType: stringValue("homeType"),
    vehicleType: stringValue("vehicleType"),
    travel: stringValue("travel"),
    parentsSupport: stringValue("parentsSupport")
  };
}

function validatePayload(payload) {
  const errors = [];

  if (payload.currentAge < 18 || payload.currentAge > 100) {
    errors.push("Current age must be between 18 and 100.");
  }
  if (payload.retirementAge <= payload.currentAge || payload.retirementAge > 85) {
    errors.push("Retirement age must be greater than current age and no more than 85.");
  }
  if (payload.lifeExpectancy <= payload.currentAge || payload.lifeExpectancy > 110) {
    errors.push("Life expectancy must be greater than current age and no more than 110.");
  }
  if (payload.retirementAge >= payload.lifeExpectancy) {
    errors.push("Retirement age must be less than life expectancy.");
  }
  if (payload.children < 0 || payload.children > 10) {
    errors.push("Children must be between 0 and 10.");
  }

  return errors;
}

function setLoading(isLoading) {
  calculateButton.disabled = isLoading;
  buttonSpinner.classList.toggle("hidden", !isLoading);
  buttonLabel.textContent = isLoading ? "Calculating..." : "Calculate lifetime cost";
  formStatus.textContent = isLoading ? "Running" : "Ready";
  formStatus.className = isLoading
    ? "rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700"
    : "rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700";
}

function renderEmptyState() {
  resultDiv.innerHTML = `
    <section class="dashboard-card rounded-2xl p-6">
      <div class="grid gap-5 lg:grid-cols-[1fr_240px] lg:items-center">
        <div>
          <p class="text-sm font-bold uppercase text-blue-700">Ready to estimate</p>
          <h2 class="mt-2 text-2xl font-black text-slate-950">Build a lifetime view from today's choices.</h2>
          <p class="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            Add your assumptions, run the calculator, and review scenarios, stage costs, income targets, and debug messages in one place.
          </p>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <p class="text-xs font-bold uppercase text-slate-500">Output shape</p>
          <div class="mt-4 grid gap-3 text-sm font-bold text-slate-700">
            <div class="flex items-center justify-between"><span>Scenarios</span><span>3</span></div>
            <div class="flex items-center justify-between"><span>Stages</span><span>5+</span></div>
            <div class="flex items-center justify-between"><span>Debug logs</span><span>On</span></div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderLoadingState() {
  resultDiv.innerHTML = `
    <section class="grid gap-4 md:grid-cols-3">
      ${[1, 2, 3].map(() => `
        <div class="dashboard-card rounded-2xl p-5">
          <div class="skeleton h-4 w-28 rounded"></div>
          <div class="skeleton mt-5 h-9 w-40 rounded"></div>
          <div class="skeleton mt-4 h-3 w-full rounded"></div>
          <div class="skeleton mt-2 h-3 w-2/3 rounded"></div>
        </div>
      `).join("")}
    </section>
    <section class="dashboard-card rounded-2xl p-6">
      <div class="flex items-center gap-3">
        <div class="h-6 w-6 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700"></div>
        <p class="font-bold text-slate-800">Calculating lifetime costs and validating the response...</p>
      </div>
      <div class="mt-6 grid gap-3">
        <div class="skeleton h-16 rounded-xl"></div>
        <div class="skeleton h-16 rounded-xl"></div>
        <div class="skeleton h-16 rounded-xl"></div>
      </div>
    </section>
  `;
}

function renderError(title, errors = [], serverDebug = []) {
  if (serverDebug.length) {
    remoteDebugEntries = serverDebug;
    renderDebug(remoteDebugEntries.concat(localDebugEntries));
  }

  resultDiv.innerHTML = `
    <section class="dashboard-card rounded-2xl border-red-200 bg-red-50 p-6">
      <p class="text-sm font-black uppercase text-red-700">Calculation stopped</p>
      <h2 class="mt-2 text-2xl font-black text-red-950">${escapeHtml(title)}</h2>
      <ul class="mt-4 grid gap-2 text-sm font-semibold text-red-800">
        ${(errors.length ? errors : ["Please adjust your inputs and try again."])
          .map((error) => `<li>${escapeHtml(error)}</li>`)
          .join("")}
      </ul>
    </section>
  `;
}

async function calculate(event) {
  event.preventDefault();

  const payload = getPayload();
  const validationErrors = validatePayload(payload);
  localDebugEntries.length = 0;
  remoteDebugEntries = [];
  debug("Client payload collected", payload);

  if (validationErrors.length) {
    debug("Client validation failed", { errors: validationErrors });
    renderError("Some inputs need attention.", validationErrors);
    return;
  }

  setLoading(true);
  renderLoadingState();
  debugDetails.open = true;
  debug("Sending calculation request");

  try {
    const response = await fetch("/calculate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    debug("Server response received", {
      ok: response.ok,
      status: response.status,
      source: data?.summary?.source,
      stages: Array.isArray(data?.stages) ? data.stages.length : 0
    });

    if (!response.ok) {
      renderError(data.error || "The server rejected this calculation.", data.details || [], data.debug || []);
      return;
    }

    renderResults(data);
  } catch (error) {
    debug("Network or rendering error", { reason: error.message });
    renderError("Unable to reach the calculator service.", [error.message]);
  } finally {
    setLoading(false);
  }
}

function renderResults(data) {
  if (!data || !Array.isArray(data.scenarios) || !Array.isArray(data.stages)) {
    debug("Render rejected malformed data", data || {});
    renderError("The calculator returned an unexpected response.", ["Missing scenarios or stages."]);
    return;
  }

  const summary = data.summary || {};
  const source = summary.source === "ai" ? "AI" : "Fallback";
  modeBadge.textContent = source;
  remoteDebugEntries = data.debug || [];
  renderDebug(remoteDebugEntries.concat(localDebugEntries));
  debug("Rendering dashboard results", {
    source,
    scenarioCount: data.scenarios.length,
    stageCount: data.stages.length
  });

  resultDiv.innerHTML = `
    <section class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      ${metricCard("Lifetime total", summary.lifetimeTotal, "Projected full-life cost")}
      ${metricCard("Monthly target", summary.monthlyIncomeTarget, "Income planning baseline")}
      ${metricCard("Retirement corpus", summary.retirementCorpusTarget, "Long-term safety target")}
      ${metricCard("Emergency fund", summary.emergencyFundTarget, "Liquidity target")}
    </section>

    <section class="grid gap-4 md:grid-cols-3">
      ${data.scenarios.map(scenarioCard).join("")}
    </section>

    <section class="dashboard-card rounded-2xl p-5 sm:p-6">
      <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-sm font-bold uppercase text-blue-700">Stage breakdown</p>
          <h2 class="mt-1 text-2xl font-black text-slate-950">Costs by life stage</h2>
        </div>
        <p class="text-sm font-bold text-slate-500">${escapeHtml(summary.city || "Chennai")} · ${escapeHtml(summary.currency || "INR")} · ${source}</p>
      </div>
      <div class="mt-6 grid gap-4">
        ${data.stages.map(stageCard).join("")}
      </div>
    </section>

    <section class="dashboard-card rounded-2xl p-5 sm:p-6">
      <p class="text-sm font-bold uppercase text-blue-700">Assumptions</p>
      <div class="mt-4 grid gap-3 md:grid-cols-2">
        ${(summary.assumptions || []).map((assumption) => `
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold leading-6 text-slate-700">
            ${escapeHtml(assumption)}
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function metricCard(label, value, helper) {
  return `
    <article class="dashboard-card rounded-2xl p-5">
      <p class="text-xs font-black uppercase text-slate-500">${escapeHtml(label)}</p>
      <p class="mt-3 text-2xl font-black text-slate-950">${formatAmount(value)}</p>
      <p class="mt-2 text-sm font-semibold text-slate-500">${escapeHtml(helper)}</p>
    </article>
  `;
}

function scenarioCard(scenario) {
  return `
    <article class="dashboard-card rounded-2xl p-5">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-black text-slate-950">${escapeHtml(scenario.name)}</p>
          <p class="mt-2 text-2xl font-black text-blue-700">${formatAmount(scenario.totalLifetimeCost)}</p>
        </div>
        <span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700">Scenario</span>
      </div>
      <div class="mt-4 grid gap-2 text-sm font-semibold text-slate-600">
        <div class="flex justify-between gap-4"><span>Monthly income</span><span>${formatAmount(scenario.monthlyIncomeTarget)}</span></div>
        <div class="flex justify-between gap-4"><span>Net worth</span><span>${formatAmount(scenario.netWorthTarget)}</span></div>
      </div>
      <p class="mt-4 text-sm leading-6 text-slate-600">${escapeHtml(scenario.description || "Planning scenario")}</p>
    </article>
  `;
}

function stageCard(stage) {
  const categories = Array.isArray(stage.categories) ? stage.categories : [];
  const topCategories = categories
    .slice()
    .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))
    .slice(0, 8);

  return `
    <article class="rounded-2xl border border-slate-200 bg-white p-4">
      <div class="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <div class="rounded-xl bg-slate-50 p-4">
          <p class="text-xs font-black uppercase text-slate-500">${escapeHtml(stage.ageRange || stage.name)}</p>
          <h3 class="mt-2 text-xl font-black text-slate-950">${escapeHtml(stage.name)}</h3>
          <p class="mt-3 text-2xl font-black text-slate-950">${formatAmount(stage.stageTotal)}</p>
          <div class="mt-3 grid gap-1 text-sm font-semibold text-slate-600">
            <span>Monthly: ${formatAmount(stage.monthlyExpenses)}</span>
            <span>One-time: ${formatAmount(stage.oneTimeExpenses)}</span>
          </div>
        </div>
        <div class="overflow-hidden rounded-xl border border-slate-200">
          <div class="grid grid-cols-[minmax(0,1fr)_120px] bg-slate-100 px-4 py-3 text-xs font-black uppercase text-slate-600 sm:grid-cols-[minmax(0,1fr)_150px_150px]">
            <span>Category</span>
            <span class="text-right">Total</span>
            <span class="hidden text-right sm:block">Monthly</span>
          </div>
          ${topCategories.map((category) => `
            <div class="grid grid-cols-[minmax(0,1fr)_120px] border-t border-slate-200 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_150px_150px]">
              <span class="font-bold text-slate-800">${escapeHtml(category.name)}</span>
              <span class="text-right font-bold text-slate-950">${formatAmount(category.amount)}</span>
              <span class="hidden text-right font-semibold text-slate-600 sm:block">${formatAmount(category.monthly)}</span>
            </div>
          `).join("")}
        </div>
      </div>
      ${stage.notes ? `<p class="mt-3 text-sm font-semibold leading-6 text-slate-500">${escapeHtml(stage.notes)}</p>` : ""}
    </article>
  `;
}

function formatAmount(value) {
  const number = Number(value);
  return formatMoney.format(Number.isFinite(number) ? number : 0);
}

form.addEventListener("submit", calculate);
renderEmptyState();
