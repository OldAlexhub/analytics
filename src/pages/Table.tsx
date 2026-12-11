import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api, exploreLink, useApi, useQuery } from '../lib/api'
import type { ColumnInfo, ColumnStats, Profile, QuerySpec, Relationship, TableDetail } from '../lib/types'
import { dateRangeText, formatNumber, prettyDate, prettyDateTime, timeAgo } from '../lib/format'
import { isPinned, remember, togglePin, usePins } from '../lib/prefs'
import { Icon } from '../components/Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { Tile } from '../components/Tile'
import { DataTable } from '../components/DataTable'
import { Empty, ErrorNote, LayerBadge, LoadSparkline, Skeleton, Spinner, StatusBadge } from '../components/ui'
import { STATUS_TEXT } from '../lib/labels'
import { toast } from '../lib/stores'
import { SourceScopeNote } from '../components/SourceScopeNote'
import { SourceLayers } from '../components/SourceLayers'

type Tab = 'overview' | 'columns' | 'preview' | 'connections' | 'freshness'
const ROLE_ICON: Record<string, string> = { date: 'calendar', measure: 'hash', key: 'key', dimension: 'text', flag: 'toggle', text: 'text' }
const ROLE_LABEL: Record<string, string> = { date: 'Date', measure: 'Number', key: 'Identifier', dimension: 'Category', flag: 'Yes / no', text: 'Text' }

