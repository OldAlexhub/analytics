import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useApi } from '../lib/api'
import type { FreshEntry, FreshProgress, FreshStatus, TableLite, ReportSummary } from '../lib/types'
import { dateRangeText, formatNumber, prettyDateTime, timeAgo } from '../lib/format'
import { Icon } from '../components/Icon'
import { ErrorNote, LayerBadge, LoadSparkline, Skeleton, StatusBadge } from '../components/ui'
import { STATUS_TEXT, cadenceText } from '../lib/labels'
import { dataLayerOf, layerKey, LAYER_LABELS } from '../lib/layers'
import { LayerGuide } from '../components/SourceLayers'

type Row = Omit<TableLite, 'freshness'> & { freshness: FreshEntry | null }
const STATUSES: FreshStatus[] = ['fresh', 'aging', 'stale', 'untracked', 'unknown', 'historical']
const RANK: Record<FreshStatus, number> = { stale: 0, aging: 1, fresh: 2, unknown: 3, untracked: 4, historical: 5 }

export default function HealthPage() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as FreshStatus | 'missing' | null) || null
  const layer = params.get('layer') || ''
  const [q, setQ] = useState('')
  const [curatedOnly, setCuratedOnly] = useState(!layer)
  const [sort, setSort] = useState<'updated' | 'status' | 'name'>('status')
  const [details, setDetails] = useState(false)
  const page = Math.max(1, Number(params.get('page')) || 1)
  const reports = useApi<{ reports: ReportSummary[] }>('/reports')
  const data = useApi<{ progress: FreshProgress; tables: Row[] }>(`/freshness${curatedOnly ? '' : '?all=1'}`, { maxAgeMs: 15_000, keepPrevious: true })
  useEffect(() => { document.title = 'Data health · Compass Analytics' }, [])

  // While the background check runs, refresh every few seconds.
  const running = data.data?.progress.running
  const reload = useRef(data.reload)
  useEffect(() => { reload.current = data.reload })
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => reload.current(), 5000)
    return () => clearInterval(t)
  }, [running])

  const all = data.data?.tables || []
  const scoped = all.filter((t) => !layer || layerKey(t) === layer).filter((t) => !curatedOnly || !t.historicalWindow && (t.recommendedForReporting || t.layer === 'View' || t.layer === 'Gold' || t.layer === 'Silver'))
  const counts = Object.fromEntries(STATUSES.map((s) => [s, scoped.filter((t) => (t.freshness?.status || 'unknown') === s).length])) as Record<FreshStatus, number>
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = scoped
    .filter((t) => !status || (status === 'missing' ? !t.freshness || ['unknown', 'untracked'].includes(t.freshness.status) : (t.freshness?.status || 'unknown') === status))
    .filter((t) => words.every((w) => `${t.label} ${t.name} ${t.schema} ${t.source || ''}`.toLowerCase().includes(w)))
    .sort((a, b) => {
      if (sort === 'name') return a.label.localeCompare(b.label)
      if (sort === 'status') return RANK[a.freshness?.status || 'unknown'] - RANK[b.freshness?.status || 'unknown'] || (b.freshness?.lastLoad || '').localeCompare(a.freshness?.lastLoad || '')
      return (b.freshness?.lastLoad || '').localeCompare(a.freshness?.lastLoad || '')
    })
  const newest = scoped.map((t) => t.freshness?.lastLoad).filter(Boolean).sort().pop() || null
  const progress = data.data?.progress
  const pages = Math.max(1, Math.ceil(shown.length / 25))
  const current = Math.min(page, pages)
  const setPage = (value: number) => { const next = new URLSearchParams(params); next.set('page', String(value)); setParams(next, { replace: true }) }
  const setStatus = (value: string | null) => { const next = new URLSearchParams(params); if (value) next.set('status', value); else next.delete('status'); next.delete('page'); setParams(next, { replace: true }) }
  const affected = (reports.data?.reports || []).filter((r) => r.origin !== 'generated' && r.tables.some((id) => scoped.some((t) => t.id === id && ['stale', 'aging'].includes(t.freshness?.status || ''))))

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Data health</h1>
          <p>Know how current your numbers are, which reports may be affected, and what needs a closer look. Live feeds, historical views and cleaned copies are checked separately.</p>
        </div>
      </div>

      <LayerGuide />
      <div className="health-summary card">
        <div className="icon-tile"><Icon name={counts.stale ? 'alert' : 'pulse'} size={25} /></div>
        <div><h2>{!data.data ? 'Checking your data status…' : counts.stale ? `${counts.stale} sources are behind their usual schedule` : counts.aging ? `${counts.aging} sources are getting older` : 'No late loads identified in this selection'}</h2><p>{counts.unknown + counts.untracked} sources have unconfirmed update times. Freshness reflects load timing, not whether every value is correct.</p></div>
        <button className="btn" onClick={data.reload}><Icon name="refresh" size={15} />Refresh status</button>
      </div>

      {affected.length ? <section className="section"><div className="section-head"><h2>Reports to review</h2><span className="small muted">{affected.length} affected reports</span></div><div className="saved-shortcuts">{affected.slice(0, 6).map((r) => <Link className="card" key={r.id} to={`/reports/${r.id}`}><Icon name="report" size={18} /><span>{r.title}</span><Icon name="arrowRight" size={15} /></Link>)}</div><p className="small muted" style={{ marginTop: 8 }}>These reports use a source that is late or aging. Check their date coverage before using the numbers.</p></section> : null}

      {progress?.running ? (
        <div className="card card-pad" style={{ marginBottom: 16, padding: '12px 16px' }}>
          <div className="row small" style={{ marginBottom: 8 }}><span className="spinner" />Checking load times across the warehouse… {progress.done} of {progress.total} tables</div>
          <div className="progress"><span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} /></div>
        </div>
      ) : null}

      <div className="stat-row" style={{ marginBottom: 18 }}>
        <div className="mini-stat">
          <span className="l"><Icon name="clock" size={14} />Newest load</span>
          <span className="v" title={newest ? prettyDateTime(newest) : undefined}>{newest ? timeAgo(newest) : '—'}</span>
        </div>
        {(['fresh', 'aging', 'stale'] as FreshStatus[]).map((s) => (
          <button key={s} className={`mini-stat${status === s ? ' on' : ''}`} onClick={() => setStatus(status === s ? null : s)} aria-pressed={status === s}>
            <span className="l"><span className={`dot ${s}`} />{STATUS_TEXT[s]}</span>
            <span className="v">{counts[s]}</span>
          </button>
        ))}
        <button className={`mini-stat${status === 'missing' ? ' on' : ''}`} aria-pressed={status === 'missing'} onClick={() => setStatus(status === 'missing' ? null : 'missing')}>
          <span className="l"><span className="dot untracked" />Update time unconfirmed</span>
          <span className="v">{counts.untracked + counts.unknown}</span>
        </button>
      </div>

      <div className="row-wrap" style={{ marginBottom: 14 }}>
        <div className="input-icon" style={{ width: 320, maxWidth: '100%' }}><Icon name="search" size={15} /><input className="input" aria-label="Search source health" placeholder="Find a data source" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="select" style={{ width: 'auto', maxWidth: '100%' }} value={layer} aria-label="Data layer" onChange={(e) => { const next = new URLSearchParams(params); if (e.target.value) next.set('layer', e.target.value); else next.delete('layer'); next.delete('page'); setCuratedOnly(false); setParams(next, { replace: true }) }}><option value="">All layers</option>{Object.entries(LAYER_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
          <option value="updated">Most recently updated</option>
          <option value="status">Most behind first</option>
          <option value="name">Name</option>
        </select>
        {status ? <button className="btn btn-ghost btn-sm" onClick={() => setStatus(null)}><Icon name="x" size={14} />{status === 'missing' ? 'Update time unconfirmed' : STATUS_TEXT[status]}</button> : null}
        <span className="spacer" />
        <button className="btn" aria-pressed={details} onClick={() => setDetails(!details)}>{details ? 'Simple view' : 'Load details'}</button>
        <label className="check">
          <button className={`switch${curatedOnly ? ' on' : ''}`} onClick={() => { setCuratedOnly((v) => !v); setPage(1) }} aria-pressed={curatedOnly} aria-label="Reporting sources only" />
          Reporting sources only
        </label>
      </div>

      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
      <div className="card" style={{ overflowX: 'auto' }}>
        {!data.data && !data.error ? <div className="card-pad stack">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={40} />)}</div> : (
          <table className="list">
            <thead>
              <tr>
                <th>Data source</th>
                <th>Data layer</th>
                <th>Last updated</th>
                <th>Status</th>
                <th>Data covers</th>
                <th>What this means</th>
                {details ? <><th>Loads, last 30 days</th><th className="r">Rows</th></> : null}
              </tr>
            </thead>
            <tbody>
              {shown.slice((current - 1) * 25, current * 25).map((t) => {
                const f = t.freshness
                const s = f?.status || 'unknown'
                return (
                  <tr key={t.id}>
                    <td style={{ maxWidth: 320 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <Link to={`/data/${encodeURIComponent(t.id)}?tab=freshness`} className="title ellipsis">{t.label}</Link>
                      </div>
                      <div className="faint tiny">{t.database} · {t.historicalWindow ? 'Fixed historical view' : t.recommendedForReporting ? 'Current reporting source' : t.type === 'VIEW' ? 'SQL view' : 'Table'}</div>
                      {details ? <div className="faint mono ellipsis" style={{ fontSize: 11.5 }}>{t.schema}.{t.name}</div> : null}
                    </td>
                    <td><LayerBadge layer={t.layer} dataLayer={t.dataLayer} /><div className="faint tiny">{dataLayerOf(t).stage ? 'Inferred from naming' : 'Needs confirmation'}</div></td>
                    <td className="nowrap">
                      {f?.lastLoad ? <><div style={{ fontWeight: 600 }}>{timeAgo(f.lastLoad)}</div><div className="faint tiny">{prettyDateTime(f.lastLoad)}</div></> : <span className="faint">—</span>}
                    </td>
                    <td className="nowrap">
                      <StatusBadge status={s} />
                      {f?.cadence && f.cadence !== 'Unknown' ? <div className="faint tiny" style={{ marginTop: 3 }}>{cadenceText(f.cadence)}</div> : null}
                    </td>
                    <td className="small muted nowrap">{f?.dataFrom ? dateRangeText(f.dataFrom, f.dataTo) : '—'}</td>
                    <td className="small muted" style={{ minWidth: 200, maxWidth: 300 }}>{t.historicalWindow ? <>Limited to {dateRangeText(t.historicalWindow.from, t.historicalWindow.to)} by the view definition. {t.currentSourceId ? <Link className="link" to={`/data/${encodeURIComponent(t.currentSourceId)}?tab=freshness`}>Check current source</Link> : null}</> : s === 'stale' ? 'This specific copy is behind. Other copies of the feed may be current.' : s === 'aging' ? 'Approaching its expected update. Check coverage for recent dates.' : s === 'fresh' ? 'Loaded within its expected schedule.' : 'Timing cannot be confirmed. Review the source before relying on recent dates.'}</td>
                    {details ? <><td>{f?.history ? <LoadSparkline history={f.history} days={30} /> : null}</td><td className="r">{f?.rows != null ? formatNumber(f.rows) : '—'}</td></> : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {data.data && !shown.length ? <div className="empty"><span className="muted">No tables match.</span></div> : null}
      </div>
      {pages > 1 ? <div className="pagination"><button className="btn" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button><span>Page {current} of {pages} · {shown.length} sources</span><button className="btn" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button></div> : null}
      <details className="card help-panel"><summary>How to read data health <Icon name="chevronDown" size={15} /></summary><p>“Up to date” means a source loaded within its usual schedule. “Getting older” means an update is approaching. “Out of date” means it is later than expected. A weekly source is not considered late after two days.</p><p>“Data covers” is the date range inside the records. It can end before the last load time. Unknown or untracked sources cannot be classified reliably. These checks do not validate completeness, duplicates or accuracy.</p><p>Last status check: {progress?.checkedAt ? prettyDateTime(progress.checkedAt) : 'Not recorded yet'}.</p></details>
    </div>
  )
}
