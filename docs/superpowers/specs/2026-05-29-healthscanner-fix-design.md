# HealthScanner AI — "Completely Fix" Design

- **Date:** 2026-05-29
- **Status:** Approved (pending written-spec review)
- **Author:** Claude (pairing with repo owner)
- **Scope decision:** Honest deterministic mock + clean architecture; full TDD on both backend and extension.

## 1. Background

`health.ai/` contains an MVP "restaurant hygiene scanner":

- **Extension** (`kitchen-health-ext/`): MV3, React 19 + TS + Vite + Tailwind v4. A content script scrapes Zomato/Swiggy pages for a 14-digit FSSAI license, a background service worker calls the backend, and a popup renders a "hygiene audit" card.
- **Backend** (`kitchen-health-backend/`): FastAPI. `/check/{license_no}` sleeps 1.5s and returns **fully random** data.

The product currently does not run as designed and presents fabricated numbers as real hygiene scores. This design fixes correctness, honesty, architecture, and adds tests — **without** building real scraping (explicitly out of scope).

## 2. Goals / Non-Goals

### Goals
1. The backend boots and serves correct, **deterministic**, clearly-labeled simulated data.
2. The extension's stale-data bug is fixed; the popup never shows another restaurant's data.
3. Both halves have meaningful automated tests (TDD).
4. Dead code, dead config, dead dependencies, and duplicated/committed artifacts are removed.

### Non-Goals (YAGNI)
- Real scraping (Reddit/Google) or real FSSAI lookups.
- Database, Gemini, or MCP integration.
- CI/CD pipelines.
- Authentication or production hardening beyond the CORS fix.

## 3. Backend Design

### 3.1 Module layout
```
kitchen-health-backend/
  main.py            # FastAPI app + routes (thin)
  config.py          # minimal settings
  health_data.py     # pure, deterministic mock generator
  requirements.txt   # trimmed; pytest + httpx for tests
  .gitignore         # ignore __pycache__, .env, etc.
  tests/
    test_health.py
    test_check.py
    test_health_data.py
```

### 3.2 `health_data.py` — pure generator
A single pure function, no FastAPI imports, fully unit-testable:

```python
def generate_health_data(license_no: str) -> dict:
    """Deterministic simulated hygiene data, seeded by license_no."""
```

- Uses `random.Random(seed)` seeded from `license_no` (e.g. `int(hashlib.sha256(license_no.encode()).hexdigest(), 16)`), so the **same license always yields the same result** and different licenses vary.
- Returns the contract in §3.4, including `"data_source": "simulated"`.
- No global RNG mutation (uses a local `Random` instance) — safe for concurrency.

### 3.3 `main.py` — routes
- `GET /health` → `{"status": "operational", "version": "1.0.0"}`.
- `GET /check/{license_no}`:
  - Validate `license_no` matches `^\d{14}$`; otherwise raise `HTTPException(422, ...)`.
  - Retain the existing `await asyncio.sleep(1.5)` to keep the UX loading state realistic (documented as an intentional simulated-latency delay).
  - Return `generate_health_data(license_no)`.
- CORS: replace the invalid `allow_origins=["*"] + allow_credentials=True` combo with:
  ```python
  allow_origin_regex=r"chrome-extension://.*",
  allow_credentials=False,
  allow_methods=["GET"],
  allow_headers=["*"],
  ```

### 3.4 Response contract (`/check`)
```json
{
  "health":  { "license_no": "12345678901234", "status": "Active", "rating": "4.3" },
  "reviews": { "sentiment": "Positive", "review_count": 312, "platform": "Aggregated (Reddit, Google)" },
  "data_source": "simulated"
}
```
- `status` ∈ {Active, Suspended, Under Review}; `sentiment` ∈ {Positive, Mixed, Negative, Excellent, Poor}.
- `rating` is a string in `[2.5, 5.0]` with one decimal (shape preserved for the existing UI).
- `review_count` ∈ `[15, 800]`.
- `data_source` is always `"simulated"` (honesty flag).

### 3.5 `config.py`
Trim to only what's used:
```python
class Settings(BaseSettings):
    PROJECT_NAME: str = "SafeFood-AI Backend"
    API_V1_STR: str = "/api/v1"
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)
```
Remove `POSTGRES_*`, `DATABASE_URL`, `assemble_db_url`, `GEMINI_API_KEY`, `MCP_SERVER_URL` (all unused).

### 3.6 `requirements.txt`
Keep: `fastapi`, `uvicorn`, `pydantic-settings`, `python-dotenv`, `httpx` (TestClient), `pytest`.
Remove: `sqlalchemy`, `psycopg2-binary`, `python-multipart`, `mcp`, `google-generativeai`, `beautifulsoup4`, `lxml`.

### 3.7 Dockerfile
- `CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]` (was `app.main:app`).
- Drop `build-essential`/`libpq-dev` system deps (only needed for psycopg2, now removed) to slim the image.

## 4. Extension Design

