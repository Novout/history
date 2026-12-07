import NATURALS_DEFINE from '../defines/naturals.json'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain, HistoryTerrainStructure } from '../types/map'
import { HistoryMarvelResource } from '../types/marvel'
import { HistoryNatural } from '../types/natural'
import { HistoryPlayer } from '../types/player'

const NATURALS = NATURALS_DEFINE.resources as HistoryNatural[]

/**
 * Natural resources: a few hexes of a new map hold one (`terrain.natural`,
 * kept in saves). The hex's owner gets its bonus every round while one of its
 * buildings stands there; a city on the hex stops it. Snow and mountains
 * never hold any.
 */
export const useNaturals = () => {
  const APP = useApplicationStore()

  const getNaturals = (): HistoryNatural[] => NATURALS

  const getNatural = (id?: string): HistoryNatural | undefined =>
    id ? NATURALS.find((n) => n.id === id) : undefined

  /** The resources that may appear on a terrain. */
  const getFor = (terrain: HistoryTerrain) =>
    terrain.type === 'snow' || terrain.type === 'mountain'
      ? []
      : NATURALS.filter((n) => n.terrain.includes(terrain.type))

  const canHold = (t: HistoryTerrain) =>
    !t.city && !t.wonder && !t.natural && !t.owner && getFor(t).length > 0

  /**
   * Scatters resources on `share` of the hexes that can hold one (at least
   * `min`). Returns the hexes that got one.
   */
  const placeNaturals = (terrain: HistoryTerrain[]): HistoryTerrain[] => {
    const free = terrain.filter(canHold)
    const count = Math.min(
      free.length,
      Math.max(
        NATURALS_DEFINE.min,
        Math.round(free.length * NATURALS_DEFINE.share)
      )
    )
    const picked = [...free].sort(() => Math.random() - 0.5).slice(0, count)

    picked.forEach((t) => {
      const options = getFor(t)

      t.natural = options[Math.floor(Math.random() * options.length)].id
    })

    return picked
  }

  /** Whether the resource of a hex is being extracted right now. */
  const isExtracted = (t: HistoryTerrain): boolean => {
    const natural = getNatural(t.natural)

    return (
      !!natural &&
      !t.city &&
      !!t.structure &&
      natural.structures.includes(t.structure)
    )
  }

  /** The building that would extract the hex's resource on this terrain. */
  const getExtractor = (
    t: HistoryTerrain,
    fits: (type: HistoryTerrainStructure) => boolean
  ): HistoryTerrainStructure | undefined =>
    getNatural(t.natural)?.structures.find(fits)

  /** What the player's extracted resources add to one resource each round. */
  const getNaturalBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryMarvelResource
  ): number =>
    p
      ? APP.terrain
          .filter((t) => t.natural && t.owner === p.name && isExtracted(t))
          .reduce(
            (sum, t) =>
              sum +
              getNatural(t.natural)!
                .bonuses.filter((b) => b.resource === resource)
                .reduce((s, b) => s + b.value, 0),
            0
          )
      : 0

  return {
    getNaturals,
    getNatural,
    getFor,
    canHold,
    placeNaturals,
    isExtracted,
    getExtractor,
    getNaturalBonus,
  }
}
