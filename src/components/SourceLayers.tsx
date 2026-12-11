import { Link } from 'react-router'
import { useApi } from '../lib/api'
import { dataLayerOf } from '../lib/layers'
import type { QuerySpec, SourceInfo, TableLite } from '../lib/types'
import { LayerBadge } from './ui'

/** Keep every queried source visible, including joined tables and unknown stages. */
export function SourceLayers({ sources, spec, details = false }: { sources?: SourceInfo[]; spec?: QuerySpec; details?: boolean }) {
  const catalog = useApi<{ tables: TableLite[] }>(!sources?.length && spec ? '/catalog?all=1' : null)
  const ids = spec ? [...new Set([spec.table, ...(spec.joins || []).map((join) => join.table)])] : []
  const shown: SourceInfo[] = sources?.length ? sources : ids.map((id) => catalog.data?.tables.find((table) => table.id === id) || { id, label: id })
  if (!shown.length) return <div className="source-layers small muted">Source layer unconfirmed</div>
  return <div className="source-layers" aria-label="Data sources and layers">
    <div className="source-layers-heading">Source layers <span className="faint">· inferred from naming</span></div>
    <div className="source-layer-list">{shown.map((source) => <div className="source-layer-item" key={source.id}>
      <Link className="link source-layer-name" to={`/data/${encodeURIComponent(source.id)}`} title={source.id}>{source.label}</Link>
      <LayerBadge layer={source.layer} dataLayer={source.dataLayer} />
      {source.type === 'VIEW' ? <span className="badge">SQL view</span> : null}
      {details ? <div className="source-layer-evidence"><code>{source.id}</code><p>{dataLayerOf(source).detail}</p></div> : null}
    </div>)}</div>
  </div>
}

export function LayerGuide() {
  return <section className="layer-guide" aria-label="Understanding data layers">
    <div className="layer-guide-stages">
      <div><LayerBadge layer="Bronze" /><span>Data as received</span></div><span className="layer-arrow" aria-hidden="true">→</span>
      <div><LayerBadge layer="Silver" /><span>Intended for cleaned, standardized data</span></div><span className="layer-arrow" aria-hidden="true">→</span>
      <div><LayerBadge layer="Gold" /><span>Intended for business reporting</span></div>
    </div>
    <p>Layers describe preparation stages; update status describes recency. Here, layers are inferred from schema and table names, not verified pipeline runs or quality checks. A SQL view can use any layer. Missing or conflicting names appear as <strong>Layer unconfirmed</strong>.</p>
  </section>
}