export default function TablePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const table = useApi<TableDetail>(`/tables/${encodeURIComponent(id)}`)
  const [profileFresh, setProfileFresh] = useState(false)
  const profile = useApi<Profile>(`/tables/${encodeURIComponent(id)}/profile${profileFresh ? '?refresh=1' : ''}`, { maxAgeMs: 30 * 60_000 })
  usePins()
  const t = table.data

  useEffect(() => {
    if (!t) return
    document.title = `${t.label} · Compass Analytics`
    remember({ kind: 'table', id: t.id, title: t.label, subtitle: `${t.schema}.${t.name}` })
  }, [t])

  if (table.error) return <div className="page"><ErrorNote message={table.error} onRetry={table.reload} /></div>
  if (!t) return <div className="page"><Skeleton height={34} width={360} /><Skeleton height={18} width={480} style={{ margin: '10px 0 24px' }} /><Skeleton height={300} style={{ borderRadius: 14 }} /></div>

  const setTab = (next: Tab) => { const p = new URLSearchParams(params); p.set('tab', next); p.delete('column'); setParams(p, { replace: true }) }
  const pinned = isPinned('table', t.id)
  const f = t.freshness
  const base: QuerySpec = { table: t.id, ...(t.versionKeys && t.ingestionColumn ? { latest: { keys: t.versionKeys, orderBy: t.ingestionColumn } } : {}) }
  const visibleCols = t.columns.filter((c) => !c.system)
  const tabs: { id: Tab; label: string; icon: string; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: 'chart' },
    { id: 'columns', label: 'Columns', icon: 'columns', count: visibleCols.length },
    { id: 'preview', label: 'Preview', icon: 'table' },
    { id: 'connections', label: 'Connections', icon: 'link', count: t.relationships.length },
    { id: 'freshness', label: 'Freshness', icon: 'pulse' },
  ]

  return (
    <div className="page">
      <div className="crumbs"><Link to="/data">Data catalog</Link><Icon name="chevronRight" size={12} /><Link to={`/data?domain=${t.primaryDomain}`}>{t.primaryDomain[0].toUpperCase() + t.primaryDomain.slice(1)}</Link></div>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <div className="row" style={{ gap: 14, flex: 1, minWidth: 300, alignItems: 'flex-start' }}>
          <div className="icon-tile"><Icon name={DOMAIN_ICON[t.primaryDomain] || 'database'} size={20} /></div>
          <div style={{ minWidth: 0 }}>
            <div className="row-wrap"><h1>{t.label}</h1><LayerBadge layer={t.layer} dataLayer={t.dataLayer} />{t.source ? <span className="badge">{t.source}</span> : null}</div>
            <div className="mono faint" style={{ marginTop: 4 }}>{t.database}.{t.schema}.{t.name} · {t.type === 'VIEW' ? 'view' : 'table'}</div>
            <div className="row-wrap small muted" style={{ marginTop: 8 }}>
              {f?.lastLoad ? <span className="fresh"><span className={`dot ${f.status}`} />Updated {timeAgo(f.lastLoad)} · {f.cadence.toLowerCase()}</span> : <span className="faint">{f ? STATUS_TEXT[f.status] : 'Freshness not checked yet'}</span>}
              {f?.rows != null ? <span>· {formatNumber(f.rows)} rows</span> : null}
              {f?.dataFrom ? <span>· covers {dateRangeText(f.dataFrom, f.dataTo)}</span> : null}
            </div>
          </div>
        </div>
        <div className="row">
          <button className={`btn${pinned ? ' on' : ''}`} onClick={() => togglePin({ kind: 'table', id: t.id, title: t.label, subtitle: `${t.schema}.${t.name}` })}><Icon name="pin" size={16} />{pinned ? 'Pinned' : 'Pin'}</button>
          <Link className="btn btn-primary" to={exploreLink({ ...base, columns: visibleCols.slice(0, 12).map((c) => `t0.${c.name}`), limit: 500 }, 'table')}><Icon name="compass" size={16} />Explore</Link>
        </div>
      </div>
      <SourceScopeNote table={t} />
      <SourceLayers sources={[t]} details />
      {t.recommendedForReporting ? <div className="note" style={{ marginBottom: 16 }}><Icon name="checkCircle" size={16} /><span>Current reporting source. Reports use this regularly loaded feed directly instead of its fixed historical view.</span></div> : null}
      {t.versionKeys ? (
        <div className="note" style={{ marginBottom: 16 }}><Icon name="layers" size={16} /><span>This feed keeps a full copy of every load. Compass counts only the newest version of each record (by <b>{t.versionKeys.join(', ')}</b>), so totals are not inflated.</span></div>
      ) : null}

      <div className="tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} className={`tab${tab === x.id ? ' on' : ''}`} onClick={() => setTab(x.id)}>
            <Icon name={x.icon} size={15} />{x.label}{x.count !== undefined ? <span className="faint small">{x.count}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'overview' ? <OverviewTab profile={profile.data} loading={profile.loading} error={profile.error} retry={profile.reload} tableId={t.id} /> : null}
      {tab === 'columns' ? <ColumnsTab table={t} profile={profile.data} loading={profile.loading} focus={params.get('column')} onRefresh={() => setProfileFresh(true)} /> : null}
      {tab === 'preview' ? <PreviewTab table={t} base={base} /> : null}
      {tab === 'connections' ? <ConnectionsTab table={t} /> : null}
      {tab === 'freshness' ? <FreshnessTab table={t} /> : null}
    </div>
  )
}

function OverviewTab({ profile, loading, error, retry, tableId }: { profile?: Profile; loading: boolean; error?: string; retry: () => void; tableId: string }) {
  if (error) return <ErrorNote message={error} onRetry={retry} />
  if (!profile) {
    return (
      <div className="stack">
        {loading ? <Spinner label="Reading the table to build an overview… this takes a few seconds the first time." /> : null}
        <div className="grid-12">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={100} style={{ gridColumn: 'span 3', borderRadius: 14 }} />)}<Skeleton height={280} style={{ gridColumn: 'span 12', borderRadius: 14 }} /></div>
      </div>
    )
  }
  const tiles = profile.suggestions.tiles
  if (!tiles.length) return <Empty icon="chart" title="Nothing to chart yet">This table has no numbers, dates or categories to summarize. Try the Preview tab.</Empty>
  return (
    <div className="grid-12">
      {tiles.map((tile) => <Tile key={tile.id} id={`${tableId}:${tile.id}`} className={`span-${tile.size}`} title={tile.title} type={tile.type} spec={tile.spec} />)}
    </div>
  )
}

