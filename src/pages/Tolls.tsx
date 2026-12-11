import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useApi } from '../lib/api'
import type { TollLookup, TollNetworkCoverage } from '../lib/types'
import { prettyDate } from '../lib/format'
import { rangeText, toRanges } from '../lib/tolls'
import { Icon } from '../components/Icon'
import { VehicleTolls } from '../components/VehicleTolls'
import { Empty, ErrorNote, LayerBadge, Skeleton } from '../components/ui'
import { TollCandidates, TollIssues } from '../components/TollCandidates'

/** Check one vehicle's tolls: by unit, plate, transponder or VIN, from a chosen date. */
export default function TollsPage() {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') || '').trim()
  const from = params.get('from') || ''
  const vehicleKey = params.get('vehicle') || ''
  const [refresh, setRefresh] = useState(0)
  const refreshQuery = refresh ? `&fresh=1&request=${refresh}` : ''
  const lookup = useApi<TollLookup>(q ? `/tolls/lookup?q=${encodeURIComponent(q)}${vehicleKey ? `&vehicle=${encodeURIComponent(vehicleKey)}` : ''}${refreshQuery}` : null, { maxAgeMs: 5 * 60_000 })
  const cover = useApi<{ coverage: Record<string, TollNetworkCoverage> }>(!q ? `/tolls/coverage${refresh ? `?fresh=1&request=${refresh}` : ''}` : null, { maxAgeMs: 5 * 60_000 })

  useEffect(() => { document.title = q ? `${q} tolls · Compass Analytics` : 'Toll lookup · Compass Analytics' }, [q])

  const asked = from ? { from, to: null, label: `since ${prettyDate(from)}` } : lookup.data?.window || null
  const vehicles = lookup.data?.vehicles || []

  return (
    <div className="page stack" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Toll lookup</h1>
          <p className="muted">Find tolls by unit, plate, transponder or VIN. See which transactions the source links to that vehicle and which connections need review.</p>
        </div>
        <button className="btn" onClick={() => setRefresh(Date.now())}><Icon name="refresh" size={15} />Refresh lookup</button>
      </div>

      <LookupForm key={`${q}|${from}`} q={q} from={from} onSubmit={(next, since) => setParams(since ? { q: next, from: since } : { q: next })} />
      <TollIssues issues={lookup.data?.issues} />
      {vehicleKey && (lookup.data?.candidates?.length || 0) > 1 ? <Link className="link" to={`/tolls?${new URLSearchParams({ q, ...(from ? { from } : {}) })}`}>Choose a different vehicle</Link> : null}

      {!q ? cover.error ? <ErrorNote message={cover.error} onRetry={() => setRefresh(Date.now())} /> : <CoverageCard coverage={cover.data?.coverage} /> : lookup.error ? <ErrorNote message={lookup.error} onRetry={() => setRefresh(Date.now())} />
        : !lookup.data ? <section className="card card-pad stack"><Skeleton height={40} width="40%" /><Skeleton height={60} /><Skeleton height={200} /></section>
          : lookup.data.needsSelection ? <TollCandidates query={q} candidates={lookup.data.candidates || []} from={from} />
          : vehicles.length ? vehicles.map((v) => <VehicleTolls key={`${q}|${from}|${v.key || v.vin || v.unit}|${refresh}`} vehicle={v} coverage={lookup.data!.coverage} asked={asked} />)
            : (
              <section className="card">
                <Empty icon="truck" title={`Nothing matches “${q}”`}>
                  No identity matched the sources that could be checked. Try a full VIN or transponder number, and include the state for a plate when known (for example, ABC123-TX).
                </Empty>
              </section>
            )}
    </div>
  )
}

function LookupForm({ q, from, onSubmit }: { q: string; from: string; onSubmit: (q: string, from: string) => void }) {
  const [text, setText] = useState(q)
  const [since, setSince] = useState(from)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) onSubmit(text.trim(), since)
  }
  return (
    <form className="card card-pad row-wrap" style={{ gap: 10, alignItems: 'flex-end' }} onSubmit={submit}>
      <label className="stack" style={{ gap: 6, flex: '1 1 280px' }}>
        <span className="small muted">Unit, plate, transponder or VIN</span>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 4587, XZB4638, 115753401010" autoFocus={!q} />
      </label>
      <label className="stack" style={{ gap: 6 }}>
        <span className="small muted">Since (optional)</span>
        <input type="date" className="input" value={since} onChange={(e) => setSince(e.target.value)} style={{ width: 170 }} />
      </label>
      <button className="btn btn-primary" type="submit" disabled={!text.trim()}><Icon name="search" size={15} />Look up</button>
    </form>
  )
}

/** What toll data the warehouse holds, before anything is looked up. */
function CoverageCard({ coverage }: { coverage?: Record<string, TollNetworkCoverage> }) {
  if (!coverage) return <section className="card card-pad"><Skeleton height={80} /></section>
  const year = new Date().getFullYear()
  return (
    <section className="card">
      <div className="card-head"><Icon name="calendar" size={16} /><h2>Toll data in the warehouse</h2></div>
      <div className="card-pad stack" style={{ gap: 14 }}>
        {Object.values(coverage).map((n) => (
          <div key={n.network}>
            <div style={{ fontWeight: 600 }}>{n.network}: {n.days.length ? toRanges(n.days).map((r) => rangeText(r, year)).join(', ') : 'no transaction dates observed'}</div>
            <div className="faint small" style={{ marginTop: 2 }}>
              {n.feeds.map((f, i) => <span key={f.id}>{i ? ' · ' : ''}{f.label} <LayerBadge layer={f.sourceTable?.layer} dataLayer={f.sourceTable?.dataLayer} />{f.status !== 'ok' ? ' · Coverage not fully checked' : ''}{f.lastLoad ? `, last imported ${prettyDate(f.lastLoad)}` : ''}</span>)}
            </div>
          </div>
        ))}
        <p className="muted small">These are dates found in transaction records. They do not prove that every file or toll has arrived. A date with no records can mean no activity, missing data, or a source that could not be read.</p>
      </div>
    </section>
  )
}
