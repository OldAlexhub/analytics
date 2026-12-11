import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import { downloadBlob, downloadUrl, fileName } from '../lib/download'
import { Icon } from './Icon'
import { toast } from '../lib/stores'
import type { Cell, QueryResult, ResultColumn } from '../lib/types'
import { bucketText, formatNumber, formatShort } from '../lib/format'
import { useTheme } from '../lib/prefs'
import { chartHeight } from '../lib/chart'
import type { ChartType } from '../lib/chart'

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer, SVGRenderer])


// ─── Color follows the entity, never its rank ───
// Each chart scope remembers which slot a name got, so filtering a chart never
// repaints the survivors. Eight fixed slots, in the validated order; anything
// past seven named series folds into "Other" (neutral gray).
const registry = new Map<string, Map<string, number>>()
function assignSlots(scope: string, names: string[]): Map<string, number> {
  let known = registry.get(scope)
  if (!known) { known = new Map(); registry.set(scope, known) }
  const out = new Map<string, number>()
  const taken = new Set<number>()
  for (const name of names) {
    const slot = known.get(name)
    if (slot !== undefined && !taken.has(slot)) { out.set(name, slot); taken.add(slot) }
  }
  for (const name of names) {
    if (out.has(name)) continue
    const usedEver = new Set(known.values())
    let slot = [...Array(8).keys()].find((s) => !taken.has(s) && !usedEver.has(s))
    if (slot === undefined) slot = [...Array(8).keys()].find((s) => !taken.has(s)) ?? 0
    out.set(name, slot); taken.add(slot); known.set(name, slot)
  }
  return out
}

function css(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

function categoryLabel(value: Cell, column: ResultColumn, short: boolean) {
  if (value === null || value === undefined || value === '') return 'Not set'
  if (column.bucket) return bucketText(value, column.bucket, short)
  if (column.kind === 'boolean' || typeof value === 'boolean') return value === true || value === 1 ? 'Yes' : 'No'
  return String(value)
}

export interface ChartProps {
  type: ChartType
  result: QueryResult
  scope: string
  height?: number
  title?: string
  onPick?: (value: Cell) => void
}

export function Chart({ type, result, scope, height, title, onPick }: ChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.EChartsType | null>(null)
  const pick = useRef<((index: number) => void) | null>(null)
  const { theme } = useTheme()

  useEffect(() => {
    if (!box.current) return
    const instance = echarts.init(box.current, undefined, { renderer: 'canvas' })
    chart.current = instance
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(box.current)
    instance.on('click', (p) => {
      const params = p as { dataIndex?: number }
      if (typeof params.dataIndex === 'number') pick.current?.(params.dataIndex)
    })
    return () => { observer.disconnect(); instance.dispose(); chart.current = null }
  }, [])

  useEffect(() => {
    const instance = chart.current
    if (!instance) return
    const built = buildOption(type, result, scope)
    pick.current = onPick ? (index) => onPick(built.raw[index]) : null
    instance.setOption(built.option, { notMerge: true })
    instance.getZr().setCursorStyle(onPick ? 'pointer' : 'default')
  }, [type, result, scope, theme, onPick])

  const exportImage = (format: 'png' | 'svg') => {
    if (!chart.current) return
    try {
      if (format === 'png') downloadUrl(chart.current.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: css('--surface') }), `${fileName(title || 'Chart')}.png`)
      else {
        const svg = echarts.init(null, undefined, { renderer: 'svg', ssr: true, width: chart.current.getWidth(), height: chart.current.getHeight() })
        try {
          svg.setOption({ ...buildOption(type, result, scope).option, animation: false, backgroundColor: css('--surface') })
          downloadBlob(new Blob([svg.renderToSVGString()], { type: 'image/svg+xml' }), `${fileName(title || 'Chart')}.svg`)
        } finally { svg.dispose() }
      }
    } catch { toast('The image could not be downloaded. Try again once the chart has loaded.') }
  }
  return <div>
    <div ref={box} className="chart-box" style={{ height: height ?? chartHeight(type, result) }} role="img" aria-label={title || 'Chart'} />
    <div className="chart-downloads"><span>Save chart image</span><button className="btn btn-ghost btn-sm" onClick={() => exportImage('png')}><Icon name="download" size={13} />PNG</button><button className="btn btn-ghost btn-sm" onClick={() => exportImage('svg')}>SVG</button></div>
  </div>
}

