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
        remove: vi.fn((keys: string | string[]) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) delete store[k]
        }),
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
