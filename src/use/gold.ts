import GOLD_DEFINE from '../defines/gold.json'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain, HistoryTerrainStructure } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryRecruitOrder } from '../types/recruit'
import { usePlayer } from './player'
import { useRecruit } from './recruit'
import { useTrade } from './trade'
import { useWonders } from './wonders'
import { useNation } from './nation'
import { useDefines } from './defines'
import { useHandicap } from './handicap'
import { useConstruction } from './construction'
import { getRate } from './rates'

export { GOLD_DEFINE }

/**
 * Gold: every empire earns `basePerRound` each round, and trade routes pay
 * more to both ends of the route (`src/defines/trade.json`). It rushes
 * recruit orders and buys buildings (`src/defines/gold.json` for the
 * prices).
 */
export const useGold = () => {
  const APP = useApplicationStore()
  const player = usePlayer()
  const recruit = useRecruit()
  const trade = useTrade()

  const getGold = (p: HistoryPlayer | null | undefined): number => p?.gold ?? 0

  /**
   * Gold the player earns per round: the base every living empire gets
   * (barbarians none), plus its trade routes, wonders and markets, minus the
   * upkeep of its buildings. It may be negative.
   */
  const getGoldIncome = (p: HistoryPlayer | null): number => {
    if (!p || p.isBarbarian || !p.isAlive) return 0

    // the game's gold rate scales what comes in, not the upkeep
    return (
      (GOLD_DEFINE.basePerRound +
        // a leader's flat gold (Mansa Musa)
        useNation().getBonus(p, 'goldPerRound') +
        trade.getTradeBonus(p).gold +
        useWonders().getWonderBonus(p, 'gold') +
        getStructureGold(p)) *
        getRate('gold') -
      getStructureUpkeep(p)
    )
  }

  /** Gold the player's buildings make every round (the Mercado). */
  const getStructureGold = (p: HistoryPlayer | null): number =>
    p
      ? player
          .getTerritories(p)
          .reduce(
            (sum, t) =>
              sum +
              (t.structure
                ? (useDefines().getStructureDefine(t.structure)?.gold?.[0] ?? 0)
                : 0),
            0
          )
      : 0

  /** Gold the player's buildings cost every round: `structureUpkeep` each. */
  const getStructureUpkeep = (p: HistoryPlayer | null): number =>
    p
      ? player.getTerritories(p).filter((t) => t.structure).length *
        GOLD_DEFINE.structureUpkeep
      : 0

  /**
   * The round's gold: the income is added (or the upkeep taken), never
   * below 0. There is no debt: a broke empire just cannot buy or rush.
   */
  const collectGold = (p: HistoryPlayer) => {
    // the difficulty (1-5) scales what the IA empires earn
    const income = useHandicap().scaleGain(p, getGoldIncome(p))

    p.gold = Math.max(0, getGold(p) + income)
  }

  /** Gold that finishes an order now: its missing production, priced. */
  const getRushCost = (order: HistoryRecruitOrder): number =>
    Math.max(
      1,
      Math.ceil(
        Math.max(0, order.required - order.progress) *
          GOLD_DEFINE.rushPerProduction
      )
    )

  /**
   * Pays gold to finish a recruit order of the player's at once. Returns
   * whether the units were delivered (no gold is spent otherwise).
   */
  const rushOrder = (
    p: HistoryPlayer | null,
    order: HistoryRecruitOrder
  ): boolean => {
    if (!p || order.owner !== p.name || !APP.recruitQueue.includes(order))
      return false

    const cost = getRushCost(order)

    if (getGold(p) < cost) return false
    if (!recruit.completeOrder(order)) return false

    p.gold = getGold(p) - cost

    return true
  }

  /** Gold that finishes a construction now: the work it still needs, priced. */
  const getConstructionRushCost = (terrain: HistoryTerrain): number => {
    const c = terrain.construction

    return c
      ? Math.max(
          1,
          Math.ceil(
            Math.max(0, c.required - c.progress) * GOLD_DEFINE.rushPerProduction
          )
        )
      : 0
  }

  /**
   * Pays gold to finish a construction of the player's at once. Returns
   * whether it was finished.
   */
  const rushConstruction = (
    p: HistoryPlayer | null,
    terrain: HistoryTerrain
  ): boolean => {
    if (!p || !terrain.construction || terrain.owner !== p.name) return false

    const cost = getConstructionRushCost(terrain)

    if (getGold(p) < cost) return false

    p.gold = getGold(p) - cost
    useConstruction().finish(terrain)

    return true
  }

  /** Gold that buys a building outright: its food and production, priced. */
  const getStructureGoldCost = (
    type: HistoryTerrainStructure,
    p?: HistoryPlayer | null
  ): number => {
    const { food, production } = player.getStructureCost(type, p)

    return Math.ceil((food + production) * GOLD_DEFINE.structurePerResource)
  }

  return {
    getGold,
    getGoldIncome,
    getStructureUpkeep,
    getStructureGold,
    collectGold,
    getRushCost,
    rushOrder,
    getConstructionRushCost,
    rushConstruction,
    getStructureGoldCost,
  }
}
