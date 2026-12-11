import { useState } from 'react'
import { Link } from 'react-router'
import type { QuerySpec, TileType } from '../lib/types'
import { saveView } from '../lib/saved'
import { toast } from '../lib/stores'
import { Dialog } from './ui'
import { Icon } from './Icon'

export function SaveViewButton({ title, spec, type }: { title: string; spec: QuerySpec; type: TileType }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(title)
  const [error, setError] = useState('')
  return <>
    <button className="btn btn-sm" onClick={() => { setName(title); setError(''); setOpen(true) }}><Icon name="pin" size={14} />Save view</button>
    {open ? <Dialog title="Save this view" icon="pin" width={480} onClose={() => setOpen(false)}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault()
        try { saveView(name, spec, type); setOpen(false); toast('Saved to My saved views') }
        catch { setError('Your browser could not save this view. Free up storage or download its definition instead.') }
      }}>
        <label className="field">View name<input className="input" autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p className="muted small">Saves your chart, filters and data selection. Opening it again loads the latest available data.</p>
        <div className="note"><Icon name="info" size={16} /><span>Saved in this browser for your sign-in. Back up your views from <Link className="link" to="/saved">My saved views</Link> to use them on another device.</span></div>
        {error ? <p role="alert" className="error-text">{error}</p> : null}
        <div className="row"><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button><span className="spacer" /><button className="btn btn-gold" disabled={!name.trim()}>Save view</button></div>
      </form>
    </Dialog> : null}
  </>
}
