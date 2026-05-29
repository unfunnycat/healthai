# HealthScanner AI — Complete Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make HealthScanner AI a correct, honest, tested MVP — backend boots and serves deterministic clearly-simulated data; the extension popup only ever shows the current tab's data; both halves have automated tests.

**Architecture:** Backend is a thin FastAPI route layer over a pure deterministic mock generator. Extension uses tab-keyed `chrome.storage` so the popup reads only the active tab's result and updates live via `storage.onChanged`. FSSAI parsing is extracted to a pure, unit-tested function.

**Tech Stack:** Python 3.12 / FastAPI / pytest. React 19 / TypeScript / Vite / Tailwind v4 / Vitest + jsdom + Testing Library.

**Working directory:** All paths are relative to repo root `/Users/saumyakumar/healthai`. Branch: `fix/healthscanner-complete` (already created).

**Spec:** `docs/superpowers/specs/2026-05-29-healthscanner-fix-design.md`

---

## File Structure

**Backend** (`health.ai/kitchen-health-backend/`)
- `config.py` — minimal settings (modify)
- `health_data.py` — pure deterministic generator (create)
- `main.py` — FastAPI app + routes (rewrite)
- `requirements.txt` — trimmed deps (modify)
- `dockerfile` — fixed CMD, slimmed (modify)
- `.gitignore` — new (create)
- `pytest.ini` — test path config (create)
- `tests/test_health_data.py`, `tests/test_check.py`, `tests/test_health.py` (create)

**Extension** (`health.ai/kitchen-health-ext/`)
- `package.json` — test deps + script (modify)
- `vitest.config.ts`, `test/setup.ts`, `test/chromeMock.ts` (create)
- `src/lib/fssai.ts` — pure parser (create)
- `src/content.js` — use `extractFssai` (modify)
- `src/background.js` — tab-keyed storage (rewrite)
- `src/App.tsx` — active-tab read + onChanged + demo badge (rewrite)
- `manifest.json` (root) — delete (keep `public/manifest.json`)
- `test/fssai.test.ts`, `test/App.test.tsx` (create)

---

# PHASE 1 — BACKEND

### Task 1: Backend hygiene — gitignore + untrack pyc

**Files:**
- Create: `health.ai/kitchen-health-backend/.gitignore`

- [ ] **Step 1: Create the .gitignore**

Create `health.ai/kitchen-health-backend/.gitignore`:
```gitignore
__pycache__/
*.py[cod]
.env
.venv/
venv/
.pytest_cache/
```

- [ ] **Step 2: Untrack the committed bytecode**

Run:
```bash
git rm --cached health.ai/kitchen-health-backend/__pycache__/config.cpython-313.pyc health.ai/kitchen-health-backend/__pycache__/main.cpython-313.pyc
```
Expected: `rm 'health.ai/.../config.cpython-313.pyc'` (×2). Files remain on disk.

- [ ] **Step 3: Commit**

```bash
git add health.ai/kitchen-health-backend/.gitignore
git commit -m "chore(backend): add .gitignore and untrack committed bytecode"
```

---

### Task 2: Trim config.py

**Files:**
- Modify: `health.ai/kitchen-health-backend/config.py`

- [ ] **Step 1: Replace the file contents**

Overwrite `health.ai/kitchen-health-backend/config.py` with:
```python
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "SafeFood-AI Backend"
    API_V1_STR: str = "/api/v1"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)


settings = Settings()
```
(Removed unused `POSTGRES_*`, `DATABASE_URL`, `assemble_db_url`, `GEMINI_API_KEY`, `MCP_SERVER_URL`.)

- [ ] **Step 2: Verify it imports**

Run (from `health.ai/kitchen-health-backend/`):
```bash
python -c "from config import settings; print(settings.PROJECT_NAME)"
```
Expected: `SafeFood-AI Backend`

- [ ] **Step 3: Commit**

```bash
git add health.ai/kitchen-health-backend/config.py
git commit -m "refactor(backend): trim config to used settings only"
```

---

### Task 3: Deterministic mock generator (TDD)

**Files:**
- Create: `health.ai/kitchen-health-backend/health_data.py`
- Create: `health.ai/kitchen-health-backend/tests/test_health_data.py`
- Create: `health.ai/kitchen-health-backend/pytest.ini`