function statLine(c: ColumnInfo, s: ColumnStats | undefined) {
  if (!s) return null
  const parts: string[] = []
  if (s.distinct !== undefined) parts.push(`${formatNumber(s.distinct)} distinct`)
  if (c.role === 'measure' && s.sum !== undefined) parts.push(`total ${formatNumber(s.sum)}`)
  if (c.role === 'measure' && s.avg !== undefined) parts.push(`avg ${formatNumber(s.avg)}`)
  if (s.min !== undefined && s.min !== null) {
    const show = (v: unknown) => (c.role === 'date' ? prettyDate(String(v).slice(0, 10)) : typeof v === 'number' ? formatNumber(v) : String(v))
    parts.push(`${show(s.min)} → ${show(s.max)}`)
  }
  if (s.trueCount !== undefined && s.nonNull) parts.push(`${Math.round((s.trueCount / s.nonNull) * 100)}% yes`)
  return parts.join(' · ')
}

function ColumnsTab({ table, profile, loading, focus, onRefresh }: { table: TableDetail; profile?: Profile; loading: boolean; focus: string | null; onRefresh: () => void }) {
  const [q, setQ] = useState('')
  const [showSystem, setShowSystem] = useState(false)
  const stats = new Map((profile?.columns || []).map((c) => [c.name, c.stats]))
  const cols = table.columns.filter((c) => (showSystem || !c.system) && (!q || `${c.label} ${c.name}`.toLowerCase().includes(q.toLowerCase())))
  useEffect(() => {
    if (focus) document.getElementById(`col-${focus}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focus, profile])
  const rows = profile?.rowCount || 0
  return (
    <div className="stack">
      <div className="row-wrap">
        <div className="input-icon" style={{ width: 300 }}><Icon name="search" size={15} /><input className="input" placeholder="Find a column" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <label className="check"><input type="checkbox" checked={showSystem} onChange={(e) => setShowSystem(e.target.checked)} />Show load and system columns</label>
        <span className="spacer" />
        {loading ? <Spinner label="Profiling…" /> : profile ? <span className="faint small">Profiled {timeAgo(profile.profiledAt)} · {formatNumber(rows)} rows</span> : null}
        {profile ? <button className="btn btn-sm" onClick={onRefresh}><Icon name="refresh" size={14} />Re-profile</button> : null}
      </div>
      <div className="col-grid">
        {cols.map((c) => {
          const s = stats.get(c.name)
          const filled = s?.nullPct !== undefined ? 1 - s.nullPct : null
          return (
            <div key={c.name} id={`col-${c.name}`} className="card col-card" style={focus === c.name ? { borderColor: 'var(--brand-strong)', boxShadow: '0 0 0 1px var(--brand-strong) inset' } : undefined}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <Icon name={ROLE_ICON[c.role] || 'text'} size={16} className="faint" />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h4 className="ellipsis">{c.label}</h4>
                  <div className="faint mono ellipsis" style={{ fontSize: 11.5 }}>{c.name} · {c.dataType}{c.maxLength && c.maxLength > 0 ? `(${c.maxLength})` : c.maxLength === -1 ? '(max)' : ''}</div>
                </div>
                <span className="badge">{ROLE_LABEL[c.role] || c.role}</span>
              </div>
              {filled !== null ? (
                <div className="row small muted" title={`${formatNumber(s?.nonNull ?? 0)} of ${formatNumber(rows)} rows have a value`}>
                  <span style={{ width: 74 }}>{Math.round(filled * 100)}% filled</span>
                  <div className="bar-mini" style={{ flex: 1 }}><span style={{ width: `${filled * 100}%` }} /></div>
                </div>
              ) : !profile && loading ? <Skeleton height={10} /> : null}
              {statLine(c, s) ? <div className="small muted">{statLine(c, s)}</div> : null}
              {s?.top?.length ? (
                <div className="top-values">
                  {s.top.slice(0, 5).map((v) => (
                    <div key={String(v.value)}>
                      <span className="ellipsis" title={String(v.value ?? 'Not set')}>{v.value === null || v.value === '' ? <span className="faint">Not set</span> : String(v.value)}</span>
                      <div className="bar-mini"><span style={{ width: `${(v.count / (s.top![0].count || 1)) * 100}%` }} /></div>
                      <span className="faint num" style={{ textAlign: 'right' }}>{formatNumber(v.count)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PreviewTab({ table, base }: { table: TableDetail; base: QuerySpec }) {
  const cols = table.columns.filter((c) => !c.system).slice(0, 30)
  const spec: QuerySpec = { ...base, columns: cols.map((c) => `t0.${c.name}`), sort: table.primaryDate ? [{ field: `t0.${table.primaryDate}`, dir: 'desc' }] : [], limit: 100 }
  const q = useQuery(spec)
  return (
    <div className="stack">
      <div className="row small muted">
        <span>{table.primaryDate ? `The 100 most recent rows by ${table.columns.find((c) => c.name === table.primaryDate)?.label}` : 'The first 100 rows'}{table.versionKeys ? ', newest version of each record' : ''}.</span>
        <span className="spacer" />
        <Link className="btn btn-sm" to={exploreLink({ ...spec, limit: 1000 }, 'table')}><Icon name="compass" size={14} />Filter and sort in Explore</Link>
      </div>
      {q.error ? <ErrorNote message={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton height={360} style={{ borderRadius: 10 }} /> : <DataTable columns={q.data.columns} rows={q.data.rows} maxHeight="65vh" />}
    </div>
  )
}

function ConnectionsTab({ table }: { table: TableDetail }) {
  const navigate = useNavigate()
  const [checks, setChecks] = useState<Record<string, Relationship['verification'] | 'checking' | 'failed'>>({})
  const verify = async (rel: Relationship) => {
    setChecks((c) => ({ ...c, [rel.id]: 'checking' }))
    try {
      const v = await api<Relationship['verification']>('/relationships/verify', { body: { id: rel.id } })
      setChecks((c) => ({ ...c, [rel.id]: v }))
    } catch (e) {
      setChecks((c) => ({ ...c, [rel.id]: 'failed' }))
      toast((e as Error).message)
    }
  }
  if (!table.relationships.length) return <Empty icon="link" title="No connections found">Compass could not find columns that link this table to others (like a provider ID, plate, VIN or toll tag).</Empty>
  const keep = table.columns.filter((c) => !c.system).slice(0, 8)
  return (
    <div className="stack">
      <p className="muted small">Compass links tables by key columns (like <span className="mono">providerId</span> → providers) and by business identifiers (plates, VINs, toll tags). Check a link to measure how well the values actually match.</p>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="list">
          <thead><tr><th>This table</th><th /><th>Connects to</th><th>How</th><th>Match</th><th /></tr></thead>
          <tbody>
            {table.relationships.map((rel) => {
              const check = checks[rel.id] ?? rel.verification
              const v = check && typeof check === 'object' ? check : null
              const joinSpec: QuerySpec = {
                table: table.id,
                ...(table.versionKeys && table.ingestionColumn ? { latest: { keys: table.versionKeys, orderBy: table.ingestionColumn } } : {}),
                joins: [{ table: rel.other, type: 'left', on: [{ left: `t0.${rel.column}`, right: rel.otherColumn }] }],
                columns: keep.map((c) => `t0.${c.name}`),
                limit: 500,
              }
              return (
                <tr key={rel.id}>
                  <td className="mono small">{rel.column}</td>
                  <td className="faint"><Icon name="arrowRight" size={14} /></td>
                  <td>
                    <Link to={`/data/${encodeURIComponent(rel.other)}?tab=connections`} className="title">{rel.otherLabel}</Link> <LayerBadge layer={rel.otherLayer} dataLayer={rel.otherDataLayer} />
                    <div className="faint mono" style={{ fontSize: 11.5 }}>{rel.other.split('.').slice(1).join('.')} · {rel.otherColumn}</div>
                  </td>
                  <td className="small muted" style={{ maxWidth: 280 }}>{rel.source === 'declared' ? 'Declared key' : rel.kind === 'shared' ? 'Same identifier' : 'Looks like a lookup'}<div className="faint tiny">{rel.reason}</div></td>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>
                    {check === 'checking' ? <Spinner label="Checking…" /> : v ? (
                      <span title={`${formatNumber(v.matched)} of ${formatNumber(v.sampled)} sampled values found; ${v.targetUnique ? 'each value appears once on the other side' : 'values repeat on the other side, so a join can duplicate rows'}`}>
                        <StatusBadge status={v.matchRate >= 0.9 ? 'fresh' : v.matchRate >= 0.5 ? 'aging' : 'stale'} label={`${Math.round(v.matchRate * 100)}% match`} />
                        {!v.targetUnique ? <div className="faint tiny" style={{ marginTop: 3 }}>repeats on the other side</div> : null}
                      </span>
                    ) : <button className="btn btn-sm" onClick={() => verify(rel)}>Check</button>}
                  </td>
                  <td className="r"><button className="btn btn-ghost btn-sm" onClick={() => navigate(exploreLink(joinSpec, 'table'))} title="Open both tables together in Explore"><Icon name="compass" size={14} />Combine</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function FreshnessTab({ table }: { table: TableDetail }) {
  const f = table.freshness
  if (!f) return <Empty icon="clock" title="Not checked yet">Compass checks every table in the background. Come back in a minute.</Empty>
  if (f.error) return <ErrorNote message={`Freshness could not be read: ${f.error}`} />
  const recent = [...f.history].reverse().slice(0, 14)
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
      <section className="card card-pad stack">
        <div className="row"><StatusBadge status={f.status} /><span className="muted small">{f.cadence}</span></div>
        <div>
          <div className="faint small">Last updated</div>
          <div style={{ fontSize: 24, fontWeight: 650 }}>{f.lastLoad ? timeAgo(f.lastLoad) : 'Not recorded'}</div>
          {f.lastLoad ? <div className="muted small">{prettyDateTime(f.lastLoad)}</div> : null}
        </div>
        <dl className="kv">
          <dt>Rows</dt><dd>{f.rows != null ? formatNumber(f.rows) : '—'}</dd>
          <dt>First load</dt><dd>{f.firstLoad ? prettyDateTime(f.firstLoad) : '—'}</dd>
          <dt>Load time column</dt><dd className="mono">{f.loadColumn || '—'}</dd>
          <dt>Data covers</dt><dd>{f.dataFrom ? `${dateRangeText(f.dataFrom, f.dataTo)} (${f.dataColumn})` : '—'}</dd>
          <dt>Checked</dt><dd>{timeAgo(f.checkedAt)}</dd>
        </dl>
      </section>
      <section className="card card-pad stack">
        <h3 style={{ fontSize: 14, fontWeight: 600 }}>Loads over the last 60 days</h3>
        <LoadSparkline history={f.history} height={64} />
        <p className="faint small">Each bar is a day; gray means nothing arrived. Status compares the last load with this table's usual rhythm.</p>
        {recent.length ? (
          <table className="data">
            <thead><tr><th>Day</th><th className="r">Rows loaded</th></tr></thead>
            <tbody>{recent.map((h) => <tr key={h.date}><td>{prettyDate(h.date)}</td><td className="r">{formatNumber(h.rows)}</td></tr>)}</tbody>
          </table>
        ) : <p className="muted small">No loads in the last 60 days.</p>}
      </section>
    </div>
  )
}
