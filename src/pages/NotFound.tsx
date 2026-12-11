import { Link } from 'react-router'
import { Empty } from '../components/ui'

export default function NotFound() {
  return (
    <div className="page">
      <Empty icon="compass" title="This page is off the map">
        <p className="muted" style={{ marginBottom: 14 }}>The link may be old, or the report may have moved.</p>
        <Link className="btn btn-primary" to="/">Back to Home</Link>
      </Empty>
    </div>
  )
}
