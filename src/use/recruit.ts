import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryRecruitOrder } from '../types/recruit'
import { HistoryUnitType } from '../types/units'
import { useDefines } from './defines'
import { usePlayer } from './player'
import { useNation } from './nation'
import { getRate } from './rates'

const SQUAD_UNIT_TYPES = ['spearman', 'archer', 'catapult', 'dragon'] as const

/**
 * Share of the empire's production per round that also goes into training,
 * split among the empire's recruit orders. Kept low so a big empire recruits
 * faster without recruiting at once.
 */
export const EMPIRE_RECRUIT_SHARE = 0.1

/**
 * Recruitment takes time: an order needs as much production as its units cost
 * and every round the city puts its own production into it, plus a small
 * share of the empire's production (`EMPIRE_RECRUIT_SHARE`, split among the
 * empire's orders). One order per city; when done, the units join the city's
 * squad (a new squad if there is none).
 */
export const useRecruit = () => {
  const APP = useApplicationStore()

  const player = usePlayer()
  const defines = useDefines()

  /** Production a city puts into its recruit order every round (at least 1). */
  const getCityProduction = (terrain: HistoryTerrain): number => {
    if (!terrain.city) return 0

    const owner = terrain.owner ? player.getPlayer(terrain.owner) : false
    const multiplier = owner ? player.getMultiplier(owner, 'production') : 1

    const production =
      player.getTerritoryYield(owner || null, terrain, 'production') *
      multiplier *
      getRate('production')

    return Math.max(1, production)
  }

  /**
   * The empire's help to one recruit order this round: its share of the
   * owner's production per round (never negative), split among `orders`.
   */
  const getEmpireBonus = (
    owner: HistoryPlayer | null | undefined,
    orders: number
  ): number => {
    if (!owner) return 0

    const empire = Math.max(0, player.getProduction(owner))

    return (empire * EMPIRE_RECRUIT_SHARE) / Math.max(1, orders)
  }

  /**
   * Production a city puts into recruitment every round: its own plus the
   * empire's share. With `planning` (the estimate before ordering) the new
   * order counts among the empire's orders.
   */
  const getRecruitProduction = (
    terrain: HistoryTerrain,
    { planning = false }: { planning?: boolean } = {}
  ): number => {
    if (!terrain.city) return 0

    const owner = terrain.owner ? player.getPlayer(terrain.owner) || null : null
    const orders =
      getPlayerOrders(owner).length +
      (planning && !getCityOrder(terrain.id) ? 1 : 0)

    // a leader may train troops faster (Júlio César)
    return (
      (getCityProduction(terrain) + getEmpireBonus(owner, orders)) *
      (1 + useNation().getBonus(owner, 'recruitSpeed'))
    )
  }

  /** Production needed to train `units`: their production cost (at least 1). */
  const getRequiredProduction = (units: Record<HistoryUnitType, number>) => {
    const define = defines.getUnits()

    const required = SQUAD_UNIT_TYPES.reduce(
      (sum, type) => sum + (units[type] || 0) * define[type].cost.production,
      0
    )

    return Math.max(1, required)
  }

  /** Rounds a city needs to train `units` (an order not placed yet). */
  const getRecruitRounds = (
    terrain: HistoryTerrain,
    units: Record<HistoryUnitType, number>
  ) =>
    Math.ceil(
      getRequiredProduction(units) /
        getRecruitProduction(terrain, { planning: true })
    )

  const getCityOrder = (id: number): HistoryRecruitOrder | undefined =>
    APP.recruitQueue.find((o) => o.terrainId === id)

  /** Rounds left for an order, at the city's current production. */
  const getRoundsLeft = (order: HistoryRecruitOrder): number => {
    const city = APP.terrain[order.terrainId]
    const left = order.required - order.progress

    return Math.max(1, Math.ceil(left / getRecruitProduction(city)))
  }

  const getProgress = (order: HistoryRecruitOrder): number =>
    Math.min(1, order.progress / order.required)

  const getPlayerOrders = (p: HistoryPlayer | null) =>
    p ? APP.recruitQueue.filter((o) => o.owner === p.name) : []

  /** Units `p` is still training, by head and by weight (military capacity). */
  const getQueuedUnits = (p: HistoryPlayer | null) => {
    const define = defines.getUnits()

    return getPlayerOrders(p).reduce(
      (total, order) => {
        SQUAD_UNIT_TYPES.forEach((type) => {
          total.count += order.units[type] || 0
          total.weight += (order.units[type] || 0) * define[type].weight
        })

        return total
      },
      { count: 0, weight: 0 }
    )
  }

  const enqueue = (
    p: HistoryPlayer,
    terrain: HistoryTerrain,
    units: Record<HistoryUnitType, number>
  ) => {
    APP.recruitQueue.push({
      terrainId: terrain.id,
      owner: p.name,
      units: { ...units },
      required: getRequiredProduction(units),
      progress: 0,
      startedRound: useCycleState().round,
    })
  }

  const removeOrder = (order: HistoryRecruitOrder) => {
    const index = APP.recruitQueue.indexOf(order)

    if (index >= 0) APP.recruitQueue.splice(index, 1)
  }

  /**
   * The trained units join the city's squad. Returns false if they have to
   * wait: another player's squad or a squad in battle holds the city.
   */
  const deliver = (order: HistoryRecruitOrder): boolean => {
    const city = APP.terrain[order.terrainId]
    const owner = player.getPlayer(order.owner)

    if (!owner) return true

    if (city.units && (city.units.owner !== owner.name || city.units.inCombat))
      return false

    if (!city.units) {
      const squad = defines.getUnits()
      squad.owner = owner.name
      squad.squad = defines.getRandomSquadName()

      APP.setSquad(city, squad)
    }

    SQUAD_UNIT_TYPES.forEach((type) => {
      city.units![type].count += order.units[type] || 0
    })

    APP.setSquadSprite(city)

    if (owner === APP.player)
      useToast().success(`Tropas recrutadas em ${city.city?.name}!`)

    return true
  }

  /**
   * Finishes an order now: the units join the city's squad. Returns false
   * (the order is left as it was) when they cannot be delivered now.
   */
  const completeOrder = (order: HistoryRecruitOrder): boolean => {
    const progress = order.progress

    order.progress = order.required

    if (!deliver(order)) {
      order.progress = progress

      return false
    }

    removeOrder(order)

    return true
  }

  /**
   * Once per round: every city puts its production into its order; finished
   * orders join the squads. Orders of cities that fell or changed hands are
   * lost.
   */
  const runRecruitment = () => {
    // the empire's share is split among the orders it has this round
    const orders = new Map<string, number>()
    APP.recruitQueue.forEach((o) =>
      orders.set(o.owner, (orders.get(o.owner) ?? 0) + 1)
    )

    ;[...APP.recruitQueue].forEach((order) => {
      const city = APP.terrain[order.terrainId]

      if (!city?.city || city.owner !== order.owner) {
        removeOrder(order)

        return
      }

      const owner = player.getPlayer(order.owner) || null

      order.progress = Math.min(
        order.required,
        order.progress +
          getCityProduction(city) +
          getEmpireBonus(owner, orders.get(order.owner) ?? 1)
      )

      if (order.progress >= order.required && deliver(order)) removeOrder(order)
    })
  }

  return {
    getCityProduction,
    getEmpireBonus,
    getRecruitProduction,
    getRequiredProduction,
    getRecruitRounds,
    getCityOrder,
    getRoundsLeft,
    getProgress,
    getPlayerOrders,
    getQueuedUnits,
    enqueue,
    completeOrder,
    runRecruitment,
  }
}
