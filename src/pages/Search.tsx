import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { apiUrl, exploreLink, useApi } from '../lib/api'
import type { AskAnswer, QuerySpec, SearchResults, TollLookup, ValueHit } from '../lib/types'
import { dateRangeText, formatNumber, formatShort, timeAgo } from '../lib/format'
import { rememberQuestion, useRecentQuestions } from '../lib/prefs'
import { Icon } from '../components/Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { ResultView, TileMenu } from '../components/Tile'
import { Empty, ErrorNote, LayerBadge, Skeleton, Spinner } from '../components/ui'
import { VehicleTolls } from '../components/VehicleTolls'
import { TollCandidates, TollIssues } from '../components/TollCandidates'

export default function SearchPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const q = (params.get('q') || '').trim()
  const recent = useRecentQuestions()
  const examples = useApi<{ examples: string[] }>('/overview')

  useEffect(() => { if (q) rememberQuestion(q) }, [q])
  useEffect(() => { document.title = q ? `${q} · Compass Analytics` : 'Ask & search · Compass Analytics' }, [q])

  const submit = (value: string) => {
    const t = value.trim()
    if (t) navigate(`/search?q=${encodeURIComponent(t)}`)
  }

  return (
    <div className="page">
      <AskForm key={q} initial={q} onSubmit={submit} />
      {q ? <Results key={q} q={q} /> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <section className="card card-pad">
            <h2 style={{ fontSize: 15, fontWeight: 650, marginBottom: 6 }}>Ask in plain words</h2>
            <p className="muted small" style={{ marginBottom: 14 }}>Name what you want to see, how to split it and the time. Compass reads the question, shows how it understood it, and runs it against the warehouse.</p>
            <div className="row-wrap">{(examples.data?.examples || []).map((x) => <button key={x} className="chip" onClick={() => submit(x)}>{x}</button>)}</div>
          </section>
          <section className="card card-pad">
            <h2 style={{ fontSize: 15, fontWeight: 650, marginBottom: 6 }}>Or search for anything</h2>
            <p className="muted small" style={{ marginBottom: 14 }}>Type a unit number, plate, VIN, provider or driver name to find it inside the data, or a word like “fuel” to find reports, tables and columns.</p>
            {recent.length ? <><div className="menu-label" style={{ padding: '4px 0' }}>Your recent questions</div><div className="row-wrap">{recent.map((x) => <button key={x} className="chip" onClick={() => submit(x)}><Icon name="clock" size={13} />{x}</button>)}</div></> : null}
          </section>
        </div>
      )}
    </div>
  )
}

