import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../lib/api'
import type { Overview } from '../lib/types'
import { greeting, prettyDateTime, timeAgo } from '../lib/format'
import { rememberQuestion, usePins, useRecents } from '../lib/prefs'
import { Icon } from '../components/Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { ReportCard } from '../components/ReportCard'
import { ErrorNote, LayerBadge, Skeleton, StatusBadge } from '../components/ui'
import { useSavedViews } from '../lib/saved'
import { exploreLink } from '../lib/api'

const AREAS = [
  { id: 'tolls', category: 'Tolls', blurb: 'Spend, plazas, exceptions and refunds' },
  { id: 'vehicles', category: 'Vehicles', blurb: 'Fleet status, mileage and trips' },
  { id: 'providers', category: 'Providers', blurb: 'Directory, fines and bonuses' },
  { id: 'operators', category: 'Operators', blurb: 'Roster, onboarding and divisions' },
]

export function Home() {
  const navigate = useNavigate()
  const overview = useApi<Overview>('/overview')
  const pins = usePins()
  const recents = useRecents()
  const views = useSavedViews()
  const [q, setQ] = useState('')
  const data = overview.data

  const ask = (text: string) => {
    const t = text.trim()
    if (!t) return
    rememberQuestion(t)
    navigate(`/search?q=${encodeURIComponent(t)}`)
  }

  const reports = data?.reports || []
  const featured = reports.filter((r) => r.featured && r.available).slice(0, 4)
  const tracked = data ? data.freshness.counts.fresh + data.freshness.counts.aging + data.freshness.counts.stale : 0
  const saved = [...pins.map((p) => ({ ...p, pinned: true })), ...recents.filter((r) => !pins.some((p) => p.kind === r.kind && p.id === r.id)).map((r) => ({ ...r, pinned: false }))].slice(0, 8)

  return (
    <div className="page">
      <section className="hero">
        <div className="eyebrow">Your business, made clear</div>
        <h1>{greeting()}. What would you like to know?</h1>
        <p>Find an answer, explore a report, or make a chart of your own.</p>
        <form className="ask-box" onSubmit={(e) => { e.preventDefault(); ask(q) }}>
          <Icon name="sparkle" size={20} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question, like “toll spend by division”" aria-label="Ask a question" />
          <button className="btn btn-gold" type="submit"><Icon name="arrowRight" size={16} />Ask</button>
        </form>
        <div className="examples">
          {(data?.examples || []).slice(0, 3).map((x) => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}
        </div>
      </section>

      <section className="start-actions" aria-label="Choose where to start">
        {[
          { to: '/reports', icon: 'report', title: 'Open a report', text: 'Ready-made answers to everyday business questions.', cta: 'Browse the library' },
          { to: '/explore', icon: 'chart', title: 'Create your own view', text: 'Choose your data. We’ll help you turn it into a chart.', cta: 'Start exploring' },
          { to: '/saved', icon: 'pin', title: 'Pick up where you left off', text: 'Your saved charts and filters, together in one place.', cta: views.length ? `${views.length} saved view${views.length === 1 ? '' : 's'}` : 'My saved views' },
        ].map((a) => <Link key={a.to} className="card start-action" to={a.to}><div className="icon-tile"><Icon name={a.icon} size={22} /></div><h2>{a.title}</h2><p>{a.text}</p><span>{a.cta}<Icon name="arrowRight" size={16} /></span></Link>)}
      </section>

      {views.length ? <section className="section"><div className="section-head"><h2>Continue with a saved view</h2><Link className="more" to="/saved">All saved views <Icon name="arrowRight" size={14} /></Link></div><div className="saved-shortcuts">{views.slice(0, 3).map((v) => <Link className="card" to={exploreLink(v.spec, v.chart)} key={v.id}><Icon name="chart" size={19} /><span>{v.title}</span><Icon name="arrowRight" size={15} /></Link>)}</div></section> : null}

      {overview.error ? <div style={{ marginTop: 20 }}><ErrorNote message={overview.error} onRetry={overview.reload} /></div> : null}

      <section className="section">
        <div className="stat-row">
          <Link to="/reports?kind=all" className="mini-stat">
            <span className="l"><Icon name="report" size={14} />Reports ready</span>
            <span className="v">{data ? reports.filter((r) => r.available).length : '–'}</span>
          </Link>
          <Link to="/data" className="mini-stat">
            <span className="l"><Icon name="database" size={14} />Data sources</span>
            <span className="v">{data ? data.tables.visible.toLocaleString() : '–'}</span>
          </Link>
          <Link to="/health" className="mini-stat">
            <span className="l"><Icon name="checkCircle" size={14} />Up to date</span>
            <span className="v">{data ? `${data.freshness.counts.fresh} of ${tracked}` : '–'}</span>
          </Link>
          <Link to="/health" className="mini-stat" title={data?.freshness.lastLoad ? prettyDateTime(data.freshness.lastLoad) : undefined}>
            <span className="l"><Icon name="clock" size={14} />Newest data load</span>
            <span className="v">{data ? timeAgo(data.freshness.lastLoad) : '–'}</span>
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>A clear view of your business</h2>
          <Link to="/reports" className="more">All reports <Icon name="arrowRight" size={14} /></Link>
        </div>
        <div className="grid-cards home-featured">
          {!data ? [0, 1, 2, 3].map((i) => <Skeleton key={i} height={172} style={{ borderRadius: 14 }} />) : featured.map((r) => <ReportCard key={r.id} report={r} />)}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Browse by area</h2></div>
        <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {AREAS.map((a) => {
            const count = reports.filter((r) => r.category === a.category && r.available).length
            const tables = data?.domains.find((d) => d.id === a.id)?.tables
            return (
              <Link key={a.id} to={`/reports?kind=all&category=${a.category}`} className="card domain-card">
                <div className="icon-tile ink"><Icon name={DOMAIN_ICON[a.id]} size={20} /></div>
                <div style={{ minWidth: 0 }}>
                  <h3>{a.category}</h3>
                  <p>{a.blurb}</p>
                  <p style={{ marginTop: 2 }}>{count} report{count === 1 ? '' : 's'}{tables ? ` · ${tables} tables` : ''}</p>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="home-bottom grid" style={{ marginTop: 32 }}>
        <section className="card">
          <div className="card-head"><Icon name="pin" size={16} /><h2>Pinned and recent</h2></div>
          <div className="card-pad" style={{ paddingTop: 10 }}>
            {saved.length ? (
              <div className="stack" style={{ gap: 2 }}>
                {saved.map((s) => (
                  <Link key={`${s.kind}:${s.id}`} to={s.kind === 'report' ? `/reports/${s.id}` : `/data/${encodeURIComponent(s.id)}`} className="menu-item">
                    <Icon name={s.kind === 'report' ? 'report' : 'table'} size={16} />
                    <span className="ellipsis" style={{ fontWeight: 500 }}>{s.title}</span>
                    <span className="faint small ellipsis" style={{ marginLeft: 'auto', maxWidth: '40%' }}>{s.pinned ? 'Pinned' : s.subtitle}</span>
                  </Link>
                ))}
              </div>
            ) : <p className="muted small" style={{ padding: '8px 0' }}>Reports and tables you open show up here. Pin the ones you use most.</p>}
          </div>
        </section>
        <section className="card">
          <div className="card-head">
            <Icon name="pulse" size={16} /><h2>Latest data loads</h2>
            <Link to="/health" className="small muted" style={{ marginLeft: 'auto' }}>Data health →</Link>
          </div>
          <div className="card-pad" style={{ paddingTop: 10 }}>
            {!data ? <Skeleton height={160} /> : data.freshness.recent.length ? (
              <div className="stack" style={{ gap: 2 }}>
                {data.freshness.recent.map((r) => (
                  <Link key={r.id} to={`/data/${encodeURIComponent(r.id)}`} className="menu-item">
                    <span className={`dot ${r.status}`} />
                    <span className="ellipsis" style={{ fontWeight: 500 }}>{r.label}</span>
                    <LayerBadge layer={r.layer} dataLayer={r.dataLayer} />
                    <span className="faint small" style={{ marginLeft: 'auto' }} title={prettyDateTime(r.lastLoad)}>{timeAgo(r.lastLoad)}</span>
                  </Link>
                ))}
              </div>
            ) : data.freshness.progress.running ? <p className="muted small">Checking when each table was last loaded… ({data.freshness.progress.done} of {data.freshness.progress.total})</p> : <p className="muted small">No load times recorded yet.</p>}
            {data && data.freshness.counts.stale ? (
              <div style={{ marginTop: 12 }}><Link to="/health?status=stale"><StatusBadge status="stale" label={`${data.freshness.counts.stale} tables out of date`} /></Link></div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
