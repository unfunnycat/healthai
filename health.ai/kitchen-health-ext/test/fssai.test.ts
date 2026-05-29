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

  it('ignores a 14-digit number that precedes the keyword', () => {
    expect(extractFssai('12345678901234 is the FSSAI license')).toBeNull()
  })
})