- [ ] **Step 1: Create pytest config so `import main`/`health_data` resolve**

Create `health.ai/kitchen-health-backend/pytest.ini`:
```ini
[pytest]
pythonpath = .
testpaths = tests
```

- [ ] **Step 2: Write the failing tests**

Create `health.ai/kitchen-health-backend/tests/test_health_data.py`:
```python
from health_data import generate_health_data, STATUSES, SENTIMENTS


def test_deterministic_for_same_license():
    assert generate_health_data("12345678901234") == generate_health_data("12345678901234")


def test_license_is_echoed():
    data = generate_health_data("12345678901234")
    assert data["health"]["license_no"] == "12345678901234"


def test_rating_in_range():
    rating = float(generate_health_data("12345678901234")["health"]["rating"])
    assert 2.5 <= rating <= 5.0


def test_review_count_in_range():
    count = generate_health_data("12345678901234")["reviews"]["review_count"]
    assert 15 <= count <= 800


def test_enums_are_valid():
    data = generate_health_data("99999999999999")
    assert data["health"]["status"] in STATUSES
    assert data["reviews"]["sentiment"] in SENTIMENTS


def test_data_source_flag_is_simulated():
    assert generate_health_data("12345678901234")["data_source"] == "simulated"


def test_platform_string_preserved():
    assert generate_health_data("12345678901234")["reviews"]["platform"] == "Aggregated (Reddit, Google)"
```

- [ ] **Step 3: Run to verify failure**

Run (from `health.ai/kitchen-health-backend/`):
```bash
pytest tests/test_health_data.py -v
```
Expected: FAIL — `ModuleNotFoundError: No module named 'health_data'`.

- [ ] **Step 4: Implement the generator**

Create `health.ai/kitchen-health-backend/health_data.py`:
```python
import hashlib
from random import Random

STATUSES = ["Active", "Active", "Active", "Suspended", "Under Review"]
SENTIMENTS = ["Positive", "Mixed", "Negative", "Excellent", "Poor"]


def _seed_from_license(license_no: str) -> int:
    digest = hashlib.sha256(license_no.encode("utf-8")).hexdigest()
    return int(digest, 16)


def generate_health_data(license_no: str) -> dict:
    """Deterministic simulated hygiene data, seeded by ``license_no``.

    Uses a local Random instance (no global RNG mutation) so the same
    license always yields the same result and the function is concurrency-safe.
    """
    rng = Random(_seed_from_license(license_no))
    score = round(rng.uniform(2.5, 5.0), 1)
    return {
        "health": {
            "license_no": license_no,
            "status": rng.choice(STATUSES),
            "rating": str(score),
        },
        "reviews": {
            "sentiment": rng.choice(SENTIMENTS),
            "review_count": rng.randint(15, 800),
            "platform": "Aggregated (Reddit, Google)",
        },
        "data_source": "simulated",
    }
```

- [ ] **Step 5: Run to verify pass**

Run: `pytest tests/test_health_data.py -v`
Expected: 7 passed.

- [ ] **Step 6: Commit**

```bash
git add health.ai/kitchen-health-backend/health_data.py health.ai/kitchen-health-backend/tests/test_health_data.py health.ai/kitchen-health-backend/pytest.ini
git commit -m "feat(backend): deterministic simulated health-data generator with tests"
```

---

### Task 4: Routes — validation, CORS, delay constant (TDD)

**Files:**
- Rewrite: `health.ai/kitchen-health-backend/main.py`
- Create: `health.ai/kitchen-health-backend/tests/test_check.py`
- Create: `health.ai/kitchen-health-backend/tests/test_health.py`

- [ ] **Step 1: Write the failing endpoint tests**

Create `health.ai/kitchen-health-backend/tests/test_health.py`:
```python
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "operational"
```

Create `health.ai/kitchen-health-backend/tests/test_check.py`:
```python
import pytest
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    # Keep prod latency realistic; make tests fast.
    monkeypatch.setattr(main, "SIMULATED_DELAY_SECONDS", 0)


def test_check_valid_returns_schema():
    resp = client.get("/check/12345678901234")
    assert resp.status_code == 200
    body = resp.json()
    assert body["health"]["license_no"] == "12345678901234"
    assert "rating" in body["health"] and "status" in body["health"]
    assert set(body["reviews"]) == {"sentiment", "review_count", "platform"}
    assert body["data_source"] == "simulated"


def test_check_is_deterministic():
    a = client.get("/check/12345678901234").json()
    b = client.get("/check/12345678901234").json()
    assert a == b


def test_check_rejects_non_digits():
    assert client.get("/check/abcdefghijklmn").status_code == 422


def test_check_rejects_wrong_length():
    assert client.get("/check/1234567890123").status_code == 422   # 13 digits
    assert client.get("/check/123456789012345").status_code == 422  # 15 digits
```

