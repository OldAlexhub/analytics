import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, decodeSpec, encodeSpec, useApi, useQuery, useResource } from '../lib/api'
import type { Agg, Bucket, ColumnRole, Filter, FilterOp, GroupBy, Measure, QuerySpec, TableDetail, TableLite, TileType } from '../lib/types'
import { formatNumber } from '../lib/format'
import { Icon } from '../components/Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { ResultView, TileMenu } from '../components/Tile'
import { SelectFilter } from '../components/Filters'
import { fromToken, NULL_TOKEN } from '../lib/filters'
import { Empty, ErrorNote, LayerBadge, Popover, Skeleton, Spinner } from '../components/ui'
import { toast } from '../lib/stores'
import { copyText } from '../lib/download'
import { FreshLine } from '../components/ui'
import { SourceScopeNote } from '../components/SourceScopeNote'

interface Field { ref: string; label: string; group: string; role: ColumnRole; family: string; table: string; column: string }

const AGGS: { id: Agg; label: string }[] = [
  { id: 'count', label: 'Count of rows' },
  { id: 'countDistinct', label: 'Count of different' },
  { id: 'sum', label: 'Total of' },
  { id: 'avg', label: 'Average of' },
  { id: 'min', label: 'Lowest' },
  { id: 'max', label: 'Highest' },
]
const BUCKETS: { id: Bucket; label: string }[] = [
  { id: 'day', label: 'by day' }, { id: 'week', label: 'by week' }, { id: 'month', label: 'by month' },
  { id: 'quarter', label: 'by quarter' }, { id: 'year', label: 'by year' }, { id: 'dayOfWeek', label: 'by weekday' }, { id: 'hour', label: 'by hour' },
]
const CHARTS: { id: TileType | 'auto'; label: string; icon: string }[] = [
  { id: 'auto', label: 'Auto', icon: 'wand' }, { id: 'kpi', label: 'Number', icon: 'hash' }, { id: 'bar', label: 'Bars', icon: 'bars' },
  { id: 'column', label: 'Columns', icon: 'chart' }, { id: 'area', label: 'Trend', icon: 'area' }, { id: 'stacked', label: 'Stacked', icon: 'layers' }, { id: 'table', label: 'Table', icon: 'table' },
]

function opsFor(field?: Field): { id: FilterOp; label: string }[] {
  if (!field) return [{ id: 'eq', label: 'is' }]
  if (field.role === 'flag' || field.family === 'boolean') return [{ id: 'isTrue', label: 'is yes' }, { id: 'isFalse', label: 'is no' }, { id: 'isNull', label: 'is empty' }]
  if (field.role === 'date') return [{ id: 'dateRange', label: 'is between' }, { id: 'lastNDays', label: 'in the last N days' }, { id: 'isNull', label: 'is empty' }, { id: 'notNull', label: 'has a value' }]
  if (field.role === 'measure' || field.family === 'number') return [{ id: 'eq', label: '=' }, { id: 'neq', label: '≠' }, { id: 'gt', label: '>' }, { id: 'gte', label: '≥' }, { id: 'lt', label: '<' }, { id: 'lte', label: '≤' }, { id: 'between', label: 'between' }, { id: 'isNull', label: 'is empty' }, { id: 'notNull', label: 'has a value' }]
  return [{ id: 'in', label: 'is any of' }, { id: 'notIn', label: 'is none of' }, { id: 'contains', label: 'contains' }, { id: 'notContains', label: 'does not contain' }, { id: 'startsWith', label: 'starts with' }, { id: 'isEmpty', label: 'is empty' }, { id: 'notEmpty', label: 'has a value' }]
}
const NO_VALUE = new Set<FilterOp>(['isNull', 'notNull', 'isEmpty', 'notEmpty', 'isTrue', 'isFalse'])

function autoChart(spec: QuerySpec): TileType {
  const groups = spec.groupBy || []
  if (!spec.measures?.length) return 'table'
  if (!groups.length) return 'kpi'
  if (groups.length >= 2) return groups.some((g) => g.bucket) ? 'stacked' : 'table'
  const b = groups[0].bucket
  if (b) return b === 'hour' || b === 'dayOfWeek' ? 'column' : 'area'
  return (spec.measures?.length || 0) > 1 ? 'column' : 'bar'
}

