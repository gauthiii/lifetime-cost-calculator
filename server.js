import crypto from "crypto";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import { buildPrompt } from "./prompts/lifetimePrompt.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest";

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Serve static files. In production we serve Vite's build output (`dist`).
const staticDir = process.env.NODE_ENV === "production" ? "dist" : "public";
app.use(express.static(staticDir));

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const LIFESTYLES = ["Conservative", "Comfortable", "Premium"];
const MARITAL_STATUSES = ["Single", "Married"];
const HOME_TYPES = ["Rent", "Own Home"];
const VEHICLE_TYPES = ["None", "Bike", "Car", "Multiple Cars"];
const TRAVEL_LEVELS = ["Low", "Medium", "High"];

function createDebugger(requestId) {
  const entries = [];

  return {
    entries,
    add(message, details = {}) {
      const entry = {
        at: new Date().toISOString(),
        requestId,
        message,
        details
      };
      entries.push(entry);
      console.log(`[${requestId}] ${message}`, details);
    }
  };
}

function sanitizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function validatePayload(body) {
  const input = {
    currentAge: sanitizeNumber(body.currentAge),
    retirementAge: sanitizeNumber(body.retirementAge),
    lifeExpectancy: sanitizeNumber(body.lifeExpectancy),
    maritalStatus: pick(body.maritalStatus, MARITAL_STATUSES, "Single"),
    children: Math.max(0, Math.round(sanitizeNumber(body.children))),
    lifestyle: pick(body.lifestyle, LIFESTYLES, "Comfortable"),
    homeType: pick(body.homeType, HOME_TYPES, "Rent"),
    vehicleType: pick(body.vehicleType, VEHICLE_TYPES, "Car"),
    travel: pick(body.travel, TRAVEL_LEVELS, "Medium"),
    parentsSupport: body.parentsSupport === "No" ? "No" : "Yes"
  };

  const errors = [];

  if (input.currentAge < 18 || input.currentAge > 100) {
    errors.push("Current age must be between 18 and 100.");
  }

  if (input.retirementAge <= input.currentAge || input.retirementAge > 85) {
    errors.push("Retirement age must be greater than current age and no more than 85.");
  }

  if (input.lifeExpectancy <= input.currentAge || input.lifeExpectancy > 110) {
    errors.push("Life expectancy must be greater than current age and no more than 110.");
  }

  if (input.retirementAge >= input.lifeExpectancy) {
    errors.push("Retirement age must be less than life expectancy.");
  }

  if (input.children > 10) {
    errors.push("Children must be between 0 and 10.");
  }

  return { input, errors };
}

function extractTextFromMessage(msg) {
  return (msg.content || [])
    .filter((part) => part.type === "text" && part.text)
    .map((part) => part.text)
    .join("\n")
    .trim();
}

function parseModelJson(text) {
  const withoutFences = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = withoutFences.indexOf("{");
  const end = withoutFences.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in model response.");
  }

  return JSON.parse(withoutFences.slice(start, end + 1));
}

