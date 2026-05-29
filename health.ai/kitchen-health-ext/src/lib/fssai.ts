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
      idx = lower.indexOf(kw, idx + kw.length)
    }
  }
  return null
}
