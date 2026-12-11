import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Cell, QueryResult, QuerySpec, TileType } from '../lib/types'
import { downloadCsv, exploreLink, useQuery } from '../lib/api'
import { formatNumber, formatShort } from '../lib/format'
import { Chart } from './Chart'
import { chartHeight } from '../lib/chart'
import type { ChartType } from '../lib/chart'
import { DataTable } from './DataTable'
import { Icon } from './Icon'
import { Dialog, ErrorNote, Popover, Skeleton } from './ui'
import { toast } from '../lib/stores'
import { SaveViewButton } from './SaveView'
import { copyText, downloadJson, downloadResult } from '../lib/download'
import { SourceLayers } from './SourceLayers'

/** Draws a finished result as a number, a chart or a table. */
interface ResultViewProps {
  type: TileType
  result: QueryResult
  scope: string
  title?: string
  onPick?: (value: Cell) => void
  asTable?: boolean
  tableHeight?: number | string
  spec?: QuerySpec
}

export function ResultView(props: ResultViewProps) {
  return <><SourceLayers sources={props.result.sources} spec={props.spec} /><ResultContent {...props} /></>
}

function ResultContent({ type, result, scope, title, onPick, asTable = false, tableHeight = 380 }: ResultViewProps) {
  if (type === 'kpi' && !asTable) {
    const measures = result.columns.filter((c) => c.role === 'measure')
    const shown = measures.length ? measures : result.columns.slice(0, 1)
    return (
      <div className="kpi-values">
        {shown.map((measure) => <div key={measure.key}>{shown.length > 1 ? <div className="kpi-hint">{measure.label}</div> : null}<div className="kpi-value" title={formatNumber(result.rows[0]?.[measure.key], measure.format)}>{formatShort(result.rows[0]?.[measure.key] ?? null, measure.format)}</div></div>)}
        {result.rows.length > 1 ? <div className="kpi-hint">{result.rows.length} values: showing the first</div> : null}
      </div>
    )
  }
  if (type === 'table' || asTable || !result.columns.some((c) => c.role === 'dimension') || !result.columns.some((c) => c.role === 'measure')) {
    return <DataTable columns={result.columns} rows={result.rows} maxHeight={tableHeight} />
  }
  if (!result.rows.length) return <div className="empty" style={{ padding: 32 }}><span className="muted">No data for this selection.</span></div>
  return <Chart type={type as ChartType} result={result} scope={scope} title={title} onPick={onPick} height={chartHeight(type as ChartType, result)} />
}

export function QueryDialog({ result, spec, onClose }: { result: QueryResult; spec: QuerySpec; onClose: () => void }) {
  const params = (result.params || []).map((p, i) => `@p${i} = ${JSON.stringify(p)}`).join('\n')
  return (
    <Dialog title="How this was calculated" icon="code" onClose={onClose}>
      <div className="stack">
        <SourceLayers sources={result.sources} spec={spec} details />
        <dl className="kv"><dt>Source</dt><dd><Link className="link" to={`/data/${encodeURIComponent(spec.table)}`}>{spec.table}</Link></dd><dt>Calculation</dt><dd>{result.columns.filter((c) => c.role === 'measure').map((c) => c.label).join(', ') || 'Individual records'}</dd><dt>Grouped by</dt><dd>{result.columns.filter((c) => c.role === 'dimension').map((c) => c.label).join(', ') || 'No grouping'}</dd><dt>Record versions</dt><dd>{spec.latest ? 'Newest version of each record' : 'All matching records'}</dd><dt>Active filters</dt><dd>{spec.filters?.length || 0}</dd><dt>Shown here</dt><dd>{result.rows.length.toLocaleString()} rows{result.truncated ? ' (limited preview)' : ''}</dd></dl>
        {spec.filters?.length ? <ul className="calculation-filters">{spec.filters.map((f, i) => <li key={i}>{f.field.replace(/^t\d+\./, '')} · {f.op} {f.value === undefined ? '' : JSON.stringify(f.value)}</li>)}</ul> : null}
        <details className="help-panel"><summary>Technical details: exact read-only query</summary><pre className="code">{result.sql}</pre>{params ? <pre className="code">{params}</pre> : null}</details>
        <div className="row">
          <button className="btn btn-sm" onClick={async () => toast(await copyText(result.sql || '') ? 'Query copied' : 'Could not copy query')}><Icon name="copy" size={14} />Copy query</button>
          <button className="btn btn-sm" onClick={async () => toast(await copyText(JSON.stringify(spec, null, 2)) ? 'Definition copied' : 'Could not copy definition')}><Icon name="code" size={14} />Copy definition</button>
          <span className="spacer" />
          <span className="faint small">{result.elapsedMs !== undefined ? `${result.elapsedMs} ms` : ''}{result.cached ? ' · from cache' : ''}</span>
        </div>
      </div>
    </Dialog>
  )
}

