import { Link } from 'react-router'
import type { ReportSummary } from '../lib/types'
import { isPinned, togglePin, usePins } from '../lib/prefs'
import { Icon } from './Icon'
import { FreshLine, LayerBadge } from './ui'
import { layerKey } from '../lib/layers'

export function ReportCard({ report }: { report: ReportSummary }) {
  usePins() // re-render when pins change
  const pinned = isPinned('report', report.id)
  const layers = [...new Map(report.freshness.sources.map((source) => [layerKey(source), source])).values()]
  const fresh = report.freshness.sources.length
    ? { lastLoad: report.freshness.lastUpdated, status: report.freshness.status, cadence: '', dataFrom: null, dataTo: null, rows: null }
    : null
  return (
    <article className="card report-card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="icon-tile"><Icon name={report.icon} size={20} /></div>
        <span className="spacer" />
        <button
          className={`btn btn-ghost btn-icon btn-sm${pinned ? ' on' : ''}`}
          title={pinned ? 'Unpin' : 'Pin report'}
          aria-pressed={pinned}
          aria-label={pinned ? 'Unpin report' : 'Pin report'}
          onClick={(e) => { e.preventDefault(); togglePin({ kind: 'report', id: report.id, title: report.title, subtitle: report.category }) }}
        >
          <Icon name="pin" size={15} />
        </button>
      </div>
      <div>
        <h3><Link to={`/reports/${report.id}`}>{report.title}</Link></h3>
        <p style={{ marginTop: 4 }}>{report.description}</p>
      </div>
      <div className="report-meta"><span>{report.readyTileCount ?? report.tileCount} charts ready</span><span>{report.origin === 'generated' ? 'Auto-generated' : 'Ready-made'}</span>{report.partial ? <span className="badge warning">Partial data</span> : null}</div>
      <div className="row-wrap" aria-label="Report source layers">{layers.map((source) => <LayerBadge key={layerKey(source)} layer={source.layer} dataLayer={source.dataLayer} />)}{layers.some((source) => layerKey(source) !== 'Unknown') ? <span className="tiny muted">Inferred from naming</span> : null}</div>
      <div className="foot">
        <span className="badge">{report.category}</span>
        {report.available ? <FreshLine fresh={fresh} /> : <span>Data not available</span>}
      </div>
      <Link className="report-open" to={`/reports/${report.id}`}>{report.available ? 'Open report' : 'View missing sources'}<Icon name="arrowRight" size={15} /></Link>
    </article>
  )
}
