import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router'
import { api, forget, useApi } from '../lib/api'
import type { TableLite } from '../lib/types'
import { formatNumber, timeAgo } from '../lib/format'
import { Icon } from '../components/Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { Empty, ErrorNote, LayerBadge, Skeleton, StatusBadge } from '../components/ui'
import { toast } from '../lib/stores'

const LAYER_RANK: Record<string, number> = { View: 0, Gold: 1, Silver: 2, Bronze: 4, Staging: 5, Raw: 6 }
const DOMAIN_LABEL: Record<string, string> = { tolls: 'Tolls', vehicles: 'Vehicles', providers: 'Providers', operators: 'Operators', trips: 'Trips & runs', performance: 'Performance', finance: 'Finance', uber: 'Uber', other: 'Other' }
const LAYER_LABEL: Record<string, string> = { View: 'Curated views', Gold: 'Gold', Silver: 'Silver (cleaned)', Bronze: 'Bronze (raw)', Raw: 'Raw' }

export default function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const showAll = params.get('all') === '1'
  const domain = params.get('domain') || ''
  const layer = params.get('layer') || ''
  const scope = params.get('scope') || (layer || showAll ? 'all' : 'ready')
  const [details, setDetails] = useState(false)
  const [scanning, setScanning] = useState(false)
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [q, setQ] = useState(params.get('q') || '')
  const [sort, setSort] = useState<'best' | 'name' | 'rows' | 'updated'>('best')
  const catalog = useApi<{ tables: TableLite[]; summary: { tableCount: number; refreshedAt: string | null } }>(`/catalog${showAll ? '?all=1' : ''}`)
  useEffect(() => { document.title = 'Data catalog · Compass Analytics' }, [])

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  const tables = catalog.data?.tables || []
  const scoped = tables.filter((t) => scope === 'all' || (scope === 'ready' ? !t.historicalWindow && (t.recommendedForReporting || t.layer === 'View' || t.layer === 'Gold') : t.layer === 'Silver'))
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = scoped
    .filter((t) => !domain || t.domains.includes(domain))
    .filter((t) => !layer || (t.layer || 'Other') === layer)
    .filter((t) => words.every((w) => `${t.label} ${t.name} ${t.schema} ${t.database} ${t.source || ''} ${t.domains.join(' ')}`.toLowerCase().includes(w)))
    .sort((a, b) => {
      if (sort === 'name') return a.label.localeCompare(b.label)
      if (sort === 'rows') return (b.rowCount ?? b.freshness?.rows ?? -1) - (a.rowCount ?? a.freshness?.rows ?? -1)
      if (sort === 'updated') return (b.freshness?.lastLoad || '').localeCompare(a.freshness?.lastLoad || '')
      return Number(!!b.recommendedForReporting) - Number(!!a.recommendedForReporting) || Number(!!a.historicalWindow) - Number(!!b.historicalWindow) || (LAYER_RANK[a.layer || ''] ?? 3) - (LAYER_RANK[b.layer || ''] ?? 3) || a.label.localeCompare(b.label)
    })
  const domains = Object.keys(DOMAIN_LABEL).filter((d) => tables.some((t) => t.domains.includes(d)))
  const layers = [...new Set(tables.map((t) => t.layer || 'Other'))].sort((a, b) => (LAYER_RANK[a] ?? 3) - (LAYER_RANK[b] ?? 3))
  const pages = Math.max(1, Math.ceil(shown.length / 24))
  const current = Math.min(page, pages)
  const visible = shown.slice((current - 1) * 24, current * 24)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Data catalog</h1>
          <p>Find the right data for your question. Start with prepared sources, then open a source to see its records, fields and update history.</p>
        </div>
        <button className="btn" disabled={scanning} onClick={async () => {
          setScanning(true)
          try { await api('/catalog/refresh', { method: 'POST', body: {} }); forget('/catalog'); forget('/reports'); forget('/overview'); catalog.reload(); toast('Connected sources scanned. Report overviews updated.') }
          catch (error) { toast((error as Error).message) }
          finally { setScanning(false) }
        }}><Icon name="refresh" size={16} />{scanning ? 'Scanning sources…' : 'Scan connected sources'}</button>
      </div>

      <div className="catalog-scopes">{[
        { id: 'ready', title: 'Recommended for reporting', text: 'Current reporting sources and prepared views.', count: tables.filter((t) => !t.historicalWindow && (t.recommendedForReporting || t.layer === 'View' || t.layer === 'Gold')).length, icon: 'report' },
        { id: 'cleaned', title: 'Cleaned source data', text: 'More detail for your own analysis.', count: tables.filter((t) => t.layer === 'Silver').length, icon: 'layers' },
        { id: 'all', title: 'All connected data', text: 'Includes raw files, test copies and other sources.', count: catalog.data?.summary.tableCount || tables.length, icon: 'database' },
      ].map((s) => <button className={`card scope-card${scope === s.id ? ' selected' : ''}`} key={s.id} aria-pressed={scope === s.id} onClick={() => { const next = new URLSearchParams(params); next.set('scope', s.id); if (s.id === 'all') next.set('all', '1'); else next.delete('all'); next.delete('layer'); next.delete('page'); setParams(next) }}><div className="row"><Icon name={s.icon} size={20} /><strong>{s.count}</strong></div><h2>{s.title}</h2><p>{s.text}</p></button>)}</div>

      <div className="row-wrap" style={{ marginBottom: 12 }}>
        <div className="input-icon" style={{ flex: '1 1 320px', maxWidth: 460 }}>
          <Icon name="search" size={15} />
          <input className="input" aria-label="Search data sources" placeholder="Find data by topic, source or name…" value={q} onChange={(e) => { setQ(e.target.value); set('page', null) }} />
        </div>
        {details ? <select className="select" style={{ width: 'auto' }} value={layer} onChange={(e) => set('layer', e.target.value || null)} aria-label="Layer">
          <option value="">All layers</option>
          {layers.map((l) => <option key={l} value={l}>{LAYER_LABEL[l] || l}</option>)}
        </select> : null}
        <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
          <option value="best">Recommended first</option>
          <option value="name">Name</option>
          <option value="rows">Most rows</option>
          <option value="updated">Recently updated</option>
        </select>
        <span className="spacer" />
        <button className="btn" aria-pressed={details} onClick={() => setDetails(!details)}><Icon name={details ? 'report' : 'table'} size={15} />{details ? 'Simple view' : 'Technical details'}</button>
        {details ? <label className="check" title="Raw per-file drops and test copies are hidden by default">
          <button className={`switch${showAll ? ' on' : ''}`} onClick={() => set('all', showAll ? null : '1')} aria-pressed={showAll} aria-label="Include raw and test tables" />
          Include raw and test tables
        </label> : null}
      </div>
      <div className="row-wrap" style={{ marginBottom: 18 }}>
        <button className={`chip${!domain ? ' on' : ''}`} onClick={() => set('domain', null)}>All areas <span className="n">{scoped.length}</span></button>
        {domains.map((d) => (
          <button key={d} className={`chip${domain === d ? ' on' : ''}`} onClick={() => set('domain', domain === d ? null : d)}>
            <Icon name={DOMAIN_ICON[d] || 'database'} size={14} />{DOMAIN_LABEL[d]}<span className="n">{scoped.filter((t) => t.domains.includes(d)).length}</span>
          </button>
        ))}
      </div>

      {catalog.error ? <ErrorNote message={catalog.error} onRetry={catalog.reload} /> : null}
      <div className="section-head"><h2>{shown.length} data sources</h2>{domain || layer || q ? <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setParams({ scope }) }}>Clear filters</button> : null}</div>
      {!details ? <div className="grid-cards">{!catalog.data && !catalog.error ? [0, 1, 2].map((i) => <Skeleton height={190} key={i} />) : visible.map((t) => <article className="card source-card" key={t.id}>
        <div className="row-wrap"><span className="badge">{DOMAIN_LABEL[t.primaryDomain] || 'Other'}</span>{t.hidden ? <span className="badge warning">Raw file / test copy</span> : null}<span className="spacer" /><StatusBadge status={t.freshness?.status || 'unknown'} /></div>
        <h3><Link to={`/data/${encodeURIComponent(t.id)}`}>{t.label}</Link></h3>
        <p>{t.source || 'Connected warehouse'} · {t.columns} fields</p>
        {t.recommendedForReporting ? <span className="badge good">Current reporting source</span> : null}
        {t.historicalWindow ? <p className="small muted">Fixed range: {t.historicalWindow.from} to {t.historicalWindow.to}. {t.currentSourceId ? <Link className="link" to={`/data/${encodeURIComponent(t.currentSourceId)}`}>Open current source</Link> : null}</p> : null}
        <p className="small muted">{t.freshness?.lastLoad ? `Updated ${timeAgo(t.freshness.lastLoad)}` : 'Update time not yet confirmed'}</p>
        <details className="source-id"><summary>Source identity</summary><code>{t.id}</code><LayerBadge layer={t.layer} /></details>
        <Link className="report-open" to={`/data/${encodeURIComponent(t.id)}`}>Explore this data<Icon name="arrowRight" size={15} /></Link>
      </article>)}</div> : <div className="card" style={{ overflowX: 'auto' }}>
        {!catalog.data && !catalog.error ? <div className="card-pad stack">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={36} />)}</div> : (
          <table className="list">
            <thead>
              <tr>
                <th>Table</th>
                <th>Layer</th>
                <th>Area</th>
                <th className="r">Rows</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t.id} onClick={() => navigate(`/data/${encodeURIComponent(t.id)}`)} style={{ cursor: 'pointer' }}>
                  <td style={{ maxWidth: 520 }}>
                    <div className="row" style={{ gap: 10 }}>
                      <Icon name={t.type === 'VIEW' ? 'layers' : 'table'} size={16} className="faint" />
                      <div style={{ minWidth: 0 }}>
                        <Link to={`/data/${encodeURIComponent(t.id)}`} className="title" onClick={(e) => e.stopPropagation()}>{t.label}</Link>
                        <div className="faint mono ellipsis" style={{ fontSize: 11.5 }}>{t.database}.{t.schema}.{t.name}</div>
                      </div>
                    </div>
                  </td>
                  <td><LayerBadge layer={t.layer} />{t.hidden ? <span className="badge" style={{ marginLeft: 6 }}>hidden</span> : null}</td>
                  <td className="muted small">{t.domains.slice(0, 2).map((d) => DOMAIN_LABEL[d] || d).join(', ') || '—'}</td>
                  <td className="r">{t.rowCount !== null ? formatNumber(t.rowCount) : t.freshness?.rows != null ? formatNumber(t.freshness.rows) : <span className="faint">—</span>}</td>
                  <td>
                    {t.freshness?.lastLoad ? <span className="fresh"><span className={`dot ${t.freshness.status}`} />{timeAgo(t.freshness.lastLoad)}</span> : <span className="faint small">{t.freshness ? 'No load time' : 'Not checked'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>}
      {catalog.data && !shown.length ? <Empty title="No sources match">Clear filters or choose All connected data.</Empty> : null}
      {pages > 1 ? <div className="pagination"><button className="btn" disabled={current === 1} onClick={() => set('page', String(current - 1))}>Previous</button><span>Page {current} of {pages}</span><button className="btn" disabled={current === pages} onClick={() => set('page', String(current + 1))}>Next</button></div> : null}
    </div>
  )
}
