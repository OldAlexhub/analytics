import { NavLink, Outlet, Link } from 'react-router'
import { useApi } from '../lib/api'
import type { Overview } from '../lib/types'
import { setTheme, usePins, useTheme } from '../lib/prefs'
import type { ThemeChoice } from '../lib/prefs'
import { timeAgo, prettyDateTime } from '../lib/format'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { CommandPalette } from './Palette'
import { openPalette } from '../lib/stores'
import { Popover, Toaster } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/search', label: 'Ask & search', icon: 'sparkle' },
  { to: '/reports', label: 'Reports', icon: 'report' },
  { to: '/tolls', label: 'Toll lookup', icon: 'toll' },
  { to: '/explore', label: 'Analytics', icon: 'compass' },
  { to: '/saved', label: 'My saved views', icon: 'pin' },
  { to: '/data', label: 'Data catalog', icon: 'database' },
  { to: '/health', label: 'Data health', icon: 'pulse' },
]

export function Layout({ user, onSignOut }: { user: string; onSignOut: () => void }) {
  const pins = usePins()
  const { choice } = useTheme()
  const overview = useApi<Overview>('/overview', { maxAgeMs: 60_000 })
  const reportCount = overview.data?.reports.filter((r) => r.available && r.origin !== 'generated').length
  const stale = overview.data ? overview.data.freshness.counts.stale : 0

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="Compass Analytics home"><Logo /></Link>
        <nav className="stack" style={{ gap: 2 }} aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} title={n.label}>
              <Icon name={n.icon} size={19} />
              <span className="label">{n.label}</span>
              {n.to === '/reports' && reportCount ? <span className="count">{reportCount}</span> : null}
              {n.to === '/health' && stale ? <span className="count" title={`${stale} out of date`}>{stale}</span> : null}
            </NavLink>
          ))}
        </nav>
        {pins.length ? (
          <>
            <div className="side-section">Pinned</div>
            <div className="side-pins">
              {pins.map((p) => (
                <Link key={`${p.kind}:${p.id}`} to={p.kind === 'report' ? `/reports/${p.id}` : `/data/${encodeURIComponent(p.id)}`} title={p.title}>{p.title}</Link>
              ))}
            </div>
          </>
        ) : null}
        <div className="side-foot">
          <div className="theme-switch" role="group" aria-label="Theme">
            {(['light', 'system', 'dark'] as ThemeChoice[]).map((t) => (
              <button key={t} className={choice === t ? 'on' : ''} onClick={() => setTheme(t)} title={`${t[0].toUpperCase()}${t.slice(1)} theme`} aria-pressed={choice === t}>
                <Icon name={t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'monitor'} size={15} />
              </button>
            ))}
          </div>
          <div className="side-user">
            <span className="avatar">{user.slice(0, 2).toUpperCase()}</span>
            <span className="label ellipsis" style={{ color: '#fff', fontWeight: 550, flex: 1 }}>{user}</span>
            <button className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--side-text)' }} onClick={onSignOut} title="Sign out" aria-label="Sign out"><Icon name="logout" size={16} /></button>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="searchbar" onClick={() => openPalette()} aria-label="Search or ask (Ctrl K)">
            <Icon name="search" size={17} />
            <span>Search or ask a question…</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <span className="spacer" />
          <div className="mobile-account"><Popover align="right" width={220} trigger={({ toggle }) => <button className="btn btn-icon" aria-label="Account and appearance" onClick={toggle}><Icon name="users" size={18} /></button>}>
            {(close) => <div><div className="menu-label">{user}</div>{(['light', 'system', 'dark'] as ThemeChoice[]).map((t) => <button className="menu-item" key={t} onClick={() => { setTheme(t); close() }}>{t === 'light' ? 'Light' : t === 'dark' ? 'Dark' : 'System'} appearance {choice === t ? '✓' : ''}</button>)}<div className="menu-sep" /><button className="menu-item" onClick={onSignOut}><Icon name="logout" size={15} />Sign out</button></div>}
          </Popover></div>
          {overview.data?.freshness.lastLoad ? (
            <Link to="/health" className="fresh" title={`Newest load in the warehouse: ${prettyDateTime(overview.data.freshness.lastLoad)}`}>
              <span className={`dot ${overview.data.freshness.counts.stale ? 'aging' : 'fresh'}`} />
              <span>Newest data loaded <b style={{ color: 'var(--text)', fontWeight: 600 }}>{timeAgo(overview.data.freshness.lastLoad)}</b></span>
            </Link>
          ) : overview.data?.freshness.progress.running ? <span className="fresh"><span className="spinner" />Checking data freshness…</span> : null}
        </header>
        <main id="main-content" tabIndex={-1}><Outlet /></main>
      </div>
      <CommandPalette />
      <Toaster />
    </div>
  )
}
