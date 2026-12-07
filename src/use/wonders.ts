import WONDERS_DEFINE from '../defines/wonders.json'
import { useApplicationStore } from '../store/application'
import { MAP_SIZES, useOptionsState } from '../store/options'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryWonder, HistoryWonderResource } from '../types/wonder'
import { useUtils } from './utils'
import WONDER_LEVELS from '../defines/terrain/generate/wonderLevels.json'
import { useMarvels } from './marvels'
import { useReligion } from './religion'
import { useNaturals } from './naturals'

const WONDERS = WONDERS_DEFINE as HistoryWonder[]

/** Wonders stay at least this many steps apart. */
export const WONDER_SPACING = 3

/**
 * Wonders: rare land hexes that pay a bonus every round (food, production,
 * gold, science or influence) to whoever owns them, by annexing or taking
 * the hex. Bigger maps get more of them (`wonders` in terrain/sizes.json).
 * A wonder hex never holds a city or a building.
 */
export const useWonders = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()
  const utils = useUtils()

  const getWonders = (): HistoryWonder[] => WONDERS

  const getWonder = (id?: string): HistoryWonder | undefined =>
    id ? WONDERS.find((w) => w.id === id) : undefined

  /**
   * How many wonders a new map of the chosen size gets: the size's number
   * times the "Maravilhas" option (half, as is or twice, rounded down), never
   * more than there are different wonders.
   */
  const getWonderCount = (): number =>
    Math.min(
      WONDERS.length,
      Math.floor(
        MAP_SIZES[OPTIONS.map.size].wonders *
          (WONDER_LEVELS[OPTIONS.map.wonders ?? 'normal'] ?? 1)
      )
    )

  /** Land a wonder may stand on: walkable, not water, nothing on it yet. */
  const canHoldWonder = (t: HistoryTerrain) =>
    t.type !== 'water' &&
    t.isAccessible &&
    !t.owner &&
    !t.city &&
    !t.structure &&
    !t.wonder

  /**
   * Puts `count` different wonders on random land hexes of `terrain`,
   * `WONDER_SPACING` steps apart at least. A wonder hex cannot be
   * colonized. Returns the hexes that got one (fewer when the land runs
   * out).
   */
  const placeWonders = (
    terrain: HistoryTerrain[],
    count: number = getWonderCount()
  ): HistoryTerrain[] => {
    const pool = [...WONDERS].sort(() => Math.random() - 0.5)
    const placed: HistoryTerrain[] = []
    const candidates = terrain
      .filter(canHoldWonder)
      .sort(() => Math.random() - 0.5)

    for (const t of candidates) {
      if (placed.length >= count || placed.length >= pool.length) break
      if (placed.some((w) => utils.getHexDistance(w, t) < WONDER_SPACING))
        continue

      t.wonder = pool[placed.length].id
      t.isColonizable = false
      placed.push(t)
    }

    return placed
  }

  /** The wonders a player owns. */
  const getOwnedWonders = (p: HistoryPlayer | null | undefined) =>
    p
      ? APP.terrain.filter((t) => t.wonder && t.owner === p.name)
      : ([] as HistoryTerrain[])

  /** What the player's wonders add to one resource every round. */
  const getWonderBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryWonderResource
  ): number =>
    getOwnedWonders(p).reduce(
      (sum, t) =>
        sum +
        (getWonder(t.wonder)?.bonuses ?? [])
          .filter((b) => b.resource === resource)
          .reduce((s, b) => s + b.value, 0),
      // the marvels the player built (or took) pay the same way, and so
      // does its religion
      useMarvels().getMarvelBonus(p, resource) +
        useReligion().getReligionBonus(p, resource) +
        // and the natural resources its buildings extract
        useNaturals().getNaturalBonus(p, resource)
    )

  return {
    getWonders,
    getWonder,
    getWonderCount,
    placeWonders,
    getOwnedWonders,
    getWonderBonus,
  }
}
