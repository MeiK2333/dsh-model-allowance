/**
 * The Host's model catalog, read from the browser.
 */
import type { CatalogGroup, CatalogModel, ModelCatalog, ModelSelectionProjection } from './types.ts'

export interface EffortChoice {
  id: string | undefined
  name?: string
  isDefault?: boolean
  providerDefault?: boolean
}

/** The catalog group one provider route offers. */
export function providerGroup(
  catalog: ModelCatalog | null | undefined,
  provider: string,
): CatalogGroup | undefined {
  const groups = Array.isArray(catalog?.groups) ? catalog.groups : []
  return groups.find((group) => group?.id === provider)
}

/** The models one provider route offers. */
export function modelsForProvider(
  catalog: ModelCatalog | null | undefined,
  provider: string,
): CatalogModel[] {
  const group = providerGroup(catalog, provider)
  const models = Array.isArray(group?.models) ? group.models : []
  return models.filter((model) => typeof model?.id === 'string' && model.id !== '')
}

/** The catalog group that lists a vendor's models, under the Host's own provider id. */
export function providerModelGroup(
  catalog: ModelCatalog | null | undefined,
  routes: readonly (string | null | undefined)[],
): { provider: string; models: CatalogModel[] } | undefined {
  const seen = new Set<string>()
  for (const route of routes) {
    if (typeof route !== 'string' || route === '' || seen.has(route)) continue
    seen.add(route)
    const models = modelsForProvider(catalog, route)
    if (models.length > 0) return { provider: route, models }
  }
  return undefined
}

/** The second-level choices a model with reasoning efforts offers. */
export function effortChoices(model: CatalogModel | undefined): EffortChoice[] | null {
  const reasoning = model?.reasoning
  const efforts = Array.isArray(reasoning?.efforts) ? reasoning.efforts : []
  if (efforts.length === 0) return null
  const entries: EffortChoice[] = efforts
    .filter((effort) => typeof effort?.id === 'string' && effort.id !== '')
    .map((effort) => ({
      id: effort.id,
      name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effort.id,
      isDefault: effort.id === reasoning?.defaultEffort,
    }))
  if (reasoning?.defaultEffort === undefined) {
    entries.unshift({ id: undefined, providerDefault: true })
  }
  return entries
}

/** The model the session uses, when it uses one of this provider's models. */
export function currentModelFor(
  selection: ModelSelectionProjection | null | undefined,
  provider: string | null,
): string | undefined {
  if (provider === null) return undefined
  const next = selection?.next ?? selection?.lastUsed
  if (next?.provider !== provider) return undefined
  return typeof next.model === 'string' ? next.model : undefined
}
