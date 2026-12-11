import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { Logo } from '../components/Logo'
import { Icon } from '../components/Icon'

export function Login({ onSignedIn }: { onSignedIn: (user: string) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) { setError('Enter your username and password.'); return }
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ user: { name: string } }>('/auth/login', { body: { username, password } })
      onSignedIn(r.user.name)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed. Try again.')
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <form className="login-card" onSubmit={submit} noValidate>
        <Logo className="logo" title="Compass" />
        <h1>Analytics for the BigStar fleet</h1>
        {error ? <div className="login-error" role="alert"><Icon name="alert" size={16} />{error}</div> : null}
        <div className="field">
          <label htmlFor="u">Username</label>
          <input id="u" className="input" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="p">Password</label>
          <div style={{ position: 'relative' }}>
            <input id="p" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingRight: 44 }} />
            <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ position: 'absolute', right: 6, top: 6 }} onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name="eye" size={16} />
            </button>
          </div>
        </div>
        <button className="btn btn-primary" style={{ width: '100%', height: 44, marginTop: 6 }} disabled={busy}>
          {busy ? <span className="spinner" /> : null}{busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="login-foot">Read-only access to the data warehouse. Nothing you do here changes the data.</p>
      </form>
    </main>
  )
}
