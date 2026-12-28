import {
  professionsPreviewCatalog,
  professionsPreviewKeys,
  professionsPreviewPopularKeys,
  professionsPreviewPrices
} from './professions-preview.fixture'
import { createProfessionHandlers } from './professions.handlers'

export const professionsPreviewHandlers = createProfessionHandlers(
  professionsPreviewCatalog,
  professionsPreviewKeys,
  professionsPreviewPrices,
  professionsPreviewPopularKeys
)
