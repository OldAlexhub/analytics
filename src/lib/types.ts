// Shapes of what the Compass server sends back.

export type Agg = 'count' | 'countDistinct' | 'sum' | 'avg' | 'min' | 'max'
export type Bucket = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'dayOfWeek' | 'hour'
export type FilterOp =
  | 'eq' | 'neq' | 'in' | 'notIn' | 'contains' | 'notContains' | 'startsWith' | 'endsWith'
  | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'dateRange' | 'lastNDays'
  | 'isNull' | 'notNull' | 'isEmpty' | 'notEmpty' | 'isTrue' | 'isFalse'

export interface Latest { keys: string[]; orderBy: string }
export interface JoinSpec { table: string; type?: 'left' | 'inner'; on: { left: string; right: string }[]; latest?: Latest }
export interface GroupBy { field: string; bucket?: Bucket; label?: string }
export interface Measure { field?: string; agg: Agg; label?: string }
export interface Filter { field: string; op: FilterOp; value?: unknown }
export interface Sort { field: string; dir: 'asc' | 'desc' }

export interface QuerySpec {
  table: string
  latest?: Latest
  joins?: JoinSpec[]
  columns?: string[]
  groupBy?: GroupBy[]
  measures?: Measure[]
  filters?: Filter[]
  sort?: Sort[]
  limit?: number
}

export type ValueFormat = 'currency' | 'percent' | 'number' | 'date'

export interface ResultColumn {
  key: string
  role: 'measure' | 'dimension'
  label: string
  kind: 'number' | 'date' | 'text' | 'boolean' | string
  format?: ValueFormat
  bucket?: Bucket | null
  field?: string | null
  agg?: Agg
  column?: string | null
}

export type Cell = string | number | boolean | null
export type Row = Record<string, Cell>

export interface DataLayer {
  stage: 'Bronze' | 'Silver' | 'Gold' | null
  basis: 'name' | 'unconfirmed' | 'conflict'
  detail: string
}

export interface SourceInfo {
  id: string
  label: string
  type?: string | null
  layer?: string | null
  dataLayer?: DataLayer
}

export interface QueryResult {
  sources?: SourceInfo[]
  columns: ResultColumn[]
  rows: Row[]
  truncated: boolean
  elapsedMs?: number
  sql?: string
  params?: unknown[]
  cached?: boolean
}

export type FreshStatus = 'fresh' | 'aging' | 'stale' | 'unknown' | 'untracked' | 'historical'

export interface FreshBrief {
  lastLoad: string | null
  status: FreshStatus
  cadence: string
  dataFrom: string | null
  dataTo: string | null
  rows: number | null
}

export interface FreshEntry extends FreshBrief {
  id: string
  loadColumn: string | null
  firstLoad: string | null
  dataColumn: string | null
  history: { date: string; rows: number }[]
  checkedAt: string
  ageHours: number | null
  error?: string
}

export interface TableLite {
  dataLayer?: DataLayer
  historicalWindow?: { sourceId: string; column: string; from: string; to: string } | null
  currentSourceId?: string | null
  recommendedForReporting?: boolean
  id: string
  label: string
  name: string
  schema: string
  database: string
  type: 'TABLE' | 'VIEW'
  layer: string | null
  source: string | null
  domains: string[]
  primaryDomain: string
  columns: number
  rowCount: number | null
  hidden: boolean
  versioned: boolean
  isDefaultDatabase: boolean
  freshness: FreshBrief | null
}

export type ColumnRole = 'date' | 'measure' | 'key' | 'dimension' | 'flag' | 'text'

export interface ColumnInfo {
  name: string
  label: string
  dataType: string
  nullable: boolean
  maxLength: number | null
  role: ColumnRole
  family: 'text' | 'number' | 'date' | 'boolean' | 'guid' | 'other'
  system: boolean
}

export interface Relationship {
  id: string
  from: string
  fromColumn: string
  to: string
  toColumn: string
  kind: 'lookup' | 'shared' | string
  source?: 'declared' | 'inferred'
  reason?: string
  confidence: number
  direction: 'out' | 'in'
  other: string
  column: string
  otherColumn: string
  otherLabel: string
  otherLayer: string | null
  otherDataLayer?: DataLayer
  verification?: { sampled: number; matched: number; matchRate: number; targetRows: number; targetDistinct: number; targetUnique: boolean; checkedAt: string } | null
}

export interface TableDetail extends Omit<TableLite, 'columns' | 'freshness'> {
  columns: ColumnInfo[]
  primaryDate: string | null
  ingestionColumn: string | null
  versionKeys: string[] | null
  sqlName: string
  relationships: Relationship[]
  freshness: FreshEntry | null
}

export interface ColumnStats {
  nonNull?: number
  nullPct?: number
  distinct?: number
  trueCount?: number
  min?: Cell
  max?: Cell
  sum?: number
  avg?: number
  parsedPct?: number
  maxLength?: number
  top?: { value: Cell; count: number }[]
}

export type TileType = 'kpi' | 'area' | 'column' | 'bar' | 'stacked' | 'table'

export interface Tile {
  id: string
  title: string
  type: TileType
  size: 's' | 'm' | 'l'
  spec: QuerySpec
  bind?: Record<string, string>
  optional?: boolean
  error?: string
}

export interface Profile {
  id: string
  rowCount: number
  currentRows: number | null
  versionKeys: string[] | null
  profiledAt: string
  elapsedMs: number
  columns: (ColumnInfo & { stats: ColumnStats })[]
  suggestions: { tiles: Tile[]; date: string | null; rowCount: number }
}

