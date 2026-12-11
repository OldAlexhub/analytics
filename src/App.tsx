import { lazy, Suspense, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router'
import { api, onSignedOut, forget } from './lib/api'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { Spinner } from './components/ui'
import { LogoMark } from './components/Logo'
import { setSavedUser } from './lib/saved'

// Pages people open less often load on demand, so sign-in and Home stay fast.
const SearchPage = lazy(() => import('./pages/Search'))
const ReportsPage = lazy(() => import('./pages/Reports'))
const ReportPage = lazy(() => import('./pages/Report'))
const CatalogPage = lazy(() => import('./pages/Catalog'))
const TablePage = lazy(() => import('./pages/Table'))
const HealthPage = lazy(() => import('./pages/Health'))
const ExplorePage = lazy(() => import('./pages/Explore'))
const TollsPage = lazy(() => import('./pages/Tolls'))
const NotFound = lazy(() => import('./pages/NotFound'))
const SavedPage = lazy(() => import('./pages/Saved'))

type Session = { state: 'checking' } | { state: 'out' } | { state: 'in'; user: string }

export default function App() {
  const [session, setSession] = useState<Session>({ state: 'checking' })

  useEffect(() => {
    api<{ user: { name: string } | null }>('/auth/me')
      .then((r) => { setSavedUser(r.user?.name || ''); setSession(r.user ? { state: 'in', user: r.user.name } : { state: 'out' }) })
      .catch(() => setSession({ state: 'out' }))
    return onSignedOut(() => setSession({ state: 'out' }))
  }, [])

  if (session.state === 'checking') {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><LogoMark className="pulse-mark" /></div>
  }
  if (session.state === 'out') {
    return <Login onSignedIn={(user) => { setSavedUser(user); setSession({ state: 'in', user }) }} />
  }

  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    forget('')
    setSession({ state: 'out' })
  }

  return (
    <Routes>
      <Route element={<Layout user={session.user} onSignOut={signOut} />}>
        <Route index element={<Home />} />
        <Route path="search" element={<Lazy><SearchPage /></Lazy>} />
        <Route path="reports" element={<Lazy><ReportsPage /></Lazy>} />
        <Route path="reports/:id" element={<Lazy><ReportPage /></Lazy>} />
        <Route path="data" element={<Lazy><CatalogPage /></Lazy>} />
        <Route path="data/:id" element={<Lazy><TablePage /></Lazy>} />
        <Route path="health" element={<Lazy><HealthPage /></Lazy>} />
        <Route path="explore" element={<Lazy><ExplorePage /></Lazy>} />
        <Route path="saved" element={<Lazy><SavedPage /></Lazy>} />
        <Route path="tolls" element={<Lazy><TollsPage /></Lazy>} />
        <Route path="*" element={<Lazy><NotFound /></Lazy>} />
      </Route>
    </Routes>
  )
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="page"><Spinner label="Loading…" /></div>}>{children}</Suspense>
}
