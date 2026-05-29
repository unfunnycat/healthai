/**
 * Integration test: content-script → background service worker → popup seam.
 *
 * This test drives the full hop:
 *   scanAndReport() (content) → handleMessage() (background) → chrome.storage → App (popup)
 *
 * The chrome harness built here wires runtime.sendMessage() directly into the
 * imported handleMessage(), so the test exercises the real logic without
 * running in a browser extension environment.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from '../src/App'

// --------------------------------------------------------------------------
// Integration chrome harness
// --------------------------------------------------------------------------

interface ChromeHarnessOptions {
  activeTabId: number
  senderTabId: number
}

function buildChromeHarness(opts: ChromeHarnessOptions) {
  // We import handleMessage lazily inside each test so we always get the
  // current module state. The harness factory must be called after the
  // dynamic import resolves.
  const store: Record<string, unknown> = {}
  const storageListeners: Array<
    (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void
  > = []

  const chrome = {
    runtime: {
      sendMessage: vi.fn(),   // filled in after handleMessage is imported
      lastError: undefined as { message: string } | undefined,
    },
    storage: {
      local: {
        get: vi.fn((keys: string[], cb: (items: Record<string, unknown>) => void) => {
          const out: Record<string, unknown> = {}
          for (const k of keys) if (k in store) out[k] = store[k]
          cb(out)
        }),
        set: vi.fn((items: Record<string, unknown>, cb?: () => void) => {
          // Write to store, then emit onChanged so the popup live-updates.
          for (const [k, v] of Object.entries(items)) {
            const oldValue = store[k]
            store[k] = v
            const change: Record<string, { oldValue?: unknown; newValue?: unknown }> = {
              [k]: { oldValue, newValue: v },
            }
            for (const fn of [...storageListeners]) fn(change, 'local')
          }
          cb?.()
        }),
        remove: vi.fn((keys: string | string[]) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) delete store[k]
        }),
      },
      onChanged: {
        addListener: vi.fn((fn: (typeof storageListeners)[number]) => {
          storageListeners.push(fn)
        }),
        removeListener: vi.fn((fn: (typeof storageListeners)[number]) => {
          const i = storageListeners.indexOf(fn)
          if (i >= 0) storageListeners.splice(i, 1)
        }),
      },
    },
    tabs: {
      query: vi.fn(
        (_q: unknown, cb: (tabs: Array<{ id?: number }>) => void) =>
          cb([{ id: opts.activeTabId }])
      ),
    },
  }

  // Wire sendMessage → handleMessage once we have a handle to handleMessage.
  const wireSendMessage = (
    handleMessage: (
      request: unknown,
      sender: { tab?: { id?: number } },
      sendResponse: (r: unknown) => void
    ) => boolean | undefined
  ) => {
    chrome.runtime.sendMessage.mockImplementation(
      (msg: unknown, cb?: (r: unknown) => void) => {
        // Route through the real handler with the senderTabId as context.
        handleMessage(msg, { tab: { id: opts.senderTabId } }, (response: unknown) => {
          cb?.(response)
        })
      }
    )
  }

  ;(globalThis as unknown as { chrome: typeof chrome }).chrome = chrome
  return { chrome, store, wireSendMessage }
}

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

const sampleBackendResponse = {
  health: { license_no: '12345678901234', status: 'Active', rating: '4.3' },
  reviews: { sentiment: 'Positive', review_count: 312, platform: 'Aggregated (Reddit, Google)' },
  data_source: 'simulated',
}

function stubBodyText(text: string) {
  Object.defineProperty(document.body, 'innerText', {
    value: text,
    configurable: true,
    writable: true,
  })
}

// --------------------------------------------------------------------------
// Cleanup
// --------------------------------------------------------------------------

afterEach(() => {
  delete (globalThis as unknown as { chrome?: unknown }).chrome
  delete (globalThis as unknown as { fetch?: unknown }).fetch
  // Reset innerText stub
  Object.defineProperty(document.body, 'innerText', {
    value: '',
    configurable: true,
    writable: true,
  })
})

// --------------------------------------------------------------------------
// Tests
// --------------------------------------------------------------------------

describe('messaging integration: content → background → popup seam', () => {
  it('(a) full happy seam: FSSAI found → fetch ok → popup renders card', async () => {
    // Page contains a real FSSAI license adjacent to the keyword.
    stubBodyText('FSSAI License No. 12345678901234')

    // Fetch resolves successfully with backend contract.
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(sampleBackendResponse),
    })
    ;(globalThis as unknown as { fetch: typeof mockFetch }).fetch = mockFetch

    const { handleMessage } = await import('../src/lib/messaging.js')
    const { wireSendMessage } = buildChromeHarness({ activeTabId: 7, senderTabId: 7 })
    wireSendMessage(handleMessage)

    const { scanAndReport } = await import('../src/lib/scan.js')
    const licenseNo = scanAndReport()
    expect(licenseNo).toBe('12345678901234')

    // Allow all async work (fetch + storage.set) to settle.
    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('http://127.0.0.1:8000/check/12345678901234')
    })

    // Popup should render the data card.
    render(<App />)
    expect(await screen.findByText('12345678901234')).toBeInTheDocument()
    expect(await screen.findByText('4.3')).toBeInTheDocument()
    expect(await screen.findByText(/demo data/i)).toBeInTheDocument()
  })

  it('(b) no FSSAI on page → no dispatch → popup shows empty state', async () => {
    // 14-digit number present but no fssai/license keyword → extractFssai returns null.
    stubBodyText('Order 12345678901234 placed for delivery')

    const mockFetch = vi.fn()
    ;(globalThis as unknown as { fetch: typeof mockFetch }).fetch = mockFetch

    const { handleMessage } = await import('../src/lib/messaging.js')
    const { chrome, wireSendMessage } = buildChromeHarness({ activeTabId: 7, senderTabId: 7 })
    wireSendMessage(handleMessage)

    const { scanAndReport } = await import('../src/lib/scan.js')
    const result = scanAndReport()

    expect(result).toBeNull()
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled()

    render(<App />)
    expect(await screen.findByText(/no active restaurant data/i)).toBeInTheDocument()
  })

  it('(c) backend unreachable → error stored → popup shows error state', async () => {
    stubBodyText('FSSAI License No. 12345678901234')

    // Fetch rejects (network failure).
    const mockFetch = vi.fn().mockRejectedValue(new Error('fetch failed'))
    ;(globalThis as unknown as { fetch: typeof mockFetch }).fetch = mockFetch

    const { handleMessage } = await import('../src/lib/messaging.js')
    const { wireSendMessage } = buildChromeHarness({ activeTabId: 7, senderTabId: 7 })
    wireSendMessage(handleMessage)

    const { scanAndReport } = await import('../src/lib/scan.js')
    scanAndReport()

    // Wait for the rejected fetch to be caught and stored.
    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('http://127.0.0.1:8000/check/12345678901234')
    })

    render(<App />)
    expect(await screen.findByText(/connection failed/i)).toBeInTheDocument()
  })
})
