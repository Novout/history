import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryRecruitOrder } from '../types/recruit'
import { HistoryUnitType } from '../types/units'
import { useDefines } from './defines'
import { usePlayer } from './player'

const SQUAD_UNIT_TYPES = ['spearman', 'archer', 'catapult', 'dragon'] as const

/**
 * Recruitment takes time: an order needs as much production as its units cost
 * and the city puts its own production into it every round. One order per
 * city; when done, the units join the city's squad (a new squad if there is
 * none).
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
      (terrain.resources.production +
        terrain.city.resources.production +
        terrain.city.structure.townHall) *
      multiplier

    return Math.max(1, production)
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

  /** Rounds a city needs to train `units`. */
  const getRecruitRounds = (
    terrain: HistoryTerrain,
    units: Record<HistoryUnitType, number>
  ) => Math.ceil(getRequiredProduction(units) / getCityProduction(terrain))

  const getCityOrder = (id: number): HistoryRecruitOrder | undefined =>
    APP.recruitQueue.find((o) => o.terrainId === id)

  /** Rounds left for an order, at the city's current production. */
  const getRoundsLeft = (order: HistoryRecruitOrder): number => {
    const city = APP.terrain[order.terrainId]
    const left = order.required - order.progress

    return Math.max(1, Math.ceil(left / getCityProduction(city)))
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
   * Once per round: every city puts its production into its order; finished
   * orders join the squads. Orders of cities that fell or changed hands are
   * lost.
   */
  const runRecruitment = () => {
    ;[...APP.recruitQueue].forEach((order) => {
      const city = APP.terrain[order.terrainId]

      if (!city?.city || city.owner !== order.owner) {
        removeOrder(order)

        return
      }

      order.progress = Math.min(
        order.required,
        order.progress + getCityProduction(city)
      )

      if (order.progress >= order.required && deliver(order)) removeOrder(order)
    })
  }

  return {
    getCityProduction,
    getRequiredProduction,
    getRecruitRounds,
    getCityOrder,
    getRoundsLeft,
    getProgress,
    getPlayerOrders,
    getQueuedUnits,
    enqueue,
    runRecruitment,
  }
}