function money(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

function normalizeCategory(category, index) {
  return {
    name: String(category?.name || `Category ${index + 1}`),
    amount: money(category?.amount),
    monthly: money(category?.monthly),
    annual: money(category?.annual),
    oneTime: money(category?.oneTime),
    notes: String(category?.notes || "")
  };
}

function normalizeStage(stage, index) {
  const categories = Array.isArray(stage?.categories)
    ? stage.categories.map(normalizeCategory)
    : [];
  const categoryTotal = categories.reduce((sum, item) => sum + item.amount, 0);

  return {
    name: String(stage?.name || `Stage ${index + 1}`),
    ageRange: String(stage?.ageRange || ""),
    years: money(stage?.years),
    monthlyExpenses: money(stage?.monthlyExpenses),
    annualExpenses: money(stage?.annualExpenses),
    oneTimeExpenses: money(stage?.oneTimeExpenses),
    stageTotal: money(stage?.stageTotal) || categoryTotal,
    categories,
    notes: String(stage?.notes || "")
  };
}

function normalizeScenario(scenario, index, fallbackTotal) {
  return {
    name: String(scenario?.name || ["Conservative", "Comfortable", "Premium"][index] || `Scenario ${index + 1}`),
    totalLifetimeCost: money(scenario?.totalLifetimeCost) || fallbackTotal,
    monthlyIncomeTarget: money(scenario?.monthlyIncomeTarget),
    netWorthTarget: money(scenario?.netWorthTarget),
    description: String(scenario?.description || "")
  };
}

function normalizeResult(raw, input, source) {
  const stages = Array.isArray(raw?.stages) ? raw.stages.map(normalizeStage) : [];

  if (!stages.length) {
    throw new Error("Result did not include any stages.");
  }

  const lifetimeTotal = stages.reduce((sum, stage) => sum + money(stage.stageTotal), 0);
  const defaultMonthlyTarget = Math.round(lifetimeTotal / Math.max(1, (input.lifeExpectancy - input.currentAge) * 12));

  const scenarios = Array.isArray(raw?.scenarios)
    ? raw.scenarios.map((scenario, index) => normalizeScenario(scenario, index, lifetimeTotal))
    : [];

  const normalizedScenarios = [
    normalizeScenario(scenarios[0] || { name: "Conservative", totalLifetimeCost: Math.round(lifetimeTotal * 0.82) }, 0, lifetimeTotal),
    normalizeScenario(scenarios[1] || { name: "Comfortable", totalLifetimeCost: lifetimeTotal }, 1, lifetimeTotal),
    normalizeScenario(scenarios[2] || { name: "Premium", totalLifetimeCost: Math.round(lifetimeTotal * 1.35) }, 2, lifetimeTotal)
  ];

  return {
    stages,
    summary: {
      source,
      city: String(raw?.summary?.city || "Chennai"),
      currency: "INR",
      lifetimeTotal: money(raw?.summary?.lifetimeTotal) || lifetimeTotal,
      monthlyIncomeTarget: money(raw?.summary?.monthlyIncomeTarget) || defaultMonthlyTarget,
      retirementCorpusTarget: money(raw?.summary?.retirementCorpusTarget) || Math.round(lifetimeTotal * 0.35),
      emergencyFundTarget: money(raw?.summary?.emergencyFundTarget) || Math.round(defaultMonthlyTarget * 12),
      netWorthTarget: money(raw?.summary?.netWorthTarget) || Math.round(lifetimeTotal * 0.55),
      assumptions: Array.isArray(raw?.summary?.assumptions)
        ? raw.summary.assumptions.map(String)
        : [
            "Costs are broad planning estimates for Chennai.",
            "Inflation and lifestyle choices can materially change totals.",
            "This is not financial advice; review with a qualified advisor."
          ]
    },
    scenarios: normalizedScenarios
  };
}

function getAgeBands(input) {
  const boundaries = [25, 35, 45, 55, 65, input.lifeExpectancy];
  const bands = [];
  let start = input.currentAge;

  for (const boundary of boundaries) {
    const end = Math.min(boundary, input.lifeExpectancy);
    if (end > start) {
      bands.push({ start, end });
      start = end;
    }
  }

  return bands.length ? bands : [{ start: input.currentAge, end: input.lifeExpectancy }];
}

function buildDeterministicResult(input) {
  const lifestyleMultiplier = {
    Conservative: 0.82,
    Comfortable: 1,
    Premium: 1.42
  }[input.lifestyle];

  const travelMultiplier = {
    Low: 0.65,
    Medium: 1,
    High: 1.8
  }[input.travel];

  const vehicleMonthly = {
    None: 2500,
    Bike: 6500,
    Car: 22000,
    "Multiple Cars": 42000
  }[input.vehicleType];

  const housingMonthly = input.homeType === "Rent" ? 32000 : 17000;
  const childrenMonthly = input.children * 14000;
  const parentsMonthly = input.parentsSupport === "Yes" ? 15000 : 0;

  const baseCategories = [
    ["Housing", housingMonthly],
    ["Utilities", 8000],
    ["Food", input.maritalStatus === "Married" ? 30000 : 18000],
    ["Transportation", vehicleMonthly],
    ["Healthcare", 9000],
    ["Insurance", 12000],
    ["Children", childrenMonthly],
    ["Technology", 6000],
    ["Travel", 12000 * travelMultiplier],
    ["Parents Support", parentsMonthly],
    ["Entertainment", 10000],
    ["Investments", 22000],
    ["Retirement", 18000],
    ["Emergency Fund", 8000]
  ];

  const stages = getAgeBands(input).map((band) => {
    const years = band.end - band.start;
    const ageInflationFactor = Math.pow(1.06, Math.max(0, band.start - input.currentAge));
    const stageOfLifeFactor = band.start >= input.retirementAge ? 0.78 : band.start >= 45 ? 1.18 : 1;
    const categories = baseCategories.map(([name, monthly]) => {
      const adjustedMonthly = monthly * lifestyleMultiplier * ageInflationFactor * stageOfLifeFactor;
      const amount = adjustedMonthly * 12 * years;

      return {
        name,
        monthly: Math.round(adjustedMonthly),
        annual: Math.round(adjustedMonthly * 12),
        oneTime: 0,
        amount: Math.round(amount),
        notes: ""
      };
    });

    const oneTime = [];
    if (input.maritalStatus === "Single" && band.start < 35 && band.end >= 25) {
      oneTime.push({ name: "Marriage", monthly: 0, annual: 0, oneTime: 1400000, amount: 1400000, notes: "Planning estimate" });
    }
    if (input.homeType === "Own Home" && band.start < 45 && band.end >= 35) {
      oneTime.push({ name: "Home Down Payment / Setup", monthly: 0, annual: 0, oneTime: 3500000, amount: 3500000, notes: "Planning estimate" });
    }
    if (input.vehicleType !== "None" && band.start < 45 && band.end >= 25) {
      oneTime.push({ name: "Vehicle Purchase / Replacement", monthly: 0, annual: 0, oneTime: input.vehicleType === "Bike" ? 180000 : 1200000, amount: input.vehicleType === "Bike" ? 180000 : 1200000, notes: "Planning estimate" });
    }

    const allCategories = categories.concat(oneTime);
    const monthlyExpenses = categories.reduce((sum, category) => sum + category.monthly, 0);
    const oneTimeExpenses = oneTime.reduce((sum, category) => sum + category.oneTime, 0);
    const stageTotal = allCategories.reduce((sum, category) => sum + category.amount, 0);

    return {
      name: `Age ${band.start}-${band.end}`,
      ageRange: `${band.start}-${band.end}`,
      years,
      monthlyExpenses,
      annualExpenses: monthlyExpenses * 12,
      oneTimeExpenses,
      stageTotal,
      categories: allCategories,
      notes: band.start >= input.retirementAge ? "Retirement-stage spending estimate." : "Working-stage spending estimate."
    };
  });

  const lifetimeTotal = stages.reduce((sum, stage) => sum + stage.stageTotal, 0);
  const monthlyIncomeTarget = Math.round(lifetimeTotal / Math.max(1, (input.lifeExpectancy - input.currentAge) * 12));

  return {
    stages,
    summary: {
      city: "Chennai",
      currency: "INR",
      lifetimeTotal,
      monthlyIncomeTarget,
      retirementCorpusTarget: Math.round(lifetimeTotal * 0.35),
      emergencyFundTarget: monthlyIncomeTarget * 12,
      netWorthTarget: Math.round(lifetimeTotal * 0.55),
      assumptions: [
        "Fallback estimate uses broad Chennai monthly costs and 6% annual inflation.",
        "Lifestyle, vehicle, home, travel, children, and parent-support choices adjust totals.",
        "Use this as planning guidance, not investment or tax advice."
      ]
    },
    scenarios: [
      {
        name: "Conservative",
        totalLifetimeCost: Math.round(lifetimeTotal * 0.82),
        monthlyIncomeTarget: Math.round(monthlyIncomeTarget * 0.82),
        netWorthTarget: Math.round(lifetimeTotal * 0.45),
        description: "Lean spending, fewer upgrades, lower travel."
      },
      {
        name: "Comfortable",
        totalLifetimeCost: lifetimeTotal,
        monthlyIncomeTarget,
        netWorthTarget: Math.round(lifetimeTotal * 0.55),
        description: "Balanced urban lifestyle with planned investments."
      },
      {
        name: "Premium",
        totalLifetimeCost: Math.round(lifetimeTotal * 1.35),
        monthlyIncomeTarget: Math.round(monthlyIncomeTarget * 1.35),
        netWorthTarget: Math.round(lifetimeTotal * 0.72),
        description: "Higher housing, vehicle, travel, and discretionary spend."
      }
    ]
  };
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    model: MODEL,
    hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY)
  });
});

