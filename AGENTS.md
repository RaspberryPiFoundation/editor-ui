# Project Overview
- Web component version of Raspberry Pi Code Editor, built with React and
  Vite (migrated from an ejected-CRA webpack setup).
- Primary entry is the web component bundle served by the dev server at
  `http://localhost:3011`.
- Three Vite configs at the repo root, each producing one unhashed, classic
  (non-module) IIFE bundle so it can be loaded via a plain `<script>` tag:
  `vite.config.js` (`web-component.js` + dev server), `vite.html-renderer.config.js`
  (`html-renderer.js`), `vite.worker.config.js` (`PyodideWorker.js`). Shared
  helpers live in `vite.lib.js`. `yarn build` chains all three in that order.

## Repository Structure
- `src/`: application code, redux, web component entrypoints.
- `public/`: static assets, Python/Skulpt libraries and shims.
- `cypress/`: end-to-end tests and fixtures.
- `config/`: deploy helpers (e.g. `nginx.conf.erb`); not used by the Vite build.
- `.github/workflows/`: CI/CD and deploy pipelines.

## Quickstart Commands
```
yarn install
cp .env.example .env
yarn start
```

## Development Workflow
- Node.js: use the version pinned in `.tool-versions`.
- Yarn 4 is required (`packageManager` in `package.json`). If you don't have the right Yarn version available, run `corepack enable`. `npm install` can fail - use `yarn install` instead.
- Dev server: `yarn start` (Vite dev server on `http://localhost:3011`).
- Env vars live in `.env` (see `.env.example` for defaults).
- Build output goes to `build/` (gitignored).

## Testing & CI
- CI config: `.github/workflows/ci-cd.yml`.
- CI commands:
```
yarn install --immutable
yarn lint
yarn test --run
```
- Cypress in CI starts the app with `yarn start` and runs against
  `http://localhost:3011` with `REACT_APP_API_ENDPOINT`, `PUBLIC_URL`,
  `ASSETS_URL` env vars set.
- Local e2e:
```
yarn exec cypress run
# or
yarn exec cypress open
```
- Do not update `CHANGELOG.md`; use GitHub Releases as the source of truth for
  release notes.
- Stylelint exists (`yarn stylelint`) but is not enabled in CI.

## Code Style & Conventions
- EditorConfig: 2-space indent, LF, max line length 80, trim trailing whitespace.
- ESLint + Prettier (via ESLint) governs JS/JSX formatting.
- SCSS linting via Stylelint (`stylelint-use-logical` enabled).
- Web component uses Shadow DOM: new internal styles must be imported in
  `src/assets/stylesheets/InternalStyles.scss` (and external libs in
  `ExternalStyles.scss`); avoid `rem`, prefer `em`.

## Translations / locale files
- Only update `public/translations/en.json` when adding or changing translation keys.
- Do not add or edit keys in other locale files under `public/translations/`; Crowdin sync overwrites them.
- Missing keys in non-en locales are intentional until Crowdin syncs; the app falls back to `en`. Do not suggest adding a new key to other locale files when it appears only in `en.json`.

## Git & Commit Guidance
- Write descriptive commit messages that explain why a change was made.
- When applicable, include alternatives considered and why they were not
  chosen.

## Security & Safety Guardrails
- Never commit secrets or real credentials; `.env`, `.env.webcomponent`, and their `*.local` variants are gitignored.
- Never commit generated output: `build/`, `coverage/`,
  `cypress/screenshots`, `cypress/videos`.
- Never edit `yarn.lock` by hand; use Yarn 4 to update deps. If a containerized
  update is required, use `scripts/with-builder.sh`.
- Never run deployment steps locally; deploys happen in GitHub Actions with
  AWS/Cloudflare secrets.

## Common Tasks (add feature, add test, refactor, release/deploy if applicable)
- **Add feature:** update `src/` components/hooks/redux and any affected assets;
  do not update `CHANGELOG.md`.
- **Add test:** unit tests live under `src/` as `*.test.js`;
  e2e tests live in `cypress/e2e`; run `yarn test` or `yarn exec cypress run`.
- **Refactor:** keep Shadow DOM styling constraints in mind; re-run `yarn lint`
  and `yarn test` after moving files or changing imports.
- **Release/deploy:** follow the release steps in `README.md` (bump
  `package.json` version, PR, tag release); do not update `CHANGELOG.md`.
  Deploys are driven by `.github/workflows/deploy.yml`.

### Running tests
- Unit tests: `CI=true yarn test` (without `CI=true`, Vitest enters interactive watch mode which hangs).
- Lint: `yarn lint` (runs ESLint on `src/` and `cypress/`).
- Cypress e2e requires the dev server to be running first (`yarn start`).
- Bombadil property-based exploration: `yarn test:bombadil` (starts the dev
  server if needed; exit code 2 means a property was violated). The spec lives
  in `bombadil/` (TypeScript, bundled by Bombadil, not linted by `yarn lint`).
  Read `docs/Bombadil.md` before changing it, including the known violations.

## Skills
- Create project skills in `.agents/skills/<skill-name>/SKILL.md`. Every agent reads skills from that folder.
- `.claude/skills` is a symlink to `.agents/skills` so Claude Code loads the same skills. Do not replace it with a real folder.

## Further Reading (relative links)
- `README.md`
- `docs/WebComponent.md`
- `docs/host-integration/README.md`
- `docs/host-integration/SidebarPlugins.md`
- `docs/host-integration/AutosaveFlush.md`
- `docs/HTML.md`
- `docs/Bombadil.md`
- `docs/PythonDependencies.md`
- `docs/Deployment.md`
- `.github/workflows/ci-cd.yml`

## Cursor Cloud specific instructions

### Service overview
This is a single-service frontend application (no backend, database, or Docker required).
The only service is the Vite dev server on port 3011, started with `yarn start`.

### Python execution caveat
The editor's Python runtime (Pyodide) is loaded from the RPF-controlled asset
origin (`editor-assets.raspberrypi.org`). Network-restricted cloud environments
must allow that origin for Python execution. HTML/CSS/JS projects work fully
offline. This does not affect unit tests or linting.

### Dev server startup
`yarn start` (Vite) is ready in well under a second - modules are compiled
on demand rather than bundled upfront. Wait for the `VITE vX.X.X ready in
Xms` message before curling or browsing port 3011.
The test page is served at port 3011 under path `/web-component.html`.

## Claude Code cloud sessions (claude.ai/code)
- Setup: `scripts/claude-cloud-setup.sh` runs as a `SessionStart` hook and installs the pinned Node, Yarn (via corepack), `.env` and dependencies. Hooks don't run in sessions with more than one repository, so those rely on the cloud environment's own setup script instead.
- Do not run Cypress in cloud sessions. It crashes behind the sandbox proxy (`read ECONNRESET`), and the Cypress binary isn't installed there. Run `yarn lint` and the relevant unit tests, push, then check the PR's `test-cypress` job in CI for e2e results.