- [ ] **Step 2: Run to verify failure**

Run (from `health.ai/kitchen-health-backend/`): `pytest tests/test_check.py tests/test_health.py -v`
Expected: FAIL — current `main.py` has no validation (422 tests fail) / `SIMULATED_DELAY_SECONDS` attribute missing.

- [ ] **Step 3: Rewrite main.py**

Overwrite `health.ai/kitchen-health-backend/main.py`:
```python
import asyncio
import re

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from health_data import generate_health_data

SIMULATED_DELAY_SECONDS = 1.5  # simulated scrape latency; tests override to 0
LICENSE_PATTERN = re.compile(r"^\d{14}$")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

# CORS: scoped to Chromium extension origins. Credentials are not used,
# which also avoids the invalid wildcard-origin + credentials combination.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"chrome-extension://.*",
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "operational", "version": "1.0.0"}


@app.get("/check/{license_no}", tags=["Check"])
async def check_health_data(license_no: str):
    if not LICENSE_PATTERN.match(license_no):
        raise HTTPException(status_code=422, detail="license_no must be exactly 14 digits")
    await asyncio.sleep(SIMULATED_DELAY_SECONDS)
    return generate_health_data(license_no)
```

- [ ] **Step 4: Run to verify pass**

Run: `pytest tests/ -v`
Expected: all backend tests pass (test_health_data 7, test_check 4, test_health 1).

- [ ] **Step 5: Commit**

```bash
git add health.ai/kitchen-health-backend/main.py health.ai/kitchen-health-backend/tests/test_check.py health.ai/kitchen-health-backend/tests/test_health.py
git commit -m "feat(backend): validate license, scope CORS, configurable delay + endpoint tests"
```

---

### Task 5: Trim requirements + fix Dockerfile

**Files:**
- Modify: `health.ai/kitchen-health-backend/requirements.txt`
- Modify: `health.ai/kitchen-health-backend/dockerfile`

- [ ] **Step 1: Replace requirements.txt**

Overwrite `health.ai/kitchen-health-backend/requirements.txt`:
```text
fastapi==0.111.0
uvicorn==0.30.1
pydantic-settings==2.2.1
python-dotenv==1.0.1
# Test-only (TestClient uses httpx)
httpx==0.27.0
pytest==8.2.0
```

- [ ] **Step 2: Fix the Dockerfile**

Overwrite `health.ai/kitchen-health-backend/dockerfile`:
```dockerfile
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```
(Fixed `app.main:app` → `main:app`; removed `build-essential`/`libpq-dev` no longer needed without psycopg2.)

- [ ] **Step 3: Verify requirements install cleanly in a temp venv (optional but recommended)**

Run (from `health.ai/kitchen-health-backend/`):
```bash
python -m venv /tmp/khb-venv && /tmp/khb-venv/bin/pip install -q -r requirements.txt && echo "INSTALL OK"
```
Expected: `INSTALL OK`. If a pin fails to resolve, bump to the nearest available patch and note it in the commit.

- [ ] **Step 4: Commit**

```bash
git add health.ai/kitchen-health-backend/requirements.txt health.ai/kitchen-health-backend/dockerfile
git commit -m "chore(backend): trim deps to what is used; fix Dockerfile CMD"
```

---

### Task 6: Backend verification gate

- [ ] **Step 1: Run the full backend suite**

Run (from `health.ai/kitchen-health-backend/`): `pytest -v`
Expected: 12 passed, 0 failed.

- [ ] **Step 2: Boot the server and hit it**

Run (from `health.ai/kitchen-health-backend/`):
```bash
uvicorn main:app --port 8000 &
sleep 2
curl -s localhost:8000/health
curl -s localhost:8000/check/12345678901234
curl -s -o /dev/null -w "%{http_code}\n" localhost:8000/check/bad
kill %1
```
Expected: `/health` → `{"status":"operational","version":"1.0.0"}`; `/check/12345678901234` → JSON with `"data_source":"simulated"`; `/check/bad` → `422`.