function buildOption(requested: ChartType, result: QueryResult, scope: string): { option: echarts.EChartsCoreOption; raw: Cell[] } {
  const ink = { text: css('--text'), text2: css('--text-2'), grid: css('--grid'), axis: css('--axis'), surface: css('--surface'), line: css('--line'), other: css('--s-other') }
  const palette = Array.from({ length: 8 }, (_, i) => css(`--s${i + 1}`))
  const font = getComputedStyle(document.body).fontFamily
  const dims = result.columns.filter((c) => c.role === 'dimension')
  const measures = result.columns.filter((c) => c.role === 'measure')
  const dim = dims[0]
  const measure = measures[0]
  if (!dim || !measure) return { option: {}, raw: [] }

  const isTime = Boolean(dim.bucket && dim.bucket !== 'dayOfWeek' && dim.bucket !== 'hour')
  let rows = result.rows
  if (dim.bucket) rows = [...rows].sort((a, b) => String(a[dim.key] ?? '').localeCompare(String(b[dim.key] ?? ''), undefined, { numeric: true }))
  const distinctX = [...new Set(rows.map((r) => r[dim.key]))]
  let type: ChartType = requested
  if (type === 'bar' && measures.length > 1) type = 'column'
  if (dims.length >= 2) type = 'stacked'
  else if (type === 'stacked') type = isTime ? 'column' : 'bar'
  if (type === 'area' && distinctX.length <= 2) type = 'column'

  const fmtFull = (v: unknown, col: ResultColumn = measure) => formatNumber(v as Cell, col.format)
  const fmtShort = (v: unknown, col: ResultColumn = measure) => formatShort(v as Cell, col.format)
  const tooltipBase = {
    backgroundColor: ink.surface, borderColor: ink.line, borderWidth: 1, padding: [8, 12],
    textStyle: { color: ink.text, fontSize: 12, fontFamily: font },
    extraCssText: 'border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.14);',
    confine: true,
  }
  const key = (color: string) => `<span style="display:inline-block;width:12px;height:2px;border-radius:1px;background:${color}"></span>`
  const axisLabel = { color: ink.text2, fontSize: 11.5, fontFamily: font }

  // ── Horizontal bars: ranked categories ──
  if (type === 'bar') {
    const ordered = [...rows].reverse() // ECharts draws the first category at the bottom
    const raw = ordered.map((r) => r[dim.key])
    const labels = raw.map((v) => categoryLabel(v, dim, false))
    const series = measures.slice(0, 1).map((m) => ({
      type: 'bar', name: m.label,
      data: ordered.map((r) => r[m.key]),
      barMaxWidth: 24, barCategoryGap: '32%',
      itemStyle: { color: palette[0], borderRadius: [0, 4, 4, 0] },
      emphasis: { itemStyle: { color: palette[0], opacity: 0.85 } },
      label: { show: true, position: 'right', color: ink.text2, fontSize: 11.5, fontFamily: font, formatter: (p: { value: unknown }) => fmtShort(p.value, m) },
    }))
    return {
      raw,
      option: {
        animationDuration: 350,
        grid: { left: 4, right: 64, top: 4, bottom: 4, containLabel: true },
        xAxis: { type: 'value', show: false },
        yAxis: { type: 'category', data: labels, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { ...axisLabel, color: ink.text, width: 170, overflow: 'truncate' } },
        tooltip: {
          ...tooltipBase, trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
          formatter: (ps: { dataIndex: number; value: unknown; color: string; seriesName: string }[]) => {
            const p = ps[0]
            return `<div style="color:${ink.text2};margin-bottom:4px">${escapeHtml(labels[p.dataIndex])}</div><div style="display:flex;align-items:center;gap:8px">${key(p.color)}<b style="font-weight:650">${fmtFull(p.value)}</b><span style="color:${ink.text2}">${escapeHtml(p.seriesName)}</span></div>`
          },
        },
        series,
      },
    }
  }

  // ── Stacked columns: a second dimension split into colored parts ──
  if (type === 'stacked') {
    const split = dims[1]
    const xValues = distinctX
    const totals = new Map<string, number>()
    for (const r of rows) {
      const name = categoryLabel(r[split.key], split, false)
      totals.set(name, (totals.get(name) || 0) + (Number(r[measure.key]) || 0))
    }
    const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
    const named = ranked.length > 8 ? ranked.slice(0, 7) : ranked
    const hasOther = ranked.length > named.length
    const slots = assignSlots(`${scope}:${split.key}`, [...named].sort())
    const xIndex = new Map(xValues.map((v, i) => [String(v), i]))
    const grid = new Map<string, number[]>()
    for (const name of [...named, ...(hasOther ? ['Other'] : [])]) grid.set(name, xValues.map(() => 0))
    for (const r of rows) {
      const name = categoryLabel(r[split.key], split, false)
      const bucket = named.includes(name) ? name : 'Other'
      const i = xIndex.get(String(r[dim.key]))
      if (i !== undefined) grid.get(bucket)![i] += Number(r[measure.key]) || 0
    }
    const seriesNames = [...grid.keys()]
    const labels = xValues.map((v) => categoryLabel(v, dim, true))
    const full = xValues.map((v) => categoryLabel(v, dim, false))
    const series = seriesNames.map((name, i) => ({
      type: 'bar', name, stack: 'total', data: grid.get(name),
      barMaxWidth: 24,
      itemStyle: {
        color: name === 'Other' ? ink.other : palette[slots.get(name) ?? 0],
        borderColor: ink.surface, borderWidth: 1, // the 2px surface gap between parts
        borderRadius: i === seriesNames.length - 1 ? [4, 4, 0, 0] : 0,
      },
      emphasis: { focus: 'series' },
    }))
    return {
      raw: xValues,
      option: {
        animationDuration: 350,
        legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, itemGap: 14, textStyle: { color: ink.text2, fontSize: 12, fontFamily: font }, type: 'scroll', pageIconColor: ink.text2, pageTextStyle: { color: ink.text2 } },
        grid: { left: 4, right: 12, top: 36, bottom: 4, containLabel: true },
        xAxis: { type: 'category', data: labels, axisLine: { lineStyle: { color: ink.axis } }, axisTick: { show: false }, axisLabel: { ...axisLabel, hideOverlap: true } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: ink.grid, width: 1 } }, axisLabel: { ...axisLabel, formatter: (v: number) => fmtShort(v) } },
        tooltip: {
          ...tooltipBase, trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
          formatter: (ps: { dataIndex: number; value: number; color: string; seriesName: string }[]) => {
            const items = ps.filter((p) => p.value).sort((a, b) => b.value - a.value)
            const total = items.reduce((s, p) => s + p.value, 0)
            return `<div style="color:${ink.text2};margin-bottom:4px">${escapeHtml(full[ps[0]?.dataIndex ?? 0])} · <b style="color:${ink.text};font-weight:650">${fmtFull(total)}</b> total</div>` +
              items.slice(0, 12).map((p) => `<div style="display:flex;align-items:center;gap:8px;margin-top:3px">${key(p.color)}<b style="font-weight:650">${fmtFull(p.value)}</b><span style="color:${ink.text2}">${escapeHtml(p.seriesName)}</span></div>`).join('')
          },
        },
        series,
      },
    }
  }

  // ── Columns and areas over a category or time axis ──
  const raw = rows.map((r) => r[dim.key])
  const labels = raw.map((v) => categoryLabel(v, dim, true))
  const full = raw.map((v) => categoryLabel(v, dim, false))
  const shown = measures.slice(0, 4)
  const slots = assignSlots(`${scope}:measures`, shown.map((m) => m.label))
  const series = shown.map((m) => {
    const color = palette[slots.get(m.label) ?? 0]
    const data = rows.map((r) => r[m.key])
    if (type === 'area') {
      return {
        type: 'line', name: m.label, data, smooth: false,
        symbol: 'circle', symbolSize: 8, showSymbol: data.length === 1,
        lineStyle: { width: 2, color, cap: 'round', join: 'round' },
        itemStyle: { color, borderColor: ink.surface, borderWidth: 2 },
        areaStyle: shown.length === 1 ? { color, opacity: 0.1 } : undefined,
        emphasis: { scale: false },
        endLabel: shown.length === 1 ? { show: true, color: ink.text, fontWeight: 600, fontSize: 11.5, fontFamily: font, formatter: (p: { value: unknown }) => fmtShort(p.value, m) } : undefined,
      }
    }
    return {
      type: 'bar', name: m.label, data, barMaxWidth: 24,
      itemStyle: { color, borderRadius: [4, 4, 0, 0] },
      emphasis: { itemStyle: { color, opacity: 0.85 } },
    }
  })
  return {
    raw,
    option: {
      animationDuration: 350,
      legend: shown.length > 1 ? { top: 0, left: 0, icon: type === 'area' ? 'path://M0,4h16v2H0z' : 'roundRect', itemWidth: 12, itemHeight: 8, textStyle: { color: ink.text2, fontSize: 12, fontFamily: font } } : undefined,
      grid: { left: 4, right: type === 'area' ? 52 : 12, top: shown.length > 1 ? 34 : 12, bottom: 4, containLabel: true },
      xAxis: { type: 'category', data: labels, boundaryGap: type !== 'area', axisLine: { lineStyle: { color: ink.axis } }, axisTick: { show: false }, axisLabel: { ...axisLabel, hideOverlap: true } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: ink.grid, width: 1 } }, axisLabel: { ...axisLabel, formatter: (v: number) => fmtShort(v) } },
      tooltip: {
        ...tooltipBase, trigger: 'axis',
        axisPointer: type === 'area' ? { type: 'line', lineStyle: { color: ink.axis, width: 1 } } : { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
        formatter: (ps: { dataIndex: number; value: unknown; color: string; seriesName: string; seriesIndex: number }[]) =>
          `<div style="color:${ink.text2};margin-bottom:4px">${escapeHtml(full[ps[0]?.dataIndex ?? 0])}</div>` +
          ps.map((p) => `<div style="display:flex;align-items:center;gap:8px;margin-top:3px">${key(p.color)}<b style="font-weight:650">${fmtFull(p.value, shown[p.seriesIndex])}</b><span style="color:${ink.text2}">${escapeHtml(p.seriesName)}</span></div>`).join(''),
      },
      series,
    },
  }
}


