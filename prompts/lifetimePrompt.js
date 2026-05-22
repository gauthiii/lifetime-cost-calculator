export function buildPrompt(data) {
  return `
You are a professional financial planning analyst.

Today's date is ${new Date().toLocaleDateString()}.

Calculate the complete lifetime cost of living in Chennai, India for this user:

- Current age: ${data.currentAge}
- Retirement age: ${data.retirementAge}
- Life expectancy: ${data.lifeExpectancy}
- Marital status: ${data.maritalStatus}
- Children: ${data.children}
- Lifestyle: ${data.lifestyle}
- Home: ${data.homeType}
- Vehicle: ${data.vehicleType}
- Travel preference: ${data.travel}
- Parents support: ${data.parentsSupport}

Use realistic Chennai costs in Indian rupees. Include inflation-aware estimates and make the output practical for a personal finance dashboard.

Return ONLY valid JSON. Do not include markdown, prose, comments, currency symbols, commas inside numbers, or code fences.

The JSON must match this exact shape:

{
  "stages": [
    {
      "name": "Age 25-35",
      "ageRange": "25-35",
      "years": 10,
      "monthlyExpenses": 125000,
      "annualExpenses": 1500000,
      "oneTimeExpenses": 500000,
      "stageTotal": 15500000,
      "notes": "Short useful explanation",
      "categories": [
        {
          "name": "Housing",
          "monthly": 35000,
          "annual": 420000,
          "oneTime": 0,
          "amount": 4200000,
          "notes": "Short useful explanation"
        }
      ]
    }
  ],
  "summary": {
    "city": "Chennai",
    "currency": "INR",
    "lifetimeTotal": 85000000,
    "monthlyIncomeTarget": 180000,
    "retirementCorpusTarget": 30000000,
    "emergencyFundTarget": 1200000,
    "netWorthTarget": 45000000,
    "assumptions": [
      "Short assumption"
    ]
  },
  "scenarios": [
    {
      "name": "Conservative",
      "totalLifetimeCost": 70000000,
      "monthlyIncomeTarget": 150000,
      "netWorthTarget": 35000000,
      "description": "Short useful explanation"
    },
    {
      "name": "Comfortable",
      "totalLifetimeCost": 85000000,
      "monthlyIncomeTarget": 180000,
      "netWorthTarget": 45000000,
      "description": "Short useful explanation"
    },
    {
      "name": "Premium",
      "totalLifetimeCost": 120000000,
      "monthlyIncomeTarget": 260000,
      "netWorthTarget": 65000000,
      "description": "Short useful explanation"
    }
  ]
}

Rules:
- Numbers must be numeric JSON values, not strings.
- Include at least 5 stages from current age to life expectancy.
- Include these categories when relevant: Housing, Utilities, Food, Transportation, Healthcare, Insurance, Marriage, Children, Technology, Travel, Parents Support, Entertainment, Investments, Retirement, Emergency Fund.
- Make stageTotal equal the sum of category amount values as closely as possible.
- Keep notes and descriptions short.
`;
}
