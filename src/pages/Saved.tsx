import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { exploreLink } from '../lib/api'
import { downloadJson } from '../lib/download'
import { importViews, removeView, saveView, useSavedViews } from '../lib/saved'
import type { SavedView } from '../lib/saved'
import { toast } from '../lib/stores'
import { Icon } from '../components/Icon'
import { Dialog, Empty } from '../components/ui'
import { SourceLayers } from '../components/SourceLayers'

export default function SavedPage() {
  const views = useSavedViews()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<SavedView | null>(null)
  const [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const shown = views.filter((v) => `${v.title} ${v.spec.table}`.toLowerCase().includes(q.toLowerCase()))
  return <div className="page">
    <div className="page-head"><div><div className="eyebrow">Your workspace</div><h1>My saved views</h1><p>Your charts and filters, ready to pick up where you left off.</p></div><Link className="btn btn-gold" to="/explore"><Icon name="plus" size={16} />Create a view</Link></div>
    <div className="note"><Icon name="info" size={18} /><span>Views are saved in this browser for your sign-in. They load current data when opened. Download a backup to keep them or move to another device.</span></div>
    <div className="library-toolbar"><input className="input" aria-label="Search saved views" placeholder="Find a saved view…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="spacer" />
      <button className="btn" disabled={!views.length} onClick={() => downloadJson({ version: 1, views }, 'Compass saved views')}><Icon name="download" size={15} />Back up views</button>
      <button className="btn" onClick={() => input.current?.click()}><Icon name="plus" size={15} />Import backup</button>
      <input ref={input} hidden type="file" accept=".json,application/json" onChange={async (e) => {
        const file = e.target.files?.[0]; e.target.value = ''
        if (!file) return
        try { if (file.size > 5_000_000) throw new Error('Choose a backup smaller than 5 MB.'); importViews(JSON.parse(await file.text())); toast('Views imported') }
        catch (error) { toast(error instanceof Error ? error.message : 'Could not import this file') }
      }} />
    </div>
    <div className="grid-cards">{shown.map((v) => <article className="card saved-card" key={v.id}>
      <div className="row"><div className="icon-tile"><Icon name="chart" size={22} /></div><span className="badge">{v.chart === 'kpi' ? 'Number' : v.chart === 'area' ? 'Trend' : v.chart}</span></div>
      <Link to={exploreLink(v.spec, v.chart)} className="saved-title">{v.title}</Link>
      <SourceLayers spec={v.spec} />
      <p className="small muted">{v.spec.filters?.length || 0} filters · Saved {new Date(v.savedAt).toLocaleDateString()}</p>
      <div className="row-wrap"><Link className="btn btn-sm" to={exploreLink(v.spec, v.chart)}>Open view <Icon name="arrowRight" size={14} /></Link>
        <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(v); setName(v.title) }}>Rename</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { try { removeView(v.id); toast('View removed') } catch { toast('Could not update browser storage') } }}>Remove</button></div>
    </article>)}</div>
    {!shown.length ? <Empty icon="pin" title={views.length ? 'No matching views' : 'Your next insight belongs here'}>Use “Save view” on any report chart or in Analytics. Your filters and chart style will be kept.<p style={{ marginTop: 16 }}><Link className="btn btn-gold" to="/reports">Browse reports</Link></p></Empty> : null}
    {editing ? <Dialog title="Rename view" width={440} onClose={() => setEditing(null)}><form className="stack" onSubmit={(e) => { e.preventDefault(); try { saveView(name, editing.spec, editing.chart, editing.id); setEditing(null) } catch { toast('Could not update browser storage') } }}><label className="field">Name<input autoFocus className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn btn-gold" disabled={!name.trim()}>Save name</button></form></Dialog> : null}
  </div>
}
