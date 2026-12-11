import type { QueryResult } from './types'

export type ChartType = 'area' | 'column' | 'bar' | 'stacked'

/** How tall a chart wants to be for this result: bars grow with their count. */
export function chartHeight(type: ChartType, result: QueryResult) {
  if (type !== 'bar') return 260
  const key = result.columns.find((c) => c.role === 'dimension')?.key || ''
  const n = new Set(result.rows.map((r) => r[key])).size
  return Math.max(140, Math.min(560, n * 30 + 16))
}
