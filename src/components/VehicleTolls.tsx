import { useState } from 'react'
import type { TollLookup, TollVehicle } from '../lib/types'
import { formatNumber, plural, prettyDate } from '../lib/format'
import type { NetworkCoverage, TollWindow } from '../lib/tolls'
import { clockText, rangeText, shortDay, startWindow, summarize, today, tollsCsv } from '../lib/tolls'
import { toast } from '../lib/stores'
import { Icon } from './Icon'
import { LayerBadge } from './ui'

const money = (n: number) => formatNumber(n, 'currency')
const SHOW = 100

/**
 * One vehicle's tolls across every toll feed, for a period the reader picks,
 * with the days that have toll data drawn out so a gap is never read as "no tolls".
 */
export function VehicleTolls({ vehicle, coverage, asked }: { vehicle: TollVehicle; coverage: TollLookup['coverage']; asked: TollLookup['window'] }) {
  const [win, setWin] = useState<TollWindow>(() => startWindow(vehicle, coverage, asked))
  const [all, setAll] = useState(false)
  const [view, setView] = useState<'linked' | 'review'>('linked')
  const s = summarize(vehicle, coverage, win)
  const displayed = view === 'review' ? s.review : s.linked
  const year = Number(win.to.slice(0, 4))
  const title = vehicle.identityKind === 'tag' ? `Transponder ${vehicle.tags[0]?.number || vehicle.transponders[0]?.number || ''}` : vehicle.unit ? `Unit ${vehicle.unit}` : vehicle.plate ? `Plate ${vehicle.plate}` : `Tag ${vehicle.tags[0]?.number ?? ''}`
  const period = win.to === today() ? `since ${prettyDate(win.from)}` : `${prettyDate(win.from)} – ${prettyDate(win.to)}`
  const last = s.linked[0]
  const askedWindow = asked?.from ? startWindow(vehicle, coverage, asked) : null

  const download = () => {
    const blob = new Blob([tollsCsv(displayed)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[^a-z0-9 _-]/gi, '')} ${view === 'review' ? 'needs review' : 'source-linked'} tolls ${win.from} to ${win.to}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    toast('CSV downloaded')
  }

  return (
    <section className="card answer">
      <div className="answer-head">
        <div className="icon-tile"><Icon name="truck" size={20} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h2>{title}</h2>
            {vehicle.status ? <span className="badge">{vehicle.status}</span> : null}
            {vehicle.archived ? <span className="badge">Archived</span> : null}
            {!vehicle.inFleet ? <span className="badge">Current fleet identity unconfirmed</span> : null}
          </div>
          <div className="pieces">
            {vehicle.plate && vehicle.unit ? <span className="piece"><small>Plate</small>{vehicle.plate}</span> : null}
            {vehicle.transponders.map((t) => (
              <span key={t.number} className="piece" title={`${t.network} transponder list: ${t.name ? `unit ${t.name}` : 'no unit'}${t.plate ? `, plate ${t.plate}` : ''}`}>
                <small>{t.network} tag</small>{t.number}{t.status ? <span className="faint">· {t.status.toLowerCase()}</span> : null}
              </span>
            ))}
            {vehicle.tags.filter((t) => vehicle.unit || vehicle.plate || t !== vehicle.tags[0]).map((t) => <span key={t.number} className="piece"><small>{t.network || 'Toll'} tag</small>{t.number}</span>)}
            {vehicle.tollPass && (vehicle.tollPassConflict || !vehicle.transponders.some((t) => vehicle.tollPass?.trim() === t.number.trim())) ? (
              <span className={`piece${vehicle.tollPassConflict ? ' filter' : ''}`} title="Toll pass on the Orion fleet record"><small>Fleet toll pass</small>{vehicle.tollPass}{vehicle.tollPassConflict ? <Icon name="alert" size={13} /> : null}</span>
            ) : null}
            {vehicle.division ? <span className="piece"><small>Division</small>{vehicle.division}</span> : null}
            {vehicle.provider ? <span className="piece"><small>Provider</small>{vehicle.provider}</span> : null}
            {vehicle.make || vehicle.model ? <span className="piece">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}</span> : null}
            {vehicle.vin ? <span className="piece"><small>VIN</small>{vehicle.vin}</span> : null}
          </div>
        </div>
      </div>

      <div className="answer-body stack">
        <div className="row-wrap" style={{ gap: 8 }}>
          <label className="row small muted" style={{ gap: 6 }}>From
            <input type="date" className="input input-sm" style={{ width: 150 }} value={win.from} max={win.to} onChange={(e) => { if (e.target.value) setWin({ ...win, from: e.target.value }) }} />
          </label>
          <label className="row small muted" style={{ gap: 6 }}>to
            <input type="date" className="input input-sm" style={{ width: 150 }} value={win.to} min={win.from} max={today()} onChange={(e) => { if (e.target.value) setWin({ ...win, to: e.target.value }) }} />
          </label>
          {askedWindow && (askedWindow.from !== win.from || askedWindow.to !== win.to) ? <button className="btn btn-sm" onClick={() => setWin(askedWindow)}>As asked ({asked?.label})</button> : null}
          <button className="btn btn-sm" onClick={() => setWin(startWindow(vehicle, coverage, null))}>All toll data</button>
          <span className="spacer" />
          <button className="btn btn-sm" onClick={download} disabled={!displayed.length}><Icon name="download" size={14} />Download {view === 'review' ? 'review matches' : 'linked tolls'} CSV</button>
        </div>

        <div>
          <div className="small muted">{vehicle.truncated || vehicle.failed.length ? 'Available source-linked records · partial result' : 'Source-linked records'}</div>
          <div className="hero-value" style={{ fontSize: 36 }}>{s.linked.length ? `${plural(s.linked.length, 'toll')} · ${money(s.total)}` : 'No source-linked tolls found'}</div>
          <p className="small muted">{s.missingAmounts ? `${plural(s.missingAmounts, 'linked record')} ${s.missingAmounts === 1 ? 'has' : 'have'} no readable amount. The amount shown is a subtotal of known amounts. ` : ''}This total includes source identity matches only. It does not include possible matches below or establish that all tolls have arrived.</p>
          <div className="muted" style={{ marginTop: 6 }}>
            {period}
            {last ? <> · latest {shortDay(last.date, year)} at {clockText(last.time)}{last.plaza ? `, ${titleCase(last.plaza)}` : ''}</> : null}
          </div>
        </div>

        {s.review.length ? <div className="note warn"><Icon name="info" size={18} /><div><strong>{plural(s.review.length, 'possible match', 'possible matches')} {s.review.length === 1 ? 'needs' : 'need'} review.</strong><p>Plate or tag associations can change over time, and some source records conflict. These amounts are excluded from the linked total.</p><button className="btn btn-sm" onClick={() => { setView('review'); setAll(false) }}>Review possible matches</button></div></div> : null}
        {vehicle.excluded ? <div className="small muted">Excluded {plural(vehicle.excluded, 'record')} with another vehicle identity or no qualifying connection.</div> : null}
        {vehicle.duplicatesRemoved ? <div className="small muted">Reconciled {plural(vehicle.duplicatesRemoved, 'repeated observation')} without counting the same transaction twice.</div> : null}
        {vehicle.invalidRows ? <div className="note warn">{vehicle.invalidRows} source records had unreadable transaction dates and could not be included.</div> : null}
        <details className="help-panel"><summary><Icon name="chevronDown" size={16} />How these connections were checked</summary><p>VIN or fleet-record matches take precedence. A unit and plate can support a link only when they identify one fleet vehicle. A conflicting vehicle identity is not overridden by a tag or plate match. Registry snapshots and daily-file matches do not prove historical ownership.</p>{vehicle.transponders.map((tag) => <p className="small" key={tag.number}>SunPass tag {tag.number}: registry period {tag.periodFrom && tag.periodTo ? `${prettyDate(tag.periodFrom)} to ${prettyDate(tag.periodTo)}` : 'not recorded'}; imported {tag.loaded ? prettyDate(tag.loaded) : 'at an unconfirmed time'}.</p>)}</details>
        {s.networks.map((n) => <Coverage key={n.network} n={n} year={year} rows={displayed} />)}

        {vehicle.notes.map((note) => <div key={note} className="note warn"><Icon name="alert" size={16} /><span>{note}</span></div>)}
        {vehicle.failed.length ? <div className="note warn"><Icon name="alert" size={16} /><span>Could not read: {vehicle.failed.join(', ')}. Those tolls are missing here; try again shortly.</span></div> : null}
        <div className="row-wrap" aria-label="Transaction connection filter"><button className={`chip${view === 'linked' ? ' on' : ''}`} aria-pressed={view === 'linked'} onClick={() => { setView('linked'); setAll(false) }}>Source-linked ({s.linked.length})</button><button className={`chip${view === 'review' ? ' on' : ''}`} aria-pressed={view === 'review'} onClick={() => { setView('review'); setAll(false) }}>Needs review ({s.review.length})</button></div>

        {displayed.length ? (
          <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--r)' }}>
            <table className="list">
              <thead>
                <tr><th>Date</th><th>Time</th><th>Plaza</th><th>Agency</th><th className="r">Toll</th><th>Transaction</th><th>Connection</th><th>Source</th><th>Data layer</th><th>Imported</th></tr>
              </thead>
              <tbody>
                {(all ? displayed : displayed.slice(0, SHOW)).map((r, i) => (
                  <tr key={`${r.network}|${r.number || ''}|${r.date}|${r.time}|${i}`}>
                    <td className="nowrap">{prettyDate(r.date)}</td>
                    <td className="nowrap">{clockText(r.time)}</td>
                    <td>{r.plaza ? titleCase(r.plaza) : '—'}</td>
                    <td className="small muted">{r.agency || r.network}</td>
                    <td className="r nowrap" style={{ fontWeight: 600 }}>{r.amount == null ? '—' : money(r.amount)}</td>
                    <td className="mono small">{r.number || '—'}</td>
                    <td style={{ minWidth: 230, maxWidth: 320 }}><span className={`badge ${r.match?.status === 'linked' ? 'good' : 'warning'}`}>{r.match?.status === 'linked' ? 'Source-linked' : 'Needs review'}</span><div className="small muted" style={{ marginTop: 4 }}>{r.match?.reason || 'Connection not verified.'}</div></td>
                    <td className="nowrap"><span className="badge" title={r.source === 'daily' ? 'Raw daily file, found by transponder or plate' : 'Statement the warehouse has matched to vehicles'}>{r.source === 'daily' ? 'Daily file' : 'Statement'}</span></td>
                    <td><LayerBadge layer={r.sourceTable?.layer} dataLayer={r.sourceTable?.dataLayer} /></td>
                    <td className="small muted nowrap">{r.loaded ? prettyDate(r.loaded) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {displayed.length > SHOW && !all ? <div className="tile-foot"><button className="btn btn-sm" onClick={() => setAll(true)}>Show all {formatNumber(displayed.length)}</button></div> : null}
          </div>
        ) : <p className="small muted">No {view === 'review' ? 'review matches' : 'source-linked transactions'} in this period.</p>}
        {vehicle.truncated ? <div className="note warn">Only the newest 5,000 candidate records per source were retrieved. Older dates and totals may be incomplete.</div> : null}
      </div>
    </section>
  )
}

/** Which days of the period have toll data, as a strip and in words. */
function Coverage({ n, year, rows }: { n: NetworkCoverage; year: number; rows: TollVehicle['transactions'] }) {
  const tollDays = new Map<string, number>()
  for (const r of rows) if (r.network === n.network) tollDays.set(r.date, (tollDays.get(r.date) || 0) + 1)
  const list = (ranges: { from: string; to: string }[]) => ranges.map((r) => rangeText(r, year)).join(', ')
  const full = !n.missing.length
  const none = !n.coveredCount
  const incomplete = n.feeds.some((feed) => feed.status !== 'ok') || !n.feeds.length
  const timeline = n.days.slice(-180)
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className={`note${incomplete ? ' warn' : ''}`}>
        <Icon name={incomplete ? 'alert' : 'info'} size={16} />
        <span>
          {incomplete ? <strong>{n.network} coverage could not be fully checked. </strong> : null}
          {full ? <><strong>{n.network} records are present on each checked date.</strong> This does not prove every toll or file has arrived.</>
            : none ? <><strong>No {n.network} transaction dates were observed in this period.</strong> This can mean no activity, missing files, or an unavailable source.</>
              : <><strong>{n.network} records are present for {list(n.covered)}.</strong> No records observed: {list(n.missing)}. Missing records do not establish that no tolls occurred.</>}
          {n.limited ? ' The date check reached its range limit; later dates are not represented.' : ''}
        </span>
      </div>
      <div className="cov-strip" role="img" aria-label={`${n.network}: records observed on ${n.coveredCount} of ${n.days.length} checked days; timeline shows the last ${timeline.length} days`}>
        {timeline.map((d) => {
          const count = tollDays.get(d)
          const state = count ? 'toll' : n.loaded.has(d) ? 'on' : 'off'
          return <span key={d} className={state} title={`${shortDay(d, year)}: ${count ? plural(count, 'displayed match') : n.loaded.has(d) ? 'network records observed; no displayed match' : `no ${n.network} records observed`}`} />
        })}
      </div>
      {timeline.length ? <div className="cov-axis faint tiny"><span>{shortDay(timeline[0], year)}</span><span className="cov-legend"><span><i className="toll" />Displayed matches</span><span><i className="on" />Network records</span><span><i className="off" />No records observed</span></span><span>{shortDay(timeline.at(-1) as string, year)}</span></div> : null}
      <div className="faint small">
        From {n.feeds.map((f, i) => (
          <span key={f.id}>{i ? ' · ' : ''}{f.label} <LayerBadge layer={f.sourceTable?.layer} dataLayer={f.sourceTable?.dataLayer} />: {f.status === 'unavailable' ? 'unavailable' : f.from ? rangeText({ from: f.from, to: f.to || f.from }, year) : 'no dates observed'}{f.status === 'limited' ? ' (partial check)' : ''}{f.lastLoad ? `, imported ${prettyDate(f.lastLoad)}` : ''}</span>
        ))}
      </div>
    </div>
  )
}

/** "MERRILLTOWN PLAZA" -> "Merrilltown Plaza"; mixed-case names stay as they are. */
function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text
  return text.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Sr|Sb|Nb|Eb|Wb|Cr|Us|Ih|Tx|Fl)\b/g, (w) => w.toUpperCase())
}
