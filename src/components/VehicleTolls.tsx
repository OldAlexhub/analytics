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
  const s = summarize(vehicle, coverage, win)
  const year = Number(win.to.slice(0, 4))
  const title = vehicle.unit ? `Unit ${vehicle.unit}` : vehicle.plate ? `Plate ${vehicle.plate}` : `Tag ${vehicle.tags[0]?.number ?? ''}`
  const period = win.to === today() ? `since ${prettyDate(win.from)}` : `${prettyDate(win.from)} – ${prettyDate(win.to)}`
  const last = s.rows[0]
  const daily = s.rows.filter((r) => r.source === 'daily').length
  const askedWindow = asked?.from ? startWindow(vehicle, coverage, asked) : null

  const download = () => {
    const blob = new Blob([tollsCsv(s.rows)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[^a-z0-9 _-]/gi, '')} tolls ${win.from} to ${win.to}.csv`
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
            {!vehicle.inFleet ? <span className="badge" title="Found through the toll data, not the Orion fleet list">Not in the fleet list</span> : null}
          </div>
          <div className="pieces">
            {vehicle.plate && vehicle.unit ? <span className="piece"><small>Plate</small>{vehicle.plate}</span> : null}
            {vehicle.transponders.map((t) => (
              <span key={t.number} className="piece" title={`${t.network} transponder list: ${t.name ? `unit ${t.name}` : 'no unit'}${t.plate ? `, plate ${t.plate}` : ''}`}>
                <small>{t.network} tag</small>{t.number}{t.status ? <span className="faint">· {t.status.toLowerCase()}</span> : null}
              </span>
            ))}
            {vehicle.tags.filter((t) => vehicle.unit || vehicle.plate || t !== vehicle.tags[0]).map((t) => <span key={t.number} className="piece"><small>{t.network || 'Toll'} tag</small>{t.number}</span>)}
            {vehicle.tollPass && (vehicle.tollPassConflict || !vehicle.transponders.some((t) => vehicle.tollPass?.startsWith(t.number))) ? (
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
          <button className="btn btn-sm" onClick={download} disabled={!s.rows.length}><Icon name="download" size={14} />CSV</button>
        </div>

        <div>
          <div className="hero-value" style={{ fontSize: 40 }}>{s.rows.length ? `${plural(s.rows.length, 'toll')} · ${money(s.total)}` : 'No tolls found'}</div>
          <div className="muted" style={{ marginTop: 6 }}>
            {period}
            {last ? <> · latest {shortDay(last.date, year)} at {clockText(last.time)}{last.plaza ? `, ${titleCase(last.plaza)}` : ''}</> : null}
          </div>
        </div>

        {s.networks.map((n) => <Coverage key={n.network} n={n} year={year} rows={s.rows} />)}

        {vehicle.notes.map((note) => <div key={note} className="note warn"><Icon name="alert" size={16} /><span>{note}</span></div>)}
        {vehicle.failed.length ? <div className="note warn"><Icon name="alert" size={16} /><span>Could not read: {vehicle.failed.join(', ')}. Those tolls are missing here; try again shortly.</span></div> : null}
        {daily ? (
          <div className="note"><Icon name="info" size={16} /><span>{daily === s.rows.length ? (daily === 1 ? 'This toll comes' : 'These tolls come') : `${plural(daily, 'toll')} come`} from a daily file the warehouse has not matched to vehicles yet. Compass found {daily === 1 ? 'it' : 'them'} by this vehicle's transponder and plate.</span></div>
        ) : null}

        {s.rows.length ? (
          <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--r)' }}>
            <table className="list">
              <thead>
                <tr><th>Date</th><th>Time</th><th>Plaza</th><th>Agency</th><th className="r">Toll</th><th>Transaction</th><th>Source</th><th>Data layer</th><th>Imported</th></tr>
              </thead>
              <tbody>
                {(all ? s.rows : s.rows.slice(0, SHOW)).map((r, i) => (
                  <tr key={`${r.network}|${r.number ?? i}|${r.date}|${r.time}`}>
                    <td className="nowrap">{prettyDate(r.date)}</td>
                    <td className="nowrap">{clockText(r.time)}</td>
                    <td>{r.plaza ? titleCase(r.plaza) : '—'}</td>
                    <td className="small muted">{r.agency || r.network}</td>
                    <td className="r nowrap" style={{ fontWeight: 600 }}>{r.amount == null ? '—' : money(r.amount)}</td>
                    <td className="mono small">{r.number || '—'}</td>
                    <td className="nowrap"><span className="badge" title={r.source === 'daily' ? 'Raw daily file, found by transponder or plate' : 'Statement the warehouse has matched to vehicles'}>{r.source === 'daily' ? 'Daily file' : 'Statement'}</span></td>
                    <td><LayerBadge layer={r.sourceTable?.layer} dataLayer={r.sourceTable?.dataLayer} /></td>
                    <td className="small muted nowrap">{r.loaded ? prettyDate(r.loaded) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {s.rows.length > SHOW && !all ? <div className="tile-foot"><button className="btn btn-sm" onClick={() => setAll(true)}>Show all {formatNumber(s.rows.length)}</button></div> : null}
          </div>
        ) : null}
        {vehicle.truncated ? <div className="faint small">Showing the first 5,000 tolls per source.</div> : null}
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
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className={`note${full ? '' : ' warn'}`}>
        <Icon name={full ? 'checkCircle' : 'alert'} size={16} />
        <span>
          {full ? <><strong>{n.network} data is loaded for every day of this period.</strong> No toll missing from the files would go unseen.</>
            : none ? <><strong>No {n.network} data is loaded for this period</strong>, so its tolls cannot be checked yet.</>
              : <><strong>{n.network} data is loaded for {list(n.covered)} only.</strong> Not loaded: {list(n.missing)}. Tolls on those days cannot be checked yet.</>}
        </span>
      </div>
      <div className="cov-strip" role="img" aria-label={`${n.network}: data loaded on ${n.coveredCount} of ${n.days.length} days; tolls on ${tollDays.size} days`}>
        {n.days.map((d) => {
          const count = tollDays.get(d)
          const state = count ? 'toll' : n.loaded.has(d) ? 'on' : 'off'
          return <span key={d} className={state} title={`${shortDay(d, year)}: ${count ? plural(count, 'toll') : n.loaded.has(d) ? 'data loaded, no tolls' : `no ${n.network} data loaded`}`} />
        })}
      </div>
      <div className="cov-axis faint tiny"><span>{shortDay(n.days[0], year)}</span><span className="cov-legend"><span><i className="toll" />Tolls</span><span><i className="on" />Loaded, no tolls</span><span><i className="off" />Not loaded</span></span><span>{shortDay(n.days.at(-1) as string, year)}</span></div>
      <div className="faint small">
        From {n.feeds.map((f, i) => (
          <span key={f.id}>{i ? ' · ' : ''}{f.label} <LayerBadge layer={f.sourceTable?.layer} dataLayer={f.sourceTable?.dataLayer} />: {f.from ? rangeText({ from: f.from, to: f.to || f.from }, year) : 'empty'}{f.lastLoad ? `, imported ${prettyDate(f.lastLoad)}` : ''}</span>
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