export interface ReportFilter {
  id: string
  type: 'dateRange' | 'select'
  label: string
  table: string
  column: string
}

export interface ReportFreshness {
  sources: (SourceInfo & Partial<FreshBrief>)[]
  status: FreshStatus
  lastUpdated: string | null
  newestUpdate: string | null
}

export interface ReportSummary {
  origin?: 'curated' | 'generated'
  sourceLayer?: string | null
  note?: string
  partial?: boolean
  readyTileCount?: number
  id: string
  title: string
  category: string
  icon: string
  featured?: boolean
  description: string
  tags: string[]
  tables: string[]
  available: boolean
  missing?: string[]
  tileCount: number
  freshness: ReportFreshness
}

export interface Report extends Omit<ReportSummary, 'tileCount'> {
  filters?: ReportFilter[]
  tiles: Tile[]
}

export interface Overview {
  catalog: { refreshedAt: string | null; refreshing: boolean; error: string | null }
  tables: { total: number; visible: number }
  freshness: {
    counts: Record<FreshStatus, number>
    lastLoad: string | null
    recent: (SourceInfo & { lastLoad: string; status: FreshStatus })[]
    progress: FreshProgress
  }
  domains: { id: string; label: string; tables: number }[]
  reports: ReportSummary[]
  examples: string[]
}

export interface FreshProgress { running: boolean; checkedAt: string | null; done: number; total: number }

export interface SearchResults {
  query: string
  reports: { type: 'report'; id: string; title: string; description: string; category: string; available: boolean; score: number }[]
  tables: { type: 'table'; id: string; label: string; name: string; schema: string; database: string; layer: string | null; dataLayer?: DataLayer; source: string | null; domains: string[]; columns: number; rowCount: number | null; matchedColumns: string[]; score: number }[]
  columns: { type: 'column'; table: string; tableLabel: string; layer: string | null; dataLayer?: DataLayer; column: string; label: string; role: ColumnRole; dataType: string }[]
  domains: { type: 'domain'; id: string; label: string; tables: number }[]
}

export interface ValueHit {
  dataLayer?: DataLayer
  table: string
  label: string
  layer: string | null
  source: string | null
  schema: string
  domains: string[]
  total: number
  matchedColumns: string[]
  columns: { name: string; label: string }[]
  rows: Record<string, Cell>[]
}

export interface AskPiece { kind: 'measure' | 'group' | 'time' | 'filter' | 'sort' | 'source'; text: string; hint?: string; table?: string }

export interface AskAnswer {
  question: string
  understood: boolean
  message?: string
  examples?: string[]
  subject?: { id: string; label: string; table: string; generic: boolean }
  spec?: QuerySpec
  chart?: TileType
  title?: string
  pieces?: AskPiece[]
  ignored?: string[]
  alternatives?: { id: string; label: string }[]
  result?: QueryResult
  freshness?: FreshBrief | null
  note?: string | null
}

// ─── Vehicle toll lookup ───

export interface TollRow {
  match?: { status: 'linked' | 'review'; reason: string }
  vin?: string | null
  fleetId?: string | null
  plate?: string | null
  reconciliationConflict?: string
  duplicateCount?: number
  sourceTable?: SourceInfo
  date: string
  time: string | null
  number: string | null
  network: string
  agency: string | null
  plaza: string | null
  amount: number | null
  tag: string | null
  unit: string | null
  division: string | null
  provider: string | null
  driver: string | null
  /** matched: in a statement already tied to vehicles; daily: raw daily file, not matched yet */
  source: 'matched' | 'daily'
  loaded: string | null
}

export interface TollTag { number: string; plate?: string | null; name?: string | null; status?: string | null; network: string | null; basis?: string; periodFrom?: string | null; periodTo?: string | null; loaded?: string | null }

export interface TollVehicle {
  key?: string
  identityKind?: 'vehicle' | 'tag' | 'plate'
  fleetIds?: string[]
  excluded?: number
  duplicatesRemoved?: number
  invalidRows?: number
  unit: string | null
  plate: string | null
  tollPass: string | null
  vin: string | null
  division: string | null
  provider: string | null
  status: string | null
  archived: boolean
  make: string | null
  model: string | null
  year: string | null
  inFleet: boolean
  matchedBy: string | null
  transponders: TollTag[]
  tags: TollTag[]
  notes: string[]
  networks: string[]
  transactions: TollRow[]
  failed: string[]
  truncated: boolean
  tollPassConflict?: boolean
}

export interface TollFeedCoverage { id: string; label: string; table: string; sourceTable?: SourceInfo; kind: 'matched' | 'daily'; from: string | null; to: string | null; days: number; status?: 'ok' | 'unavailable' | 'limited'; lastLoad: string | null }
export interface TollNetworkCoverage { network: string; days: string[]; feeds: TollFeedCoverage[] }

export interface TollLookup {
  needsSelection?: boolean
  selectedKey?: string
  candidates?: TollCandidate[]
  issues?: string[]
  query: string
  tokens: string[]
  window: { from: string | null; to: string | null; label: string } | null
  mentionsTolls: boolean
  onlyIdentifier: boolean
  vehicles: TollVehicle[]
  coverage: Record<string, TollNetworkCoverage>
}

export interface TollCandidate {
  key: string
  identityKind: 'vehicle' | 'tag' | 'plate'
  unit: string | null
  plate: string | null
  vin: string | null
  division: string | null
  archived: boolean
  identifier: string | null
  matchedBy: string | null
}