### 4.1 Stale-data fix (Option A — tab-keyed storage + live updates)
- **content.js**: on load, extract FSSAI; if found, `chrome.runtime.sendMessage({action, licenseNo})`.
- **background.js**: on message, read `sender.tab.id`; fetch backend; store under key `result_<tabId>` =
  `{ licenseNo, data | null, error | null, ts }`. Clear the tab's entry on `chrome.tabs.onRemoved`.
- **popup (App.tsx)**:
  1. `chrome.tabs.query({active: true, currentWindow: true})` → active `tabId`.
  2. Read `result_<tabId>` from storage; render loading/data/error/empty accordingly.
  3. Subscribe to `chrome.storage.onChanged` for `result_<tabId>` so data arriving after the popup opens updates the UI live; unsubscribe on unmount.
- Effect: the popup only ever shows the **current tab's** data; no cross-restaurant leakage; no missed late arrivals. Justifies the `activeTab` permission (now used).

### 4.2 FSSAI parsing (`src/lib/fssai.js` — pure)
```js
export function extractFssai(text: string): string | null
```
- Lowercase-scan for the keyword `fssai` (preferred) or `license`.
- Search for a 14-digit number (`\b\d{14}\b`) **within a window** (e.g. 200 chars) after the keyword, rather than the first 14-digit run anywhere on the page.
- Return the matched license or `null`.
- `content.js` imports this (Vite rollup bundles the import into the shipped `src/content.js`).

### 4.3 Popup honesty
- When `data.data_source === "simulated"`, render a small "Demo data" badge in the card header. UI styling otherwise unchanged.

### 4.4 Manifest cleanup
- Delete root `manifest.json`; keep `public/manifest.json` as the single source of truth (it is the one Vite copies into `dist/`).
- Keep `activeTab` (now justified by §4.1). `host_permissions` and `content_scripts` unchanged.

## 5. Testing (TDD)

### 5.1 Backend (pytest + Starlette `TestClient`)
- `test_health_data.py`:
  - same license → identical output across calls (determinism);
  - different licenses → outputs differ (at least sometimes — assert determinism per-license, not uniqueness);
  - `rating` parses to float in `[2.5, 5.0]`; `review_count` in `[15, 800]`; enums valid; `data_source == "simulated"`.
- `test_check.py`:
  - `GET /check/12345678901234` → 200, matches response schema, deterministic across two requests;
  - invalid input (`abc`, 13/15 digits) → 422.
- `test_health.py`: `GET /health` → 200, `status == "operational"`.
- Note: tests should not pay the 1.5s sleep cost on every call — the sleep stays in the route, and the suite accepts the small cost (few endpoint tests) OR the delay is read from a setting defaulting to 1.5 that tests can override. **Decision:** make the delay a module-level constant `SIMULATED_DELAY_SECONDS = 1.5` that tests monkeypatch to `0` — keeps prod behavior, fast tests.

### 5.2 Extension (Vitest + jsdom + @testing-library/react)
- New dev deps: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/dom`.
- `vitest.config.ts` (jsdom env, setup file), `test/setup.ts` (jest-dom + a `chrome` global stub helper).
- `fssai.test.ts`:
  - finds the license adjacent to "FSSAI"/"License";
  - returns `null` when no keyword present even if a 14-digit number exists;
  - ignores a 14-digit number far from the keyword; returns `null` when absent.
- `App.test.tsx` (mocked `chrome`):
  - loading → renders data card for the active tab;
  - error entry → renders connection-failed state;
  - no entry for tab → renders empty state;
  - `storage.onChanged` fires for the active tab key → card updates live;
  - `data_source: "simulated"` → "Demo data" badge present.

### 5.3 Verification gate
- Backend: `pytest` green; `uvicorn main:app` boots; `curl /health` and `/check/<14 digits>` return expected shapes.
- Extension: `pnpm test` green; `pnpm build` produces `dist/` with `manifest.json`, `src/background.js`, `src/content.js`, `index.html`.

## 6. Risks / Notes
- Future-dated dependency versions in `package.json` (React ^19.2.6, Vite ^8, TS ~6.0.2, ESLint ^10) may or may not resolve in the install environment; if `pnpm install` fails on a version, pin to the nearest existing release and note it. This is the one area that could require deviation during implementation.
- MV3 content scripts are not ES modules at runtime, but Vite bundles `content.js`'s imports, so `extractFssai` is inlined — safe.
- Removing `__pycache__` from git is a `git rm --cached` (files stay on disk, become ignored).

## 7. Work Breakdown (preview for the plan)
1. Backend: `.gitignore` + untrack pyc; `config.py` trim; `health_data.py` + tests; `main.py` routes + CORS + validation; `requirements.txt`; Dockerfile; backend test run.
2. Extension: test tooling setup; `lib/fssai.js` + tests; refactor `content.js`; tab-keyed `background.js`; `App.tsx` rewrite (active-tab read + onChanged + demo badge) + tests; delete root manifest; build verification.