app.post("/calculate", async (req, res) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const debug = createDebugger(requestId);

  try {
    debug.add("Calculation request received");
    const { input, errors } = validatePayload(req.body || {});

    if (errors.length) {
      debug.add("Validation failed", { errors });
      return res.status(400).json({
        error: "Invalid calculator inputs.",
        details: errors,
        debug: debug.entries
      });
    }

    debug.add("Inputs validated", {
      currentAge: input.currentAge,
      retirementAge: input.retirementAge,
      lifeExpectancy: input.lifeExpectancy,
      lifestyle: input.lifestyle,
      homeType: input.homeType,
      vehicleType: input.vehicleType
    });

    let result;
    let source = "fallback";

    if (anthropic) {
      try {
        debug.add("Calling Anthropic", { model: MODEL });
        const msg = await anthropic.messages.create({
          model: MODEL,
          max_tokens: 8000,
          temperature: 0.2,
          messages: [
            {
              role: "user",
              content: buildPrompt(input)
            }
          ]
        });

        const rawText = extractTextFromMessage(msg);
        debug.add("Anthropic response received", { characters: rawText.length });

        const parsed = parseModelJson(rawText);
        result = normalizeResult(parsed, input, "ai");
        source = "ai";
        debug.add("Anthropic result parsed and normalized", {
          stages: result.stages.length,
          scenarios: result.scenarios.length
        });
      } catch (error) {
        debug.add("Anthropic path failed; using deterministic fallback", {
          reason: error.message
        });
      }
    } else {
      debug.add("No Anthropic API key found; using deterministic fallback");
    }

    if (!result) {
      result = normalizeResult(buildDeterministicResult(input), input, source);
      debug.add("Deterministic fallback generated", {
        stages: result.stages.length,
        scenarios: result.scenarios.length
      });
    }

    debug.add("Calculation complete", { elapsedMs: Date.now() - startedAt, source: result.summary.source });
    res.json({ ...result, debug: debug.entries });
  } catch (error) {
    debug.add("Unhandled calculation error", { reason: error.message });
    res.status(500).json({
      error: "Unable to calculate lifetime costs right now.",
      details: [error.message],
      debug: debug.entries
    });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT} (serving: ${staticDir})`);
  console.log("Security note: rotate any API keys that were shared outside your local machine.");
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Set PORT to another value and restart.`);
  } else if (error.code === "EACCES" || error.code === "EPERM") {
    console.error(`Permission denied while trying to listen on port ${PORT}.`);
  } else {
    console.error("Server failed to start.", error);
  }

  process.exit(1);
});
