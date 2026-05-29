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