function Results({ q }: { q: string }) {
  const answer = useApi<AskAnswer>(`/ask?q=${encodeURIComponent(q)}`, { maxAgeMs: 5 * 60_000 })
  const found = useApi<SearchResults>(`/search?q=${encodeURIComponent(q)}`)
  const looksLikeValue = /\d/.test(q) || (answer.data && !answer.data.understood) || (found.data && !found.data.reports.length && !found.data.tables.length)
  const [valuesOn, setValuesOn] = useState(false)
  // A unit, plate, transponder or VIN in the question: look the vehicle up across every toll feed.
  const vehicleish = /\d/.test(q)
  const tolls = useApi<TollLookup>(vehicleish ? `/tolls/lookup?q=${encodeURIComponent(q)}` : null, { maxAgeMs: 5 * 60_000 })
  const vehicles = tolls.data?.vehicles || []
  // About a vehicle's tolls (or just its number): the vehicle card is the answer.
  const vehicleAnswer = (vehicles.length > 0 || tolls.data?.needsSelection) && Boolean(tolls.data?.mentionsTolls || tolls.data?.onlyIdentifier)
  const waiting = vehicleish && tolls.loading
  // Searching every table for the whole sentence adds nothing once a vehicle answered it.
  const runValues = valuesOn || (Boolean(looksLikeValue) && !waiting && !vehicleAnswer)

  return (
    <div className="stack" style={{ gap: 28 }}>
      <TollIssues issues={tolls.data?.issues} />
      {tolls.data?.needsSelection ? <TollCandidates query={q} candidates={tolls.data.candidates || []} /> : null}
      {tolls.error ? <ErrorNote message={tolls.error} onRetry={tolls.reload} /> : null}
      {vehicles.map((v) => <VehicleTolls key={`${q}|${v.key || v.vin || v.unit}`} vehicle={v} coverage={tolls.data!.coverage} asked={tolls.data!.window} />)}
      {waiting ? <AnswerCard loading error={undefined} onRetry={answer.reload} />
        : vehicleAnswer ? null : <AnswerCard answer={answer.data} loading={answer.loading} error={answer.error} onRetry={answer.reload} />}

      {found.data && (found.data.reports.length || found.data.tables.length || found.data.columns.length) ? (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', alignItems: 'start' }}>
          {found.data.reports.length ? (
            <section className="card">
              <div className="card-head"><Icon name="report" size={16} /><h2>Reports</h2><span className="faint small">{found.data.reports.length}</span></div>
              <div style={{ padding: '8px 10px 12px' }}>
                {found.data.reports.slice(0, 6).map((r) => (
                  <Link key={r.id} to={`/reports/${r.id}`} className="menu-item" style={{ alignItems: 'flex-start' }}>
                    <Icon name={DOMAIN_ICON[r.category] || 'report'} size={16} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ fontWeight: 600, display: 'block' }}>{r.title}</span>
                      <span className="muted small" style={{ display: 'block' }}>{r.description}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {found.data.tables.length ? (
            <section className="card">
              <div className="card-head"><Icon name="database" size={16} /><h2>Tables</h2><span className="faint small">{found.data.tables.length}</span></div>
              <div style={{ padding: '8px 10px 12px' }}>
                {found.data.tables.slice(0, 8).map((t) => (
                  <Link key={t.id} to={`/data/${encodeURIComponent(t.id)}`} className="menu-item" style={{ alignItems: 'flex-start' }}>
                    <Icon name={DOMAIN_ICON[t.domains[0]] || 'table'} size={16} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span className="row" style={{ gap: 6 }}><span style={{ fontWeight: 600 }} className="ellipsis">{t.label}</span><LayerBadge layer={t.layer} dataLayer={t.dataLayer} /></span>
                      <span className="faint small mono ellipsis" style={{ display: 'block' }}>{t.database}.{t.schema}.{t.name}</span>
                      {t.matchedColumns.length ? <span className="muted small" style={{ display: 'block' }}>Columns: {t.matchedColumns.join(', ')}</span> : null}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {found.data.columns.length ? (
            <section className="card">
              <div className="card-head"><Icon name="columns" size={16} /><h2>Columns</h2><span className="faint small">{found.data.columns.length}</span></div>
              <div style={{ padding: '8px 10px 12px' }}>
                {found.data.columns.slice(0, 8).map((c) => (
                  <Link key={`${c.table}.${c.column}`} to={`/data/${encodeURIComponent(c.table)}?tab=columns&column=${encodeURIComponent(c.column)}`} className="menu-item">
                    <Icon name={c.role === 'measure' ? 'hash' : c.role === 'date' ? 'calendar' : 'text'} size={16} />
                    <span className="ellipsis"><b style={{ fontWeight: 600 }}>{c.label}</b> <span className="muted">in {c.tableLabel}</span></span>
                    <LayerBadge layer={c.layer} dataLayer={c.dataLayer} />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : found.loading ? <Skeleton height={120} style={{ borderRadius: 14 }} /> : null}

      <section>
        <div className="section-head">
          <h2>Found inside the data</h2>
          {!runValues ? <span className="muted small">Look for “{q}” in names, plates, IDs and other values across the warehouse.</span> : null}
        </div>
        {runValues ? <ValueSearch q={q} /> : (
          <button className="btn" onClick={() => setValuesOn(true)}><Icon name="search" size={16} />Search inside the data for “{q}”</button>
        )}
      </section>
    </div>
  )
}

function AnswerCard({ answer, loading, error, onRetry }: { answer?: AskAnswer; loading: boolean; error?: string; onRetry: () => void }) {
  const navigate = useNavigate()
  const [asTable, setAsTable] = useState(false)
  if (error) return <ErrorNote message={error} onRetry={onRetry} />
  if (!answer) {
    return (
      <section className="card answer">
        <div className="answer-head"><div className="icon-tile"><Icon name="sparkle" size={20} /></div><div style={{ flex: 1 }}><h2>Working it out…</h2><div className="pieces"><Skeleton height={26} width={120} /><Skeleton height={26} width={90} /><Skeleton height={26} width={140} /></div></div></div>
        <div className="answer-body"><Skeleton height={220} /></div>
      </section>
    )
  }
  if (!answer.understood) {
    return (
      <section className="card answer">
        <div className="answer-head">
          <div className="icon-tile"><Icon name="info" size={20} /></div>
          <div>
            <h2>I could not turn that into a question about the data</h2>
            <p className="muted" style={{ marginTop: 4 }}>{answer.message}</p>
          </div>
        </div>
        <div className="answer-body row-wrap">
          {(answer.examples || []).slice(0, 8).map((x) => <button key={x} className="chip" onClick={() => navigate(`/search?q=${encodeURIComponent(x)}`)}>{x}</button>)}
        </div>
      </section>
    )
  }
  const result = answer.result
  const spec = answer.spec as QuerySpec
  const type = answer.chart || 'table'
  const measure = result?.columns.find((c) => c.role === 'measure')
  const empty = result && !result.rows.length
  const pieces = answer.pieces || []
  return (
    <section className="card answer" aria-busy={loading}>
      <div className="answer-head">
        <div className="icon-tile"><Icon name="sparkle" size={20} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="faint small">Here is how I read “{answer.question}”</div>
          <div className="pieces">
            {pieces.map((p, i) => (
              <span key={i} className={`piece ${p.kind}`} title={p.hint}>
                <small>{{ measure: 'Show', group: 'Split', time: 'When', filter: 'Only', sort: 'Rank', source: 'From' }[p.kind]}</small>
                {p.kind === 'source' && p.table ? <Link to={`/data/${encodeURIComponent(p.table)}`}>{p.text}</Link> : p.text}
              </span>
            ))}
          </div>
        </div>
        {result ? <TileMenu spec={spec} result={result} title={answer.title || answer.question} type={type} asTable={asTable} setAsTable={setAsTable} /> : null}
      </div>
      <div className="answer-body stack">
        {result && type === 'kpi' && !asTable ? (
          <div>
            <div className="hero-value" title={formatNumber(result.rows[0]?.m0 ?? null, measure?.format)}>{formatShort(result.rows[0]?.m0 ?? null, measure?.format)}</div>
            <div className="muted" style={{ marginTop: 6 }}>{measure?.label}</div>
          </div>
        ) : result && !empty ? (
          <ResultView type={type} result={result} spec={answer.spec} scope={`ask:${answer.subject?.id}`} title={answer.title} asTable={asTable} tableHeight={460} />
        ) : null}
        {answer.note ? <div className={`note${empty ? ' warn' : ''}`}><Icon name="info" size={16} /><span>{answer.note}</span></div> : null}
        {answer.ignored?.length ? <div className="faint small">Words I did not use: {answer.ignored.join(', ')}. Rephrase if they matter.</div> : null}
        <div className="row-wrap small muted" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          {answer.freshness?.lastLoad ? <span className="fresh"><span className={`dot ${answer.freshness.status}`} />Data updated {timeAgo(answer.freshness.lastLoad)}</span> : null}
          {answer.freshness?.dataFrom ? <span>· covers {dateRangeText(answer.freshness.dataFrom, answer.freshness.dataTo)}</span> : null}
          {result?.truncated ? <span>· first {result.rows.length.toLocaleString()} rows</span> : null}
          <span className="spacer" />
          <button className="btn btn-sm" onClick={() => navigate(exploreLink(spec, type))}><Icon name="compass" size={14} />Refine in Explore</button>
        </div>
      </div>
    </section>
  )
}

function ValueSearch({ q }: { q: string }) {
  const [hits, setHits] = useState<ValueHit[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [state, setState] = useState<'running' | 'done' | 'failed'>('running')

  useEffect(() => {
    const source = new EventSource(apiUrl(`/search/values?q=${encodeURIComponent(q)}`), { withCredentials: true })
    source.addEventListener('hit', (e) => setHits((h) => [...h, JSON.parse((e as MessageEvent).data) as ValueHit]))
    source.addEventListener('progress', (e) => setProgress(JSON.parse((e as MessageEvent).data)))
    source.addEventListener('done', () => { setState('done'); source.close() })
    source.addEventListener('failed', () => { setState('failed'); source.close() })
    source.onerror = () => { setState((s) => (s === 'running' ? 'failed' : s)); source.close() }
    return () => source.close()
  }, [q])

  const sorted = [...hits].sort((a, b) => (a.layer === 'View' ? -1 : 0) - (b.layer === 'View' ? -1 : 0))
  return (
    <div className="stack">
      {state === 'running' ? (
        <div className="card card-pad" style={{ padding: '12px 16px' }}>
          <div className="row" style={{ marginBottom: 8 }}><Spinner /><span className="small">Searching the warehouse for “{q}”… {progress ? `${progress.done} of ${progress.total} tables` : ''}</span><span className="spacer" /><span className="faint small">{hits.length} found so far</span></div>
          <div className="progress"><span style={{ width: `${progress ? (progress.done / Math.max(1, progress.total)) * 100 : 3}%` }} /></div>
        </div>
      ) : null}
      {state === 'failed' && !hits.length ? <ErrorNote message="The search inside the data stopped early. Try again in a moment." /> : null}
      {state === 'done' && !hits.length ? <Empty icon="search" title={`“${q}” was not found in names, plates or IDs`}>Compass looked through {progress?.total ?? 'the'} tables most likely to hold it.</Empty> : null}
      {sorted.map((hit) => {
        const column = hit.matchedColumns[0]
        const spec: QuerySpec = { table: hit.table, filters: column ? [{ field: `t0.${column}`, op: 'contains', value: q }] : [], limit: 500 }
        return (
          <div key={hit.table} className="card">
            <div className="card-head" style={{ paddingBottom: 10 }}>
              <Icon name={DOMAIN_ICON[hit.domains[0]] || 'table'} size={16} />
              <Link to={`/data/${encodeURIComponent(hit.table)}`}><h3 style={{ fontSize: 14.5 }}>{hit.label}</h3></Link>
              <LayerBadge layer={hit.layer} dataLayer={hit.dataLayer} />
              <span className="muted small">{formatNumber(hit.total)} matching row{hit.total === 1 ? '' : 's'} · in {hit.matchedColumns.map((c) => hit.columns.find((x) => x.name === c)?.label || c).join(', ')}</span>
              <span className="spacer" />
              <Link className="btn btn-sm" to={exploreLink(spec, 'table')}>See all <Icon name="arrowRight" size={14} /></Link>
            </div>
            <div className="table-wrap flush" style={{ borderTop: '1px solid var(--line)' }}>
              <table className="data">
                <thead><tr>{hit.columns.map((c) => <th key={c.name}>{c.label}</th>)}</tr></thead>
                <tbody>
                  {hit.rows.map((r, i) => (
                    <tr key={i}>{hit.columns.map((c) => <td key={c.name} className={r[c.name] === null ? 'null' : undefined} style={hit.matchedColumns.includes(c.name) ? { fontWeight: 600 } : undefined}>{r[c.name] === null ? '—' : String(r[c.name])}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function AskForm({ initial, onSubmit }: { initial: string; onSubmit: (text: string) => void }) {
  const [text, setText] = useState(initial)
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(text) }} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 8px 8px 18px', borderRadius: 16, marginBottom: 24 }}>
      <Icon name="sparkle" size={20} className="muted" />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question or search for anything: a plate, a provider, a table…" aria-label="Ask or search" style={{ flex: 1, border: 0, outline: 'none', background: 'none', fontSize: 16, height: 40 }} autoFocus={!initial} />
      <button className="btn btn-primary" style={{ height: 40, borderRadius: 11 }}>Ask</button>
    </form>
  )
}
