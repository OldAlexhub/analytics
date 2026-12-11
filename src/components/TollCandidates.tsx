import { Link } from 'react-router'
import type { TollCandidate } from '../lib/types'
import { Icon } from './Icon'

export function TollCandidates({ query, candidates, from }: { query: string; candidates: TollCandidate[]; from?: string }) {
  return <section className="stack" aria-label="Choose the correct vehicle">
    <div className="note warn"><Icon name="info" size={18} /><span><strong>More than one identity matches.</strong> Choose the VIN and plate you mean. Totals are not combined across these vehicles.</span></div>
    <div className="grid-cards">{candidates.map((candidate) => {
      const params = new URLSearchParams({ q: query, vehicle: candidate.key, ...(from ? { from } : {}) })
      return <article className="card card-pad stack" key={candidate.key}>
        <h2 style={{ fontSize: 17 }}>{candidate.identityKind === 'tag' ? `Transponder ${candidate.identifier}` : candidate.unit ? `Unit ${candidate.unit}` : `Plate ${candidate.plate || 'unconfirmed'}`}</h2>
        <dl className="kv"><dt>Plate</dt><dd>{candidate.plate || 'Not recorded'}</dd><dt>VIN</dt><dd style={{ overflowWrap: 'anywhere' }}>{candidate.vin || 'Not recorded'}</dd><dt>Division</dt><dd>{candidate.division || 'Not recorded'}</dd></dl>
        {candidate.archived ? <span className="badge">Archived fleet record</span> : null}
        <div className="small muted">Found by: {candidate.matchedBy || 'identifier'}</div>
        <Link className="btn" to={`/tolls?${params}`}>Check this {candidate.identityKind === 'vehicle' ? 'vehicle' : 'identifier'} <Icon name="arrowRight" size={15} /></Link>
      </article>
    })}</div>
  </section>
}

export function TollIssues({ issues }: { issues?: string[] }) {
  return issues?.length ? <div className="note warn" role="status"><Icon name="alert" size={18} /><div><strong>This lookup may be incomplete.</strong>{issues.map((issue) => <p key={issue}>{issue}</p>)}</div></div> : null
}