- [ ] **Step 3: No commit (verification only).** If anything failed, fix in the relevant task before continuing.

---

# PHASE 2 — EXTENSION

> All extension commands run from `health.ai/kitchen-health-ext/`.

### Task 7: Test tooling setup

**Files:**
- Modify: `health.ai/kitchen-health-ext/package.json`
- Create: `health.ai/kitchen-health-ext/vitest.config.ts`
- Create: `health.ai/kitchen-health-ext/test/setup.ts`
- Create: `health.ai/kitchen-health-ext/test/chromeMock.ts`

- [ ] **Step 1: Add the test script and dev deps to package.json**

In `health.ai/kitchen-health-ext/package.json`, add `"test": "vitest run"` to `scripts`, and add these to `devDependencies`:
```json
"@testing-library/dom": "^10.4.0",
"@testing-library/jest-dom": "^6.6.3",
"@testing-library/react": "^16.3.0",
"jsdom": "^25.0.1",
"vitest": "^3.2.0"
```
(If the install environment rejects a version, pin to the nearest available release and note it.)

- [ ] **Step 2: Create vitest.config.ts**

Create `health.ai/kitchen-health-ext/vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './test/setup.ts',
  },
})
```

- [ ] **Step 3: Create the jest-dom setup file**

Create `health.ai/kitchen-health-ext/test/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 4: Create the chrome API mock helper**

Create `health.ai/kitchen-health-ext/test/chromeMock.ts`:
```ts
import { vi } from 'vitest'

export interface MockChromeOptions {
  activeTabId?: number
  storage?: Record<string, unknown>
}

export function installChromeMock(opts: MockChromeOptions = {}) {
  const store: Record<string, unknown> = { ...(opts.storage ?? {}) }
  const listeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void> = []

  const chrome = {
    tabs: {
      query: vi.fn((_q: unknown, cb: (tabs: Array<{ id?: number }>) => void) =>
        cb(opts.activeTabId === undefined ? [{}] : [{ id: opts.activeTabId }])),
    },
    storage: {
      local: {
        get: vi.fn((keys: string[], cb: (items: Record<string, unknown>) => void) => {
          const out: Record<string, unknown> = {}
          for (const k of keys) if (k in store) out[k] = store[k]
          cb(out)
        }),
        set: vi.fn((items: Record<string, unknown>, cb?: () => void) => {
          Object.assign(store, items)
          cb?.()
        }),
        remove: vi.fn((key: string) => { delete store[key] }),
      },
      onChanged: {
        addListener: vi.fn((fn: (typeof listeners)[number]) => { listeners.push(fn) }),
        removeListener: vi.fn((fn: (typeof listeners)[number]) => {
          const i = listeners.indexOf(fn)
          if (i >= 0) listeners.splice(i, 1)
        }),
      },
    },
  }

  const emitChange = (key: string, newValue: unknown) => {
    store[key] = newValue
    for (const fn of [...listeners]) fn({ [key]: { newValue } }, 'local')
  }

  ;(globalThis as unknown as { chrome: typeof chrome }).chrome = chrome
  return { chrome, emitChange, store }
}
```

- [ ] **Step 5: Install deps**

Run: `pnpm install`
Expected: lockfile updates, install completes. (If a version fails, adjust per Step 1 note.)

- [ ] **Step 6: Commit**

```bash
git add health.ai/kitchen-health-ext/package.json health.ai/kitchen-health-ext/pnpm-lock.yaml health.ai/kitchen-health-ext/vitest.config.ts health.ai/kitchen-health-ext/test/setup.ts health.ai/kitchen-health-ext/test/chromeMock.ts
git commit -m "test(ext): add vitest + jsdom + testing-library + chrome mock"
```

---

### Task 8: Pure FSSAI parser (TDD)

**Files:**
- Create: `health.ai/kitchen-health-ext/src/lib/fssai.ts`
- Create: `health.ai/kitchen-health-ext/test/fssai.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `health.ai/kitchen-health-ext/test/fssai.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { extractFssai } from '../src/lib/fssai'

describe('extractFssai', () => {
  it('finds a 14-digit license adjacent to the FSSAI keyword', () => {
    expect(extractFssai('FSSAI License No. 12345678901234')).toBe('12345678901234')
  })

  it('matches the "license" keyword variant', () => {
    expect(extractFssai('License: 98765432109876 issued 2024')).toBe('98765432109876')
  })

  it('returns null when no keyword is present even if a 14-digit number exists', () => {
    expect(extractFssai('Order number 12345678901234 placed')).toBeNull()
  })

  it('ignores a 14-digit number far from the keyword', () => {
    const text = 'FSSAI info here.' + ' '.repeat(500) + '12345678901234'
    expect(extractFssai(text)).toBeNull()
  })

  it('returns null when the keyword is present but no 14-digit number follows', () => {
    expect(extractFssai('FSSAI License No. pending')).toBeNull()
  })

  it('returns null on empty input', () => {
    expect(extractFssai('')).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm test fssai`