export function TileMenu({ spec, result, title, type, asTable, setAsTable, onRefresh, extra }: {
  spec: QuerySpec
  result?: QueryResult
  title: string
  type: TileType
  asTable: boolean
  setAsTable?: (v: boolean) => void
  onRefresh?: () => void
  extra?: ReactNode
}) {
  const navigate = useNavigate()
  const [showSql, setShowSql] = useState(false)
  const canToggle = setAsTable && type !== 'table' && type !== 'kpi'
  return (
    <>
      <SaveViewButton title={title} spec={spec} type={type} />
      <Popover align="right" width={280} trigger={({ toggle }) => <button className="btn btn-sm" onClick={toggle}><Icon name="download" size={14} />Download</button>}>
        {(close) => <div>
          <div className="menu-label">Keep a copy</div>
          <button className="menu-item" disabled={!result} onClick={() => { if (result) downloadResult(result, title); close() }}><Icon name="table" size={16} />Displayed data (.csv)</button>
          <button className="menu-item" onClick={() => { close(); toast('Preparing CSV, up to 50,000 rows…'); downloadCsv(spec, title).catch((e: Error) => toast(e.message)) }}><Icon name="download" size={16} />More data (.csv, up to 50,000 rows)</button>
          <button className="menu-item" onClick={() => { downloadJson({ version: 1, views: [{ id: crypto.randomUUID(), title, spec, chart: type, savedAt: new Date().toISOString() }] }, title); close() }}><Icon name="report" size={16} />Reusable view (.json)</button>
        </div>}
      </Popover>
      <Popover align="right" width={230} trigger={({ open, toggle }) => (
        <button className={`btn btn-ghost btn-icon btn-sm${open ? ' on' : ''}`} onClick={toggle} aria-label="Tile options" title="Options"><Icon name="more" size={18} stroke={2.6} /></button>
      )}>
        {(close) => (
          <div>
            {canToggle ? (
              <button className="menu-item" onClick={() => { setAsTable(!asTable); close() }}>
                <Icon name={asTable ? 'chart' : 'table'} size={16} />{asTable ? 'Show as chart' : 'Show as table'}
              </button>
            ) : null}
            <button className="menu-item" onClick={() => {
              close()
              toast('Preparing your download…')
              downloadCsv(spec, title).catch((e: Error) => toast(e.message))
            }}><Icon name="download" size={16} />Download CSV</button>
            <button className="menu-item" onClick={() => { close(); navigate(exploreLink(spec, type)) }}><Icon name="compass" size={16} />Customize in Analytics</button>
            <button className="menu-item" onClick={async () => { close(); const ok = await copyText(new URL(exploreLink(spec, type), window.location.origin).href); toast(ok ? 'View link copied' : 'Could not copy. Open in Analytics and copy the address.') }}><Icon name="link" size={16} />Copy view link</button>
            {result?.sql ? <button className="menu-item" onClick={() => { close(); setShowSql(true) }}><Icon name="code" size={16} />How this was calculated</button> : null}
            {onRefresh ? <><div className="menu-sep" /><button className="menu-item" onClick={() => { close(); onRefresh() }}><Icon name="refresh" size={16} />Refresh from warehouse</button></> : null}
            {extra}
          </div>
        )}
      </Popover>
      {showSql && result ? <QueryDialog result={result} spec={spec} onClose={() => setShowSql(false)} /> : null}
    </>
  )
}

/** One card on a dashboard: runs its query and keeps the last picture on screen while it refreshes. */
export function Tile({ id, title, subtitle, type, spec, error, className = '', onPick, pickHint, refresh = 0 }: {
  id: string
  title: string
  subtitle?: string
  type: TileType
  spec: QuerySpec | null
  error?: string
  className?: string
  onPick?: (value: Cell) => void
  pickHint?: string
  /** Bump to make every tile on a page skip the caches. */
  refresh?: number
}) {
  const [fresh, setFresh] = useState(0)
  const [asTable, setAsTable] = useState(false)
  const q = useQuery(error ? null : spec, { fresh: Math.max(fresh, refresh), keepPrevious: false })
  const result = q.data
  const minHeight = type === 'kpi' ? 0 : type === 'table' ? 220 : 200

  return (
    <section className={`card tile ${type === 'kpi' ? 'kpi' : ''} ${className}`} aria-busy={q.loading}>
      <header className="tile-head">
        <div style={{ minWidth: 0 }}>
          <h3>{title}</h3>
          {subtitle ? <div className="sub">{subtitle}</div> : null}
        </div>
        {spec && !error ? (
          <div className="tile-actions">
            {q.refreshing ? <span className="spinner" style={{ margin: 6 }} /> : null}
            <TileMenu spec={spec} result={result} title={title} type={type} asTable={asTable} setAsTable={setAsTable} onRefresh={() => setFresh(Date.now())} />
          </div>
        ) : null}
      </header>
      <div className={`tile-body${q.refreshing ? ' refreshing' : ''}`} style={{ minHeight }}>
        {error ? <ErrorNote message={error} />
          : q.error && !result ? <ErrorNote message={q.error} onRetry={q.reload} />
            : !result ? <TileSkeleton type={type} />
              : <ResultView type={type} result={result} spec={spec || undefined} scope={id} title={title} onPick={asTable ? undefined : onPick} asTable={asTable} />}
      </div>
      {result && (result.truncated || (onPick && pickHint && !asTable)) ? (
        <footer className="tile-foot">
          {result.truncated ? <span><Icon name="info" size={12} /> Showing the first {result.rows.length.toLocaleString()} rows. CSV downloads support up to 50,000 rows.</span> : null}
          {onPick && pickHint && !asTable && !result.truncated ? <span>{pickHint}</span> : null}
        </footer>
      ) : null}
    </section>
  )
}

function TileSkeleton({ type }: { type: TileType }) {
  if (type === 'kpi') return <Skeleton height={34} width="60%" />
  if (type === 'table') return <div className="stack" style={{ gap: 8 }}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={18} />)}</div>
  return <Skeleton height={200} />
}
