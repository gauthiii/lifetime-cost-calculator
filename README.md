**Lifetime Cost Calculator**

Simple Node + static app (Express serves `public/`) that calls an LLM via Anthropic.

**Quick Start**
- **Install:** Run:

```bash
npm install
```
- **Run locally:**

```bash
npm start
# open http://localhost:3000
```

```bash
npm run dev
# open http://localhost:3000
```

```bash
npm run build
```
- **Health check:**

```bash
curl http://localhost:3000/health
```

**Deploying to Render (step-by-step)**
- **1. Push your repo:** Ensure your local branch is pushed to a Git provider (GitHub/GitLab/Bitbucket).

```bash
git push origin main
```
- **2. Create a Web Service on Render:** Connect your repository and pick the branch you pushed.
- **3. Build/Start settings:** For this repo, use the defaults:
  - Build Command: `npm install` (or leave empty; Render will install dependencies)
  - Start Command: `npm start` (already present in package.json)
- **4. Environment variables (Render dashboard -> Environment):**
  - `ANTHROPIC_API_KEY` = (your secret key) — required for Anthropic calls.
  - `ANTHROPIC_MODEL` = (optional model override)
  - Do NOT add `PORT` — Render sets it automatically.
- **5. Health check & verification:** Render can use `/health` (configured in `render.yaml`). After deploy, visit the service URL and confirm the UI works and `/health` returns JSON.

**Files added/changed for Render**
- **package.json**: added `engines.node` to pin Node version ([package.json](package.json)).
- **render.yaml**: minimal Render service config ([render.yaml](render.yaml)).
- **Procfile**: explicit `web: npm start` ([Procfile](Procfile)).

**Security**
- Keep real API keys out of the repo. Use `.env` locally and add it to `.gitignore` (already present).

**Notes / Troubleshooting**
- If you need a different Node runtime, edit `engines.node` in [package.json](package.json). Render will respect the `engines` field.
- If you convert the frontend to a bundler (CRA/Vite), add a `build` script and update Render's `Build Command` to `npm run build` and ensure the server serves the built `public` folder.

**Contact**
- If you want, I can push the repo to GitHub for you or create a `render.yaml` variant for multiple environments.