Expected: FAIL — cannot resolve `../src/lib/fssai`.

- [ ] **Step 3: Implement the parser**

Create `health.ai/kitchen-health-ext/src/lib/fssai.ts`:
```ts
const FSSAI_REGEX = /\b\d{14}\b/
const KEYWORDS = ['fssai', 'license']
const WINDOW = 200

/**
 * Extract a 14-digit FSSAI license that appears within WINDOW chars *after*
 * an "fssai"/"license" keyword. Avoids matching unrelated 14-digit numbers
 * (phone, order id) elsewhere on the page.
 */
export function extractFssai(text: string): string | null {
  if (!text) return null
  const lower = text.toLowerCase()
  for (const kw of KEYWORDS) {
    let idx = lower.indexOf(kw)
    while (idx !== -1) {
      const slice = text.slice(idx, idx + kw.length + WINDOW)
      const match = slice.match(FSSAI_REGEX)
      if (match) return match[0]
      idx = lower.indexOf(kw, idx + 1)
    }
  }
  return null
}
```

- [ ] **Step 4: Run to verify pass**

Run: `pnpm test fssai`
Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
git add health.ai/kitchen-health-ext/src/lib/fssai.ts health.ai/kitchen-health-ext/test/fssai.test.ts
git commit -m "feat(ext): pure proximity-based FSSAI parser with tests"
```

---

### Task 9: Refactor content.js to use extractFssai

**Files:**
- Modify: `health.ai/kitchen-health-ext/src/content.js`

- [ ] **Step 1: Replace content.js**

Overwrite `health.ai/kitchen-health-ext/src/content.js`:
```js
import { extractFssai } from './lib/fssai';

function findFssaiOnPage() {
    const licenseNo = extractFssai(document.body.innerText);
    if (!licenseNo) return;

    console.log("FSSAI Found:", licenseNo);
    chrome.runtime.sendMessage(
        { action: "FETCH_HEALTH_DATA", licenseNo },
        (response) => {
            if (response?.success) {
                console.log("Health Data Successfully Fetched and Stored");
            } else {
                console.error("Failed to fetch health data", response?.error);
            }
        }
    );
}

// Run after the SPA (Zomato/Swiggy) has rendered its footer.
window.addEventListener('load', () => {
    setTimeout(findFssaiOnPage, 2000);
});
```

- [ ] **Step 2: Verify it bundles (the import must inline, leaving no `import`/`export` in the output)**

Run: `pnpm build && grep -c "extractFssai\|d{14}" dist/src/content.js`
Expected: build succeeds; grep count ≥ 1 (the parser logic is inlined into the content script).

- [ ] **Step 3: Commit**

```bash
git add health.ai/kitchen-health-ext/src/content.js
git commit -m "refactor(ext): content script uses pure extractFssai"
```

---

### Task 10: Tab-keyed background service worker

**Files:**
- Rewrite: `health.ai/kitchen-health-ext/src/background.js`

- [ ] **Step 1: Replace background.js**

Overwrite `health.ai/kitchen-health-ext/src/background.js`:
```js
const keyForTab = (tabId) => `result_${tabId}`;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action !== "FETCH_HEALTH_DATA") return;

    const tabId = sender.tab?.id;
    if (tabId === undefined) {
        sendResponse({ success: false, error: "No tab context" });
        return false;
    }
    const key = keyForTab(tabId);

    fetch(`http://127.0.0.1:8000/check/${request.licenseNo}`)
        .then((res) => {
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        })
        .then((data) => {
            chrome.storage.local.set(
                { [key]: { licenseNo: request.licenseNo, data, error: null, ts: Date.now() } },
                () => sendResponse({ success: true, data })
            );
        })
        .catch((err) => {
            console.error("Backend unreachable:", err);
            chrome.storage.local.set(
                { [key]: { licenseNo: request.licenseNo, data: null, error: "Backend unreachable", ts: Date.now() } },
                () => sendResponse({ success: false, error: err.toString() })
            );
        });

    return true; // keep the message channel open for the async response
});

