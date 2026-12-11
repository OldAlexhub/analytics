import type { DataLayer, SourceInfo } from './types'

export const LAYER_LABELS: Record<string, string> = {
  Bronze: 'Bronze · Raw', Silver: 'Silver · Cleaned', Gold: 'Gold · Prepared for reporting', Unknown: 'Layer unconfirmed',
}

// Older APIs only expose a naming label. A view or warehouse is never proof of Gold.
export function dataLayerOf(source: Pick<SourceInfo, 'layer' | 'dataLayer'>): DataLayer {
  if (source.dataLayer) return source.dataLayer
  const stage = source.layer === 'Bronze' || source.layer === 'Silver' || source.layer === 'Gold' ? source.layer : null
  return stage
    ? { stage, basis: 'name', detail: 'Inferred from the source naming. Pipeline completion and data quality have not been verified.' }
    : { stage: null, basis: 'unconfirmed', detail: 'The Bronze, Silver or Gold layer is unconfirmed. A SQL view or warehouse location does not establish a layer.' }
}

export const layerKey = (source: Pick<SourceInfo, 'layer' | 'dataLayer'>) => dataLayerOf(source).stage || 'Unknown'
