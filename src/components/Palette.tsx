import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { useApi } from '../lib/api'
import type { Overview, SearchResults } from '../lib/types'
import { useRecentQuestions, useRecents } from '../lib/prefs'
import { Icon } from './Icon'
import { DOMAIN_ICON } from '../lib/labels'
import { closePalette, isPaletteOpen, openPalette, usePalette } from '../lib/stores'

interface Item { key: string; icon: string; title: string; meta?: string; kind?: 'ask'; go: () => void }

const PAGES = [
  { title: 'Home', to: '/', icon: 'home', words: 'home start' },
  { title: 'Ask & search', to: '/search', icon: 'sparkle', words: 'ask question search answer' },
  { title: 'Reports', to: '/reports', icon: 'report', words: 'reports dashboards' },
  { title: 'Toll lookup', to: '/tolls', icon: 'toll', words: 'tolls vehicle unit plate transponder sunpass fastrak lookup check' },
  { title: 'Data catalog', to: '/data', icon: 'database', words: 'data tables catalog columns' },
  { title: 'Data health', to: '/health', icon: 'pulse', words: 'freshness health updated loads stale' },
  { title: 'Explore', to: '/explore', icon: 'compass', words: 'explore build chart query pivot' },
]

export function CommandPalette() {
  const { open, seed } = usePalette()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName || '')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (isPaletteOpen()) closePalette(); else openPalette() }
      else if (e.key === '/' && !typing && !isPaletteOpen()) { e.preventDefault(); openPalette() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  return open ? <PaletteDialog seed={seed} /> : null
}

function PaletteDialog({ seed }: { seed: string }) {
  const navigate = useNavigate()
  const [q, setQ] = useState(seed)
  const [debounced, setDebounced] = useState(seed)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const overview = useApi<Overview>('/overview')
  const recents = useRecents()
  const questions = useRecentQuestions()
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 140); return () => clearTimeout(t) }, [q])
  const search = useApi<SearchResults>(debounced.length >= 2 ? `/search?q=${encodeURIComponent(debounced)}` : null, { keepPrevious: true })

  const go = (to: string) => { closePalette(); navigate(to) }
  const text = q.trim()
  const lower = text.toLowerCase()
  const items: { group: string; items: Item[] }[] = []

  if (text) {
    items.push({ group: 'Ask', items: [{ key: 'ask', kind: 'ask', icon: 'sparkle', title: text, meta: 'Ask & search ↵', go: () => go(`/search?q=${encodeURIComponent(text)}`) }] })
    const pages = PAGES.filter((p) => `${p.title} ${p.words}`.toLowerCase().includes(lower))
    if (pages.length) items.push({ group: 'Go to', items: pages.map((p) => ({ key: `page:${p.to}`, icon: p.icon, title: p.title, go: () => go(p.to) })) })
    const words = lower.split(/\s+/)
    const reports = (overview.data?.reports || []).filter((r) => {
      const hay = `${r.title} ${r.category} ${r.tags.join(' ')} ${r.description}`.toLowerCase()
      return words.every((w) => hay.includes(w.replace(/s$/, '')))
    }).slice(0, 5)
    if (reports.length) items.push({ group: 'Reports', items: reports.map((r) => ({ key: `r:${r.id}`, icon: r.icon, title: r.title, meta: r.category, go: () => go(`/reports/${r.id}`) })) })
    const tables = (search.data?.tables || []).slice(0, 6)
    if (tables.length && debounced) items.push({ group: 'Tables', items: tables.map((t) => ({ key: `t:${t.id}`, icon: DOMAIN_ICON[t.domains[0]] || 'database', title: t.label, meta: `${t.schema}.${t.name}`, go: () => go(`/data/${encodeURIComponent(t.id)}`) })) })
    const columns = (search.data?.columns || []).slice(0, 4)
    if (columns.length && debounced) items.push({ group: 'Columns', items: columns.map((c) => ({ key: `c:${c.table}.${c.column}`, icon: 'columns', title: `${c.label}`, meta: `in ${c.tableLabel}`, go: () => go(`/data/${encodeURIComponent(c.table)}?tab=columns&column=${encodeURIComponent(c.column)}`) })) })
  } else {
    if (questions.length) items.push({ group: 'Recent questions', items: questions.slice(0, 4).map((x) => ({ key: `q:${x}`, kind: 'ask' as const, icon: 'sparkle', title: x, go: () => go(`/search?q=${encodeURIComponent(x)}`) })) })
    if (recents.length) items.push({ group: 'Recently viewed', items: recents.slice(0, 5).map((r) => ({ key: `rec:${r.kind}:${r.id}`, icon: r.kind === 'report' ? 'report' : 'table', title: r.title, meta: r.subtitle, go: () => go(r.kind === 'report' ? `/reports/${r.id}` : `/data/${encodeURIComponent(r.id)}`) })) })
    items.push({ group: 'Go to', items: PAGES.map((p) => ({ key: `page:${p.to}`, icon: p.icon, title: p.title, go: () => go(p.to) })) })
  }

  const flat = items.flatMap((g) => g.items)
  const current = Math.min(active, Math.max(0, flat.length - 1))
  useEffect(() => {
    listRef.current?.querySelector('.palette-item.active')?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % Math.max(1, flat.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + flat.length) % Math.max(1, flat.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); flat[current]?.go() }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette() }
  }

  let index = -1
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closePalette() }}>
      <div className="dialog palette" role="dialog" aria-modal="true" aria-label="Search and ask">
        <div className="palette-input">
          <Icon name="search" size={20} />
          <input autoFocus value={q} placeholder="Ask a question, or find a report, table or column…" onChange={(e) => { setQ(e.target.value); setActive(0) }} onKeyDown={onKey} aria-label="Search" />
          {search.loading && debounced ? <span className="spinner" /> : null}
          <span className="kbd">Esc</span>
        </div>
        <div className="palette-list" ref={listRef}>
          {items.map((g) => (
            <div key={g.group}>
              <div className="menu-label">{g.group}</div>
              {g.items.map((item) => {
                index += 1
                const i = index
                return (
                  <div key={item.key} className={`palette-item${i === current ? ' active' : ''}${item.kind === 'ask' ? ' ask' : ''}`} onMouseMove={() => setActive(i)} onClick={item.go} role="option" aria-selected={i === current}>
                    <span className="ic"><Icon name={item.icon} size={16} /></span>
                    <span className="ellipsis">{item.title}</span>
                    {item.meta ? <span className="meta">{item.meta}</span> : null}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="palette-foot">
          <span><span className="kbd">↑</span> <span className="kbd">↓</span> to move</span>
          <span><span className="kbd">↵</span> to open</span>
          <span style={{ marginLeft: 'auto' }}>Tip: ask things like “toll spend by division last month”</span>
        </div>
      </div>
    </div>
  )
}