// Drop a tab's stored result when the tab closes.
chrome.tabs.onRemoved.addListener((tabId) => {
    chrome.storage.local.remove(keyForTab(tabId));
});
```

- [ ] **Step 2: Verify it bundles**

Run: `pnpm build`
Expected: build succeeds; `dist/src/background.js` exists.

- [ ] **Step 3: Commit**

```bash
git add health.ai/kitchen-health-ext/src/background.js
git commit -m "feat(ext): tab-keyed result storage + cleanup on tab close"
```

---

### Task 11: Popup — active-tab read, live updates, demo badge (TDD)

**Files:**
- Create: `health.ai/kitchen-health-ext/test/App.test.tsx`
- Rewrite: `health.ai/kitchen-health-ext/src/App.tsx`

- [ ] **Step 1: Write the failing popup tests**

Create `health.ai/kitchen-health-ext/test/App.test.tsx`:
```tsx
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { installChromeMock } from './chromeMock'
import App from '../src/App'

const sample = {
  health: { license_no: '12345678901234', status: 'Active', rating: '4.3' },
  reviews: { sentiment: 'Positive', review_count: 312, platform: 'Aggregated (Reddit, Google)' },
  data_source: 'simulated',
}

const entry = (data: unknown, error: string | null = null) => ({
  result_7: { licenseNo: '12345678901234', data, error, ts: 1 },
})

afterEach(() => {
  delete (globalThis as unknown as { chrome?: unknown }).chrome
})

