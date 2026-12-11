import type { QueryResult } from './types'

export const fileName = (title: string) => title.replace(/[^a-z0-9 _-]/gi, '').trim().slice(0, 100) || 'compass-export'

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  downloadUrl(url, name)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function downloadUrl(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
}

export function downloadJson(value: unknown, title: string) {
  downloadBlob(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), `${fileName(title)}.json`)
}

export function downloadResult(result: QueryResult, title: string) {
  const escape = (value: unknown) => {
    let text = value == null ? '' : String(value)
    if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return `"${text.replace(/"/g, '""')}"`
  }
  const rows = [result.columns.map((c) => escape(c.label)), ...result.rows.map((r) => result.columns.map((c) => escape(r[c.key])))]
  downloadBlob(new Blob(['\uFEFF', rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${fileName(title)}.csv`)
}

export async function copyText(value: string) {
  try { await navigator.clipboard.writeText(value); return true } catch { return false }
}
