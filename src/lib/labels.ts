import type { FreshStatus } from './types'

/** The icon each business area wears. */
export const DOMAIN_ICON: Record<string, string> = {
  tolls: 'toll', vehicles: 'truck', providers: 'building', operators: 'users', trips: 'route',
  performance: 'gauge', finance: 'money', uber: 'map', other: 'database', Overview: 'sparkle',
  Tolls: 'toll', Vehicles: 'truck', Providers: 'building', Operators: 'users',
}

export const STATUS_TEXT: Record<FreshStatus, string> = {
  fresh: 'Up to date', aging: 'Due for an update', stale: 'Out of date', unknown: 'Not checked yet', untracked: 'No load time recorded', historical: 'Historical slice',
}

/** How often a table loads, phrased for the status column. */
export function cadenceText(cadence: string): string {
  switch (cadence) {
    case 'Daily': return 'Loads daily'
    case 'Several times a week': return 'Loads a few times a week'
    case 'Weekly': return 'Loads weekly'
    case 'Occasionally': return 'Loads now and then'
    case 'Not in the last 30 days': return 'No loads in 30 days'
    case 'Not in the last 60 days': return 'No loads in 60 days'
    case 'No load timestamp': return 'No load time recorded'
    default: return cadence
  }
}