describe('App popup', () => {
  it('renders the data card for the active tab', async () => {
    installChromeMock({ activeTabId: 7, storage: entry(sample) })
    render(<App />)
    expect(await screen.findByText('12345678901234')).toBeInTheDocument()
    expect(screen.getByText('4.3')).toBeInTheDocument()
  })

  it('shows the demo badge when data_source is simulated', async () => {
    installChromeMock({ activeTabId: 7, storage: entry(sample) })
    render(<App />)
    expect(await screen.findByText(/demo data/i)).toBeInTheDocument()
  })

  it('renders the error state', async () => {
    installChromeMock({ activeTabId: 7, storage: entry(null, 'Backend unreachable') })
    render(<App />)
    expect(await screen.findByText(/connection failed/i)).toBeInTheDocument()
  })

  it('renders the empty state when no entry exists for the tab', async () => {
    installChromeMock({ activeTabId: 7, storage: {} })
    render(<App />)
    expect(await screen.findByText(/no active restaurant data/i)).toBeInTheDocument()
  })

  it('updates live when storage changes for the active tab', async () => {
    const { emitChange } = installChromeMock({ activeTabId: 7, storage: {} })
    render(<App />)
    await screen.findByText(/no active restaurant data/i)
    emitChange('result_7', { licenseNo: '12345678901234', data: sample, error: null, ts: 2 })
    expect(await screen.findByText('12345678901234')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm test App`
Expected: FAIL — current `App.tsx` reads `lastResult`/`lastError` (not tab-keyed), so the empty/live-update/demo-badge tests fail.

- [ ] **Step 3: Rewrite App.tsx**

Overwrite `health.ai/kitchen-health-ext/src/App.tsx`:
```tsx
import React, { useEffect, useState } from 'react';
import './App.css';

interface HealthData {
  health: {
    license_no: string;
    status: string;
    rating: string;
  };
  reviews: {
    sentiment: string;
    review_count: number;
    platform: string;
  };
  data_source?: string;
}

interface TabResult {
  licenseNo: string;
  data: HealthData | null;
  error: string | null;
  ts: number;
}

const App: React.FC = () => {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let storageKey: string | null = null;

    const apply = (result?: TabResult) => {
      if (!result) {
        setData(null);
        setError(null);
      } else if (result.error) {
        setError(result.error);
        setData(null);
      } else {
        setData(result.data);
        setError(null);
      }
      setLoading(false);
    };

    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === 'local' && storageKey && changes[storageKey]) {
        apply(changes[storageKey].newValue as TabResult | undefined);
      }
    };

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId === undefined) {
        apply(undefined);
        return;
      }
      storageKey = `result_${tabId}`;
      chrome.storage.local.get([storageKey], (stored) => {
        apply(stored[storageKey] as TabResult | undefined);
      });
      chrome.storage.onChanged.addListener(onChanged);
    });

    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  if (loading) {
    return (
      <div className="w-80 h-96 p-6 bg-gradient-to-br from-slate-900 to-indigo-950 text-white flex flex-col justify-center items-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4 shadow-[0_0_15px_rgba(99,102,241,0.5)]"></div>
        <p className="animate-pulse text-indigo-200 font-medium tracking-wide">Initializing Data Stream...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-80 p-6 bg-gradient-to-br from-slate-900 to-rose-950 text-white shadow-2xl border border-rose-900/50 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-500 to-red-600"></div>
        <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
           <span className="text-rose-500 text-2xl">⚠️</span> Connection Failed
        </h2>
        <p className="mt-2 text-rose-200/80 text-sm leading-relaxed">{error}</p>
        <p className="mt-4 text-xs text-rose-300/50">Ensure the FastAPI backend is running.</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="w-80 p-6 bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-2xl border border-slate-700/50 rounded-lg">
        <h2 className="text-xl font-bold border-b border-slate-700/50 pb-3 bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400">Hygiene Scanner</h2>
        <p className="mt-6 text-slate-400 text-sm leading-relaxed text-center">No active restaurant data identified on this page.</p>
        <div className="mt-8 flex justify-center opacity-30">
          <svg className="w-16 h-16 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>
    );
  }

  const score = parseFloat(data.health.rating);
  const isGood = score >= 4.0;
  const isAverage = score >= 3.0 && score < 4.0;
  const isSimulated = data.data_source === 'simulated';

  const scoreColor = isGood ? 'text-emerald-400' : isAverage ? 'text-amber-400' : 'text-rose-400';
  const scoreBg = isGood ? 'bg-emerald-500/10 border-emerald-500/20' : isAverage ? 'bg-amber-500/10 border-amber-500/20' : 'bg-rose-500/10 border-rose-500/20';
  const glowEffect = isGood ? 'shadow-[0_0_20px_rgba(52,211,153,0.15)]' : isAverage ? 'shadow-[0_0_20px_rgba(251,191,36,0.15)]' : 'shadow-[0_0_20px_rgba(244,63,94,0.15)]';

  return (
    <div className="w-80 p-5 bg-gradient-to-br from-slate-900 to-slate-950 text-white shadow-2xl relative overflow-hidden font-sans">
      <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${isGood ? 'from-emerald-400 to-teal-500' : isAverage ? 'from-amber-400 to-orange-500' : 'from-rose-400 to-red-500'}`}></div>
      <div className={`absolute -top-20 -right-20 w-40 h-40 rounded-full blur-[60px] opacity-20 ${isGood ? 'bg-emerald-500' : isAverage ? 'bg-amber-500' : 'bg-rose-500'} pointer-events-none`}></div>

      <header className="flex justify-between items-center pb-4 mb-4 border-b border-slate-800/60 relative z-10">
        <h2 className="text-lg font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">Technical Audit</h2>
        <span className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-md ${data.health.status === 'Active' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}`}>
          {data.health.status}
        </span>
      </header>

      {isSimulated && (
        <div className="mb-4 -mt-1 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-300/80 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-1 relative z-10">
          <span className="flex h-1.5 w-1.5 rounded-full bg-amber-400"></span>
          Demo data — not a real hygiene rating
        </div>
      )}

      <section className="space-y-4 relative z-10">
        <div className="group">
          <label className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-1 block group-hover:text-slate-400 transition-colors">FSSAI Identifier</label>
          <div className="bg-slate-800/40 p-2.5 rounded-md border border-slate-700/50 font-mono text-sm tracking-widest text-slate-200">
            {data.health.license_no}
          </div>
        </div>

        <div className={`p-4 rounded-xl border backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] cursor-default ${scoreBg} ${glowEffect}`}>
          <label className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2 block opacity-80">Hygiene Score</label>
          <div className="flex items-baseline gap-2">
            <span className={`text-4xl font-black tracking-tighter ${scoreColor} drop-shadow-md`}>{data.health.rating}</span>
            <span className="text-slate-400 text-sm font-medium">/ 5.0</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-1000 ease-out ${isGood ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : isAverage ? 'bg-gradient-to-r from-amber-500 to-orange-400' : 'bg-gradient-to-r from-rose-500 to-red-500'}`}
              style={{ width: `${(score / 5) * 100}%` }}
            ></div>
          </div>
        </div>

        <div className="p-3 bg-slate-800/30 rounded-lg border border-slate-700/30">
          <label className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold block mb-2">Sentiment Analysis</label>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-200">{data.reviews.sentiment}</span>
              <span className={`flex h-2 w-2 rounded-full ${data.reviews.sentiment === 'Positive' ? 'bg-emerald-500' : data.reviews.sentiment === 'Mixed' ? 'bg-amber-500' : 'bg-rose-500'}`}></span>
            </div>
            <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded-md">{data.reviews.review_count} samples</span>
          </div>
          <p className="text-[9px] text-slate-500 mt-2 uppercase tracking-wider flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Source: {data.reviews.platform}
          </p>
        </div>
      </section>

      <footer className="mt-5 pt-4 border-t border-slate-800/60 text-center relative z-10">
        <button
          onClick={() => window.open('https://foscos.fssai.gov.in/')}
          className="group relative inline-flex items-center justify-center px-4 py-1.5 text-[11px] font-medium text-white transition-all duration-200 bg-slate-800 border border-slate-700 rounded-full hover:bg-slate-700 hover:border-slate-600 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 focus:ring-slate-700"
        >
          Verify via FoSCoS Portal
          <svg className="w-3 h-3 ml-1.5 text-slate-400 group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </button>
      </footer>
    </div>
  );
};

export default App;
```

- [ ] **Step 4: Run to verify pass**

Run: `pnpm test App`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add health.ai/kitchen-health-ext/src/App.tsx health.ai/kitchen-health-ext/test/App.test.tsx
git commit -m "feat(ext): tab-scoped popup with live updates and demo-data badge"
```

---

### Task 12: Delete duplicate root manifest

**Files:**
- Delete: `health.ai/kitchen-health-ext/manifest.json`

- [ ] **Step 1: Confirm public/manifest.json is the one that ships**

Run: `pnpm build && test -f dist/manifest.json && echo "manifest in dist OK"`
Expected: `manifest in dist OK` (Vite copies `public/manifest.json` into `dist/`).

- [ ] **Step 2: Delete the unused root manifest**

Run: `git rm health.ai/kitchen-health-ext/manifest.json`
Expected: `rm 'health.ai/kitchen-health-ext/manifest.json'`.

- [ ] **Step 3: Commit**

```bash
git commit -m "chore(ext): remove duplicate root manifest; public/ is source of truth"
```

---

### Task 13: Extension verification gate

- [ ] **Step 1: Full extension test suite**

Run (from `health.ai/kitchen-health-ext/`): `pnpm test`
Expected: all suites pass (fssai 6, App 5).

- [ ] **Step 2: Production build**

Run: `pnpm build`
Expected: `tsc -b` clean, Vite build succeeds.

- [ ] **Step 3: Verify the build output is loadable as an unpacked extension**

Run:
```bash
test -f dist/manifest.json && test -f dist/src/background.js && test -f dist/src/content.js && test -f dist/index.html && echo "DIST OK"
```
Expected: `DIST OK`.

- [ ] **Step 4: No commit (verification only).** Fix in the relevant task if anything failed.

---

## Final Self-Review Checklist (run before declaring done)

- [ ] Backend: `pytest -v` → 12 passed.
- [ ] Backend: `uvicorn main:app` boots; `/health`, `/check/<14 digits>`, `/check/bad` behave per Task 6.
- [ ] Extension: `pnpm test` → 11 passed; `pnpm build` clean; `dist/` complete per Task 13.
- [ ] No `__pycache__` tracked in git (`git ls-files | grep pyc` returns nothing).
- [ ] Only one manifest tracked (`git ls-files | grep manifest.json` → just `public/manifest.json`).
- [ ] Use superpowers:verification-before-completion before claiming completion.
```
