import CULTURES_DEFINE from '../defines/cultures.json'
import { useApplicationStore } from '../store/application'
import { HistoryCulture, HistoryCultureId } from '../types/culture'
import { HistoryPlayer } from '../types/player'
import { useDefines } from './defines'
import { useNation } from './nation'

export const CULTURES = CULTURES_DEFINE.cultures as HistoryCulture[]

/**
 * Culture: like science, but its own stock. Cities and the Teatro make it
 * every round and it adopts cultures, a tree whose bonuses work like a
 * nation's (`useNation` reads them together).
 */
export const useCulture = () => {
  const APP = useApplicationStore()

  const getCultures = (): HistoryCulture[] => CULTURES

  const getCulture = (id: HistoryCultureId) => CULTURES.find((c) => c.id === id)

  const getStock = (p: HistoryPlayer | null | undefined) => p?.culture ?? 0

  const hasCulture = (
    p: HistoryPlayer | null | undefined,
    id: HistoryCultureId
  ) => !!p?.cultures?.includes(id)

  /** Culture from the player's cities, buildings and cultures each round. */
  const getSources = (p: HistoryPlayer | null | undefined) => {
    if (!p || p.isBarbarian) return { cities: 0, buildings: 0, cultures: 0 }

    const land = APP.terrain.filter((t) => t.owner === p.name)

    return {
      cities: land.filter((t) => t.city).length * CULTURES_DEFINE.perCity,
      buildings: land.reduce(
        (sum, t) =>
          sum +
          (t.structure
            ? (useDefines().getStructureDefine(t.structure)?.culture?.[0] ?? 0)
            : 0),
        0
      ),
      cultures: useNation().getBonus(p, 'culturePerRound'),
    }
  }

  const getIncome = (p: HistoryPlayer | null | undefined): number => {
    const { cities, buildings, cultures } = getSources(p)

    return cities + buildings + cultures
  }

  /** Not adopted yet and every requirement adopted. */
  const isAvailable = (
    p: HistoryPlayer | null | undefined,
    id: HistoryCultureId
  ) => {
    const culture = getCulture(id)

    return (
      !!p &&
      !!culture &&
      !hasCulture(p, id) &&
      culture.requires.every((r) => hasCulture(p, r))
    )
  }

  const canAdopt = (
    p: HistoryPlayer | null | undefined,
    id: HistoryCultureId
  ) => isAvailable(p, id) && getStock(p) >= getCulture(id)!.cost

  /** Pays the culture and gives the bonuses, for good. */
  const adopt = (
    p: HistoryPlayer | null | undefined,
    id: HistoryCultureId
  ): boolean => {
    if (!p || !canAdopt(p, id)) return false

    const culture = getCulture(id)!

    p.culture = getStock(p) - culture.cost
    if (!p.cultures) p.cultures = []
    p.cultures.push(id)
    useNation().applyStats(p, culture.bonuses)

    return true
  }

  /** Columns of the tree: a culture sits after all it requires. */
  const getTier = (id: HistoryCultureId): number => {
    const requires = getCulture(id)?.requires ?? []

    return requires.length ? 1 + Math.max(...requires.map(getTier)) : 0
  }

  return {
    getCultures,
    getCulture,
    getStock,
    hasCulture,
    getSources,
    getIncome,
    isAvailable,
    canAdopt,
    adopt,
    getTier,
  }
}