export default function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const urlSpec = params.get('q')
  const [spec, setSpec] = useState<QuerySpec | null>(() => decodeSpec(urlSpec))
  const [chart, setChart] = useState<TileType | 'auto'>(() => (params.get('chart') as TileType) || 'auto')
  const [debounced, setDebounced] = useState<QuerySpec | null>(spec)
  const [asTable, setAsTable] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const lastWritten = useRef(urlSpec)

  useEffect(() => { document.title = 'Analytics · Compass Analytics' }, [])
  // A link opened while already here ("Open in Explore") replaces the definition.
  useEffect(() => {
    if (urlSpec !== lastWritten.current) { lastWritten.current = urlSpec; const next = decodeSpec(urlSpec); setSpec(next); setDebounced(next); setChart((params.get('chart') as TileType) || 'auto') }
  }, [urlSpec, params])
  // Edits settle for a moment before the query runs and the link updates.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(spec)
      const q = spec ? encodeSpec(spec) : null
      lastWritten.current = q
      setParams(q ? { q, ...(chart !== 'auto' ? { chart } : {}) } : {}, { replace: true })
    }, 450)
    return () => clearTimeout(t)
  }, [spec, chart, setParams])

  const tableIds = spec ? [spec.table, ...(spec.joins || []).map((j) => j.table)] : []
  const details = useResource<TableDetail[]>(
    tableIds.length ? `details:${tableIds.join('|')}` : null,
    () => Promise.all(tableIds.map((id) => api<TableDetail>(`/tables/${encodeURIComponent(id)}`))),
    { maxAgeMs: 10 * 60_000 },
  )
  const fields: Field[] = (details.data || []).flatMap((d, i) => d.columns.filter((c) => !c.system).map((c) => ({
    ref: `t${i}.${c.name}`, label: i ? `${d.label} › ${c.label}` : c.label, group: i ? `${d.label} (joined)` : d.label,
    role: c.role, family: c.family, table: d.id, column: c.name,
  })))
  const fieldOf = (ref?: string) => fields.find((f) => f.ref === ref)
  const main = details.data?.[0]

  const pickTable = async (id: string) => {
    try {
      const d = await api<TableDetail>(`/tables/${encodeURIComponent(id)}`)
      setSpec({ table: id, ...(d.versionKeys && d.ingestionColumn ? { latest: { keys: d.versionKeys, orderBy: d.ingestionColumn } } : {}), measures: [{ agg: 'count' }], groupBy: [], filters: [], limit: 50 })
      setChart('auto')
    } catch (e) { toast((e as Error).message) }
  }

  const incomplete = !!debounced && ((debounced.measures || []).some((m) => m.agg !== 'count' && !m.field) || (debounced.filters || []).some((f) => !NO_VALUE.has(f.op) && (f.value == null || f.value === '' || (Array.isArray(f.value) && (!f.value.length || (['between', 'dateRange'].includes(f.op) && f.value.every((v) => v == null || v === '')))))))
  const pending = JSON.stringify(spec) !== JSON.stringify(debounced)
  const query = useQuery(incomplete ? null : debounced, { keepPrevious: false })
  const type = chart === 'auto' ? autoChart(debounced || { table: '' }) : chart
  const summarize = Boolean(spec?.measures?.length)
  const update = (patch: Partial<QuerySpec>) => setSpec((s) => (s ? { ...s, ...patch } : s))
  const dimension = fields.find((f) => f.role === 'dimension')
  const date = fields.find((f) => f.ref === `t0.${main?.primaryDate}` && f.role === 'date')
  const summary = !spec ? '' : !summarize ? `Records from ${main?.label || 'your source'}` : `${(spec.measures || []).map((m) => `${AGGS.find((a) => a.id === m.agg)?.label || m.agg}${m.field ? ` ${fieldOf(m.field)?.label || m.field}` : ''}`).join(' and ')}${spec.groupBy?.length ? ` by ${spec.groupBy.map((g) => `${fieldOf(g.field)?.label || g.field}${g.bucket ? ` (${g.bucket})` : ''}`).join(' and ')}` : ''}`

  return (
    <div className="page" style={{ maxWidth: 1600 }}>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <div>
          <div className="eyebrow">Make the data your own</div>
          <h1>Analytics</h1>
          <p>Choose a source, decide what you want to see, then save or download your view. No formulas required.</p>
        </div>
        {spec ? <button className="btn" onClick={() => { setSpec(null); setDebounced(null); setChart('auto'); setAsTable(false) }}><Icon name="plus" size={15} />Start a new view</button> : null}
      </div>
      <ol className="builder-steps"><li className={!spec ? 'current' : ''}><b>1</b>Choose your data</li><li className={spec ? 'current' : ''}><b>2</b>Explore your question</li><li><b>3</b>Save or download</li></ol>
      {!spec ? <StartPicker onPick={pickTable} /> : (
        <div className="explore">
          <aside className="card builder" aria-label="Build your view">
            <div>
              <h4>1. Your data source</h4>
              <TablePicker label={main?.label || spec.table} onPick={pickTable} />
              {main ? <div style={{ marginTop: 8 }}><LayerBadge layer={main.layer} dataLayer={main.dataLayer} /><div className="tiny muted">Layer inferred from naming; check source details.</div></div> : null}
              {main?.versionKeys ? (
                <label className="check small" style={{ marginTop: 8 }}>
                  <input type="checkbox" checked={Boolean(spec.latest)} onChange={(e) => update({ latest: e.target.checked && main.ingestionColumn ? { keys: main.versionKeys!, orderBy: main.ingestionColumn } : undefined })} />
                  Newest version of each record only
                </label>
              ) : null}
            </div>

            {advanced ? <Joins spec={spec} main={main} details={details.data} onChange={(joins) => update({ joins: joins.length ? joins : undefined, measures: [{ agg: 'count' }], groupBy: [], filters: spec.filters?.filter((f) => f.field.startsWith('t0.')), columns: undefined, sort: undefined })} /> : null}

            <div>
              <div className="seg" style={{ width: '100%', marginBottom: 12 }}>
                <button className={summarize ? 'on' : ''} style={{ flex: 1 }} onClick={() => update({ measures: spec.measures?.length ? spec.measures : [{ agg: 'count' }], columns: undefined, sort: undefined })}><Icon name="chart" size={14} />Summarize</button>
                <button className={!summarize ? 'on' : ''} style={{ flex: 1 }} onClick={() => update({ measures: undefined, groupBy: undefined, columns: fields.filter((f) => f.ref.startsWith('t0.')).slice(0, 10).map((f) => f.ref), sort: undefined, limit: 500 })}><Icon name="table" size={14} />List rows</button>
              </div>
              {summarize ? (
                <>
                  <h4>2. What do you want to measure?</h4>
                  <p className="builder-help">Count records, add a total, or find an average.</p>
                  {(spec.measures || []).map((m, i) => (
                    <MeasureRow key={i} measure={m} fields={fields} onChange={(next) => update({ measures: spec.measures!.map((x, j) => (j === i ? next : x)) })} onRemove={spec.measures!.length > 1 ? () => update({ measures: spec.measures!.filter((_, j) => j !== i) }) : undefined} />
                  ))}
                  {(spec.measures || []).length < 4 ? <button className="add-btn" disabled={!fields.length} onClick={() => update({ measures: [...(spec.measures || []), fields.some((f) => f.role === 'measure') ? { agg: 'sum', field: fields.find((f) => f.role === 'measure')?.ref } : { agg: 'count' }] })}><Icon name="plus" size={14} />Add a number</button> : null}
                  <h4 style={{ marginTop: 16 }}>3. How should it be grouped?</h4>
                  <p className="builder-help">Compare categories, or see how numbers change over time.</p>
                  {(spec.groupBy || []).map((g, i) => (
                    <GroupRow key={i} group={g} fields={fields} onChange={(next) => update({ groupBy: spec.groupBy!.map((x, j) => (j === i ? next : x)) })} onRemove={() => update({ groupBy: spec.groupBy!.filter((_, j) => j !== i), sort: undefined })} />
                  ))}
                  {(spec.groupBy || []).length < 2 ? (
                    <button className="add-btn" disabled={!fields.length} onClick={() => {
                      const date = fields.find((f) => f.role === 'date' && f.ref === `t0.${main?.primaryDate}`) || fields.find((f) => f.role === 'date')
                      const dim = fields.find((f) => f.role === 'dimension')
                      const pickDate = !(spec.groupBy || []).some((g) => g.bucket) && date && !(spec.groupBy || []).length
                      const g: GroupBy = pickDate ? { field: date!.ref, bucket: 'month' } : { field: (dim || fields[0]).ref }
                      update({ groupBy: [...(spec.groupBy || []), g] })
                    }}><Icon name="plus" size={14} />Add a split</button>
                  ) : null}
                </>
              ) : (
                <ColumnPicker fields={fields} selected={spec.columns || []} onChange={(columns) => update({ columns })} />
              )}
            </div>

            <div>
              <h4>4. Narrow the results (optional)</h4>
              {(spec.filters || []).map((f, i) => (
                <FilterRow key={i} filter={f} fields={fields} field={fieldOf(f.field)} onChange={(next) => update({ filters: spec.filters!.map((x, j) => (j === i ? next : x)) })} onRemove={() => update({ filters: spec.filters!.filter((_, j) => j !== i) })} />
              ))}
              <button className="add-btn" disabled={!fields.length} onClick={() => {
                const f = fields.find((x) => x.role === 'dimension') || fields[0]
                update({ filters: [...(spec.filters || []), { field: f.ref, op: opsFor(f)[0].id, value: undefined }] })
              }}><Icon name="plus" size={14} />Add a filter</button>
            </div>

            <div>
              <h4>Order and size</h4>
              <SortRow spec={spec} fields={fields} onChange={update} />
            </div>
            <button className="btn btn-ghost btn-sm" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}><Icon name="sliders" size={15} />{advanced ? 'Hide advanced connections' : 'Advanced: combine data sources'}</button>
          </aside>

          <section className="stack" style={{ minWidth: 0 }}>
            <SourceScopeNote table={main} spec={spec} chart={type} />
            {details.error ? <ErrorNote message={details.error} onRetry={details.reload} /> : null}
            <div className="card analysis-intro"><div className="eyebrow">Your question</div><h2>{summary}</h2><div className="row-wrap small muted"><span>{main?.label || 'Loading source…'}</span><FreshLine fresh={main?.freshness} /><span>{spec.filters?.length || 0} filters</span>{spec.joins?.length ? <span>{spec.joins.length} related sources</span> : null}</div>
              <div className="analysis-presets"><span>Quick start:</span><button className="chip" onClick={() => { update({ measures: [{ agg: 'count' }], groupBy: [], columns: undefined, sort: undefined }); setChart('auto') }}>Count records</button><button className="chip" disabled={!dimension} onClick={() => { if (dimension) { update({ measures: [{ agg: 'count' }], groupBy: [{ field: dimension.ref }], columns: undefined, sort: [{ field: 'm0', dir: 'desc' }] }); setChart('auto') } }}>Compare categories</button><button className="chip" disabled={!date} onClick={() => { if (date) { update({ measures: [{ agg: 'count' }], groupBy: [{ field: date.ref, bucket: 'month' }], columns: undefined, sort: [{ field: 'g0', dir: 'asc' }] }); setChart('auto') } }}>Show a trend</button></div>
            </div>
            <div className="card">
              <div className="tile-head" style={{ alignItems: 'center', paddingBottom: 10, flexWrap: 'wrap', rowGap: 8 }}>
                <div className="seg" role="group" aria-label="Chart type">
                  {CHARTS.filter((c) => summarize || c.id === 'table' || c.id === 'auto').map((c) => (
                    <button key={c.id} className={chart === c.id ? 'on' : ''} disabled={(c.id === 'kpi' && !!spec.groupBy?.length) || (['bar', 'column', 'area', 'stacked'].includes(c.id) && !spec.groupBy?.length) || (c.id === 'bar' && (spec.measures?.length || 0) > 1)} aria-pressed={chart === c.id} onClick={() => { setChart(c.id); setAsTable(false) }} title={c.label}><Icon name={c.icon} size={14} /><span>{c.label}</span></button>
                  ))}
                </div>
                <div className="row nowrap" style={{ gap: 8, marginLeft: 'auto' }}>
                  {pending || query.refreshing || (query.loading && query.data) ? <Spinner label="Updating…" /> : null}
                  {query.data ? <span className="faint small nowrap">{formatNumber(query.data.rows.length)} row{query.data.rows.length === 1 ? '' : 's'}{query.data.truncated ? '+' : ''} · {query.data.elapsedMs ?? 0} ms</span> : null}
                  <button className="btn btn-sm" onClick={async () => toast(await copyText(window.location.href) ? 'Link copied' : 'Could not copy. Copy the address from your browser.')}><Icon name="link" size={14} />Copy link</button>
                  {debounced && !incomplete && !pending ? <TileMenu spec={debounced} result={query.data} title={summary || main?.label || 'My analysis'} type={type} asTable={asTable} setAsTable={setAsTable} /> : null}
                </div>
              </div>
              <div className={`tile-body${query.refreshing ? ' refreshing' : ''}`} style={{ minHeight: 320, paddingBottom: 18 }}>
                {incomplete ? <Empty icon="filter" title="Finish your selection">Choose a field and filter value to update your chart.</Empty> : query.error ? <ErrorNote message={query.error} onRetry={query.reload} />
                  : !query.data ? <Skeleton height={300} />
                    : <ResultView type={type} result={query.data} spec={debounced || undefined} title={summary} scope={`explore:${debounced?.table}`} asTable={asTable} tableHeight="62vh" />}
              </div>
              {query.data?.truncated ? <div className="tile-foot"><Icon name="info" size={12} />Showing the first {formatNumber(query.data.rows.length)} rows. CSV downloads support up to 50,000 rows.</div> : null}
            </div>
            {query.data && type !== 'table' && type !== 'kpi' && !asTable && query.data.rows.length ? (
              <details className="card">
                <summary className="card-pad" style={{ cursor: 'pointer', fontWeight: 600 }}>Numbers behind the chart</summary>
                <div style={{ padding: '0 16px 16px' }}><ResultView type="table" result={query.data} spec={debounced || undefined} scope="explore-table" tableHeight={360} /></div>
              </details>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )
}

// ─── Pieces of the builder ───

function FieldSelect({ value, fields, onChange, filter, placeholder }: { value?: string; fields: Field[]; onChange: (ref: string) => void; filter?: (f: Field) => boolean; placeholder?: string }) {
  const list = filter ? fields.filter(filter) : fields
  const groups = [...new Set(list.map((f) => f.group))]
  return (
    <select className="select input-sm" value={value || ''} onChange={(e) => onChange(e.target.value)} style={{ flex: 1 }}>
      {!value ? <option value="">{placeholder || 'Choose a column'}</option> : null}
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {list.filter((f) => f.group === g).map((f) => <option key={f.ref} value={f.ref}>{f.label.split(' › ').pop()}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

function MeasureRow({ measure, fields, onChange, onRemove }: { measure: Measure; fields: Field[]; onChange: (m: Measure) => void; onRemove?: () => void }) {
  const numeric = (f: Field) => f.role === 'measure' || f.family === 'number'
  const allowed = (agg: Agg) => (agg === 'sum' || agg === 'avg' ? numeric : agg === 'min' || agg === 'max' ? (f: Field) => numeric(f) || f.role === 'date' : undefined)
  return (
    <div className="builder-row">
      <select className="select input-sm" style={{ width: 150, flex: 'none' }} value={measure.agg} onChange={(e) => {
        const agg = e.target.value as Agg
        const fit = allowed(agg)
        const field = agg === 'count' ? undefined : measure.field && (!fit || fields.find((f) => f.ref === measure.field && fit(f))) ? measure.field : (fit ? fields.find(fit) : fields[0])?.ref
        onChange({ agg, field })
      }}>
        {AGGS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </select>
      {measure.agg !== 'count' ? <FieldSelect value={measure.field} fields={fields} filter={allowed(measure.agg)} onChange={(field) => onChange({ ...measure, field })} /> : <span className="spacer" />}
      {onRemove ? <button className="btn btn-ghost btn-icon btn-sm" onClick={onRemove} aria-label="Remove"><Icon name="x" size={14} /></button> : null}
    </div>
  )
}

function GroupRow({ group, fields, onChange, onRemove }: { group: GroupBy; fields: Field[]; onChange: (g: GroupBy) => void; onRemove: () => void }) {
  const field = fields.find((f) => f.ref === group.field)
  return (
    <div className="builder-row">
      <FieldSelect value={group.field} fields={fields} filter={(f) => f.role !== 'measure' || f.family !== 'number'} onChange={(ref) => {
        const f = fields.find((x) => x.ref === ref)
        onChange({ field: ref, bucket: f?.role === 'date' ? group.bucket || 'month' : undefined })
      }} />
      {field?.role === 'date' ? (
        <select className="select input-sm" style={{ width: 118, flex: 'none' }} value={group.bucket || 'month'} onChange={(e) => onChange({ ...group, bucket: e.target.value as Bucket })}>
          {BUCKETS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
      ) : null}
      <button className="btn btn-ghost btn-icon btn-sm" onClick={onRemove} aria-label="Remove"><Icon name="x" size={14} /></button>
    </div>
  )
}

function FilterRow({ filter, fields, field, onChange, onRemove }: { filter: Filter; fields: Field[]; field?: Field; onChange: (f: Filter) => void; onRemove: () => void }) {
  const ops = opsFor(field)
  const value = filter.value
  const pair = Array.isArray(value) ? value as (string | null)[] : [null, null]
  return (
    <div style={{ padding: 8, border: '1px solid var(--line)', borderRadius: 10, marginBottom: 8 }}>
      <div className="builder-row">
        <FieldSelect value={filter.field} fields={fields} onChange={(ref) => { const f = fields.find((x) => x.ref === ref); onChange({ field: ref, op: opsFor(f)[0].id, value: undefined }) }} />
        <button className="btn btn-ghost btn-icon btn-sm" onClick={onRemove} aria-label="Remove filter"><Icon name="x" size={14} /></button>
      </div>
      <div className="builder-row" style={{ marginBottom: 0 }}>
        <select className="select input-sm" style={{ width: 132, flex: 'none' }} value={filter.op} onChange={(e) => onChange({ ...filter, op: e.target.value as FilterOp, value: undefined })}>
          {ops.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        {NO_VALUE.has(filter.op) ? null
          : (filter.op === 'in' || filter.op === 'notIn') && field ? (
            <SelectFilter label="Values" table={field.table} column={field.column} values={((value as (string | null)[] | undefined) || []).map((v) => (v === null ? NULL_TOKEN : String(v)))} onChange={(vals) => onChange({ ...filter, value: vals.map(fromToken) })} />
          ) : filter.op === 'dateRange' || filter.op === 'between' ? (
            <>
              <input className="input input-sm" type={filter.op === 'dateRange' ? 'date' : 'number'} value={pair[0] ?? ''} onChange={(e) => onChange({ ...filter, value: [e.target.value || null, pair[1] ?? null] })} aria-label="From" />
              <input className="input input-sm" type={filter.op === 'dateRange' ? 'date' : 'number'} value={pair[1] ?? ''} onChange={(e) => onChange({ ...filter, value: [pair[0] ?? null, e.target.value || null] })} aria-label="To" />
            </>
          ) : (
            <input className="input input-sm" type={filter.op === 'lastNDays' || field?.family === 'number' ? 'number' : 'text'} placeholder={filter.op === 'lastNDays' ? 'Days' : 'Value'} value={value === undefined || value === null ? '' : String(value)}
              onChange={(e) => onChange({ ...filter, value: e.target.value === '' ? undefined : (filter.op === 'lastNDays' || field?.family === 'number') ? Number(e.target.value) : e.target.value })} />
          )}
      </div>
    </div>
  )
}

function SortRow({ spec, fields, onChange }: { spec: QuerySpec; fields: Field[]; onChange: (patch: Partial<QuerySpec>) => void }) {
  const options: { id: string; label: string }[] = spec.measures?.length
    ? [
      ...(spec.groupBy || []).map((g, i) => ({ id: `g${i}`, label: fields.find((f) => f.ref === g.field)?.label || g.field })),
      ...spec.measures.map((m, i) => ({ id: `m${i}`, label: `${AGGS.find((a) => a.id === m.agg)?.label}${m.field ? ` ${fields.find((f) => f.ref === m.field)?.label || ''}` : ''}` })),
    ]
    : (spec.columns || []).map((ref) => ({ id: ref, label: fields.find((f) => f.ref === ref)?.label || ref }))
  const sort = spec.sort?.[0]
  return (
    <>
      <div className="builder-row">
        <select className="select input-sm" value={sort?.field || ''} onChange={(e) => onChange({ sort: e.target.value ? [{ field: e.target.value, dir: sort?.dir || 'desc' }] : undefined })} style={{ flex: 1 }}>
          <option value="">Default order</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <select className="select input-sm" style={{ width: 120, flex: 'none' }} value={sort?.dir || 'desc'} disabled={!sort} onChange={(e) => onChange({ sort: sort ? [{ field: sort.field, dir: e.target.value as 'asc' | 'desc' }] : undefined })}>
          <option value="desc">High to low</option>
          <option value="asc">Low to high</option>
        </select>
      </div>
      <div className="builder-row">
        <span className="small muted" style={{ width: 70 }}>Up to</span>
        <select className="select input-sm" value={spec.limit || 50} onChange={(e) => onChange({ limit: Number(e.target.value) })}>
          {limitOptions(spec.limit || 50).map((n) => <option key={n} value={n}>{n.toLocaleString()} rows</option>)}
        </select>
      </div>
    </>
  )
}

/** The usual row limits, plus whatever a shared link asked for. */
function limitOptions(current: number): number[] {
  const base = [10, 15, 20, 25, 50, 100, 250, 500, 1000, 5000]
  return base.includes(current) ? base : [...base, current].sort((a, b) => a - b)
}

function ColumnPicker({ fields, selected, onChange }: { fields: Field[]; selected: string[]; onChange: (cols: string[]) => void }) {
  const [q, setQ] = useState('')
  const shown = fields.filter((f) => !q || f.label.toLowerCase().includes(q.toLowerCase()))
  return (
    <div>
      <h4>Columns <span className="faint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>{selected.length} chosen</span></h4>
      <input className="input input-sm" placeholder="Find a column" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 6 }} />
      <div className="option-list" style={{ maxHeight: 260, border: '1px solid var(--line)', borderRadius: 10, padding: 4 }}>
        {shown.map((f) => (
          <label key={f.ref} className="option">
            <input type="checkbox" checked={selected.includes(f.ref)} onChange={() => onChange(selected.includes(f.ref) ? selected.filter((x) => x !== f.ref) : [...selected, f.ref])} />
            <span className="ellipsis">{f.label}</span>
          </label>
        ))}
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => onChange(fields.filter((f) => f.ref.startsWith('t0.')).slice(0, 25).map((f) => f.ref))}>First 25</button>
        <button className="btn btn-ghost btn-sm" onClick={() => onChange([])}>None</button>
      </div>
    </div>
  )
}

function Joins({ spec, main, details, onChange }: { spec: QuerySpec; main?: TableDetail; details?: TableDetail[]; onChange: (joins: NonNullable<QuerySpec['joins']>) => void }) {
  const joins = spec.joins || []
  const add = async (rel: TableDetail['relationships'][number]) => {
    try {
      const other = await api<TableDetail>(`/tables/${encodeURIComponent(rel.other)}`)
      onChange([...joins, {
        table: rel.other, type: 'left', on: [{ left: `t0.${rel.column}`, right: rel.otherColumn }],
        ...(other.versionKeys && other.ingestionColumn ? { latest: { keys: other.versionKeys, orderBy: other.ingestionColumn } } : {}),
      }])
      toast(`Added ${other.label}`)
    } catch (e) { toast((e as Error).message) }
  }
  const candidates = (main?.relationships || []).filter((r) => !joins.some((j) => j.table === r.other))
  if (!joins.length && !candidates.length) return null
  return (
    <div>
      <h4>Combine with</h4>
      {joins.map((j, i) => (
        <div key={j.table} className="builder-row" style={{ padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 10 }}>
          <Icon name="link" size={14} className="faint" />
          <span className="small ellipsis" style={{ flex: 1 }} title={`${j.on[0]?.left} = ${j.on[0]?.right}`}><b style={{ fontWeight: 600 }}>{details?.[i + 1]?.label || j.table.split('.').pop()}</b> <span className="faint">on {j.on[0]?.left.replace('t0.', '')}</span></span>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => onChange(joins.filter((_, k) => k !== i))} aria-label="Remove"><Icon name="x" size={14} /></button>
        </div>
      ))}
      {candidates.length && joins.length < 4 ? (
        <Popover width={320} trigger={({ toggle }) => <button className="add-btn" onClick={toggle}><Icon name="plus" size={14} />Add a related table</button>} className="block">
          {(close) => (
            <div className="option-list" style={{ maxHeight: 340, marginTop: 0 }}>
              <div className="menu-label">Tables this one connects to</div>
              {candidates.slice(0, 25).map((r) => (
                <button key={r.id} className="menu-item" style={{ alignItems: 'flex-start' }} onClick={() => { close(); void add(r) }}>
                  <Icon name="link" size={14} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 600 }} className="ellipsis">{r.otherLabel}</span>
                    <span className="faint tiny">{r.column} → {r.otherColumn}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Popover>
      ) : null}
    </div>
  )
}

function TablePicker({ label, onPick }: { label: string; onPick: (id: string) => void }) {
  return (
    <Popover width={420} className="block" trigger={({ toggle }) => (
      <button className="filter-btn" style={{ width: '100%', maxWidth: 'none', height: 38 }} onClick={toggle}>
        <Icon name="database" size={15} /><b style={{ flex: 1, textAlign: 'left' }}>{label}</b><Icon name="chevronDown" size={14} />
      </button>
    )}>
      {(close) => <TableSearch onPick={(id) => { close(); onPick(id) }} />}
    </Popover>
  )
}

function TableSearch({ onPick, autoFocus = true }: { onPick: (id: string) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const catalog = useApi<{ tables: TableLite[] }>('/catalog')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const rank = (t: TableLite) => t.historicalWindow ? 10 : t.recommendedForReporting ? -2 : (t.layer === 'View' ? 0 : t.layer === 'Gold' ? 1 : t.layer === 'Silver' ? 2 : 3) - (t.isDefaultDatabase ? 0.5 : 0)
  const list = (catalog.data?.tables || [])
    .filter((t) => words.every((w) => `${t.label} ${t.name} ${t.schema} ${t.domains.join(' ')}`.toLowerCase().includes(w)))
    .sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label))
    .slice(0, 60)
  return (
    <div>
      <div className="input-icon"><Icon name="search" size={15} /><input className="input input-sm" autoFocus={autoFocus} placeholder="Find a table: tolls, fleet, providers…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="option-list" style={{ maxHeight: 360 }}>
        {!catalog.data ? <div style={{ padding: 10 }}><Spinner label="Loading tables…" /></div> : null}
        {list.map((t) => (
          <button key={t.id} className="menu-item" onClick={() => onPick(t.id)}>
            <Icon name={DOMAIN_ICON[t.primaryDomain] || 'table'} size={15} />
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="row" style={{ gap: 6 }}><span className="ellipsis" style={{ fontWeight: 550 }}>{t.label}</span><LayerBadge layer={t.layer} dataLayer={t.dataLayer} /></span>
              <span className="faint mono ellipsis" style={{ display: 'block', fontSize: 11 }}>{t.schema}.{t.name}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function StartPicker({ onPick }: { onPick: (id: string) => void }) {
  const catalog = useApi<{ tables: TableLite[] }>('/catalog')
  const popular = (catalog.data?.tables || []).filter((t) => !t.historicalWindow && (t.recommendedForReporting || t.layer === 'View' && ['tolls', 'vehicles', 'providers', 'operators'].includes(t.primaryDomain) && t.isDefaultDatabase)).sort((a, b) => Number(!!b.recommendedForReporting) - Number(!!a.recommendedForReporting)).slice(0, 12)
  return (
    <div className="analysis-start grid">
      <section className="card card-pad">
        <h2 style={{ fontSize: 15, fontWeight: 650, marginBottom: 10 }}>Choose the data you want to explore</h2>
        <p className="builder-help">Search by a familiar topic. Current reporting sources appear first; check their layer and update status.</p>
        <TableSearch onPick={onPick} autoFocus={false} />
      </section>
      <section>
        <div className="section-head"><h2>Popular starting points</h2></div>
        {!catalog.data ? <Skeleton height={200} style={{ borderRadius: 14 }} /> : popular.length ? (
          <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
            {popular.map((t) => (
              <button key={t.id} className="card domain-card" onClick={() => onPick(t.id)}>
                <div className="icon-tile"><Icon name={DOMAIN_ICON[t.primaryDomain] || 'table'} size={18} /></div>
                <div style={{ minWidth: 0 }}><h3 className="ellipsis">{t.label}</h3><LayerBadge layer={t.layer} dataLayer={t.dataLayer} /><p className="ellipsis">{t.schema}.{t.name}</p></div>
              </button>
            ))}
          </div>
        ) : <Empty title="No suggested sources found" />}
        <div className="note" style={{ marginTop: 16 }}><Icon name="info" size={18} /><span>Prefer a head start? Open a <Link to="/reports" className="link">ready-made report</Link>, then choose “Customize in Analytics” from a chart’s options.</span></div>
      </section>
    </div>
  )
}
