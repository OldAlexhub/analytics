import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useApi } from '../lib/api'
import type { ReportSummary } from '../lib/types'
import { Icon } from '../components/Icon'
import { ReportCard } from '../components/ReportCard'
import { Empty, ErrorNote, Skeleton } from '../components/ui'
import { usePins } from '../lib/prefs'

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') || 'All'
  const kind = params.get('kind') || 'curated'
  const q = params.get('q') || ''
  const status = params.get('status') || 'all'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const pins = usePins()
  const reports = useApi<{ reports: ReportSummary[] }>('/reports')
  useEffect(() => { document.title = 'Reports · Compass Analytics' }, [])
  const all = reports.data?.reports || []
  const set = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key !== 'page') next.delete('page'); setParams(next, { replace: true }) }
  const inLibrary = all.filter((r) => kind === 'all' || (kind === 'pinned' ? pins.some((p) => p.kind === 'report' && p.id === r.id) : (r.origin || 'curated') === kind))
  const categories = [...new Set(inLibrary.map((r) => r.category))].sort()
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = inLibrary.filter((r) => category === 'All' || r.category === category)
    .filter((r) => status === 'all' || (status === 'ready' ? r.available && !r.partial : !r.available || r.partial))
    .filter((r) => words.every((w) => `${r.title} ${r.description} ${r.tags.join(' ')} ${r.category}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.available) - Number(a.available) || Number(!!b.featured) - Number(!!a.featured) || a.title.localeCompare(b.title))
  const pages = Math.max(1, Math.ceil(shown.length / 18))
  const current = Math.min(page, pages)
  return <div className="page">
    <div className="page-head"><div><div className="eyebrow">Find your next answer</div><h1>Report library</h1><p>Start with a ready-made dashboard, or explore an overview of any connected data source.</p></div><Link className="btn btn-gold" to="/explore"><Icon name="plus" size={16} />Create a view</Link></div>
    <div className="library-tabs" aria-label="Report collection">{[
      ['curated', 'Ready-made reports', all.filter((r) => r.origin !== 'generated').length],
      ['generated', 'Source overviews', all.filter((r) => r.origin === 'generated').length],
      ['pinned', 'Pinned reports', all.filter((r) => pins.some((p) => p.kind === 'report' && p.id === r.id)).length],
      ['all', 'All reports', all.length],
    ].map(([id, label, count]) => <button key={id} className={kind === id ? 'on' : ''} aria-pressed={kind === id} onClick={() => { const next = new URLSearchParams(params); next.set('kind', String(id)); next.delete('category'); next.delete('page'); setParams(next) }}>{label}<span>{count}</span></button>)}</div>
    {kind === 'generated' ? <div className="note"><Icon name="info" size={18} /><span>Created automatically from connected data. Each overview shows its source and calculation rules. Review these before treating a record count or average as a business KPI.</span></div> : null}
    <div className="library-toolbar">
      <div className="input-icon"><Icon name="search" size={16} /><input className="input" aria-label="Search reports" placeholder="Search by topic, question or report name…" value={q} onChange={(e) => set('q', e.target.value)} /></div>
      <select className="select" aria-label="Report area" value={category} onChange={(e) => set('category', e.target.value)}><option value="All">All business areas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
      <select className="select" aria-label="Report availability" value={status} onChange={(e) => set('status', e.target.value)}><option value="all">Any availability</option><option value="ready">All charts ready</option><option value="attention">Needs attention</option></select>
      {q || category !== 'All' || status !== 'all' ? <button className="btn btn-ghost" onClick={() => setParams({ kind })}>Clear filters</button> : null}
    </div>
    {reports.error ? <ErrorNote message={reports.error} onRetry={reports.reload} /> : null}
    <div className="section-head"><h2>{kind === 'curated' ? 'Built around your business' : kind === 'generated' ? 'Explore your connected sources' : kind === 'pinned' ? 'Your go-to reports' : 'Every report'}</h2><span className="muted small" role="status">{shown.length} reports</span></div>
    <div className="grid-cards">{!reports.data && !reports.error ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={220} />) : shown.slice((current - 1) * 18, current * 18).map((r) => <ReportCard key={r.id} report={r} />)}</div>
    {reports.data && !shown.length ? <Empty title={kind === 'pinned' ? 'Keep your favorites close' : 'No reports match'}>{kind === 'pinned' ? 'Pin a report to find it here and on your home page.' : 'Try fewer filters or search across All reports.'}</Empty> : null}
    {pages > 1 ? <div className="pagination"><button className="btn" disabled={current === 1} onClick={() => set('page', String(current - 1))}>Previous</button><span>Page {current} of {pages}</span><button className="btn" disabled={current === pages} onClick={() => set('page', String(current + 1))}>Next</button></div> : null}
  </div>
}
