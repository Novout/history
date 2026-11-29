import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import TRADE_DEFINE from '../defines/trade.json'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryTradeRoute } from '../types/trade'
import { useDiplomacy } from './diplomacy'
import { usePlayer } from './player'
import { useNation } from './nation'
import { useTechnology } from './technology'
import { getRate } from './rates'

export interface HistoryTradeBonus {
  food: number
  production: number
  /** Gold per round: both the sender and the receiver of a route get some */
  gold: number
}

/**
 * Trade routes: a city opens a route to a city of another player it knows and
 * is not at war with. Each round the origin's owner gets `TRADE_DEFINE.origin`
 * and the destination's owner `TRADE_DEFINE.destination`. A city takes part in
 * one route at most; war between the two owners cancels their routes.
 */
export const useTrade = () => {
  const APP = useApplicationStore()

  const player = usePlayer()

  const getRoutes = (): HistoryTradeRoute[] => APP.tradeRoutes

  /** The route a city takes part in, as origin or destination. */
  const getCityRoute = (id: number): HistoryTradeRoute | undefined =>
    APP.tradeRoutes.find((r) => r.from === id || r.to === id)

  const getRoutesBetween = (a: HistoryPlayer, b: HistoryPlayer) =>
    APP.tradeRoutes.filter(
      (r) =>
        (r.fromOwner === a.name && r.toOwner === b.name) ||
        (r.fromOwner === b.name && r.toOwner === a.name)
    )

  /**
   * Whether `p` may trade with `name`: a living empire (no barbarians), not
   * at war, and met by both sides. Knowing the other is not enough: an IA
   * may have seen the human before the human met it, and neither opens nor
   * receives a route until both have met.
   */
  const isPartner = (p: HistoryPlayer, name: string) => {
    const other = player.getPlayer(name)

    return (
      !!other &&
      other.isAlive &&
      !other.isBarbarian &&
      other.name !== p.name &&
      p.players.known.includes(name) &&
      other.players.known.includes(p.name) &&
      useDiplomacy().getRelation(p, name) !== 'enemy'
    )
  }

  /** Foreign cities `p` can open a route to (they have no route yet). */
  const getPartnerCities = (p: HistoryPlayer | null): HistoryTerrain[] => {
    if (!p || p.isBarbarian) return []

    return APP.terrain.filter(
      (t) =>
        !!t.city && !!t.owner && isPartner(p, t.owner) && !getCityRoute(t.id)
    )
  }

  /** Routes `p` opened (as origin). Routes others open to it do not count. */
  const getOpenedRoutes = (p: HistoryPlayer | null): HistoryTradeRoute[] =>
    p ? APP.tradeRoutes.filter((r) => r.fromOwner === p.name) : []

  /** How many routes `p` may open: `routesPerPlayer` plus its nation bonus. */
  /**
   * Routes a player may open: the base for everyone, plus its nation's bonus
   * (Mercantil) and its technologies' (Comércio).
   */
  const getRouteLimit = (p: HistoryPlayer | null): number =>
    // the game's trade route rate scales the limit, never below 1
    Math.max(
      1,
      Math.floor(
        (TRADE_DEFINE.routesPerPlayer +
          useNation().getBonus(p, 'tradeRoutes') +
          useTechnology().getTradeRouteBonus(p)) *
          getRate('tradeRoutes')
      )
    )

  const canCreateRoute = (
    p: HistoryPlayer | null,
    origin: HistoryTerrain,
    destination: HistoryTerrain
  ) =>
    !!p &&
    !!origin.city &&
    origin.owner === p.name &&
    !getCityRoute(origin.id) &&
    getOpenedRoutes(p).length < getRouteLimit(p) &&
    getPartnerCities(p).some((t) => t.id === destination.id)

  const createRoute = (
    p: HistoryPlayer | null,
    origin: HistoryTerrain,
    destination: HistoryTerrain
  ): boolean => {
    if (!canCreateRoute(p, origin, destination)) return false

    APP.tradeRoutes.push({
      from: origin.id,
      to: destination.id,
      fromOwner: p!.name,
      toOwner: destination.owner as string,
      createdRound: useCycleState().round,
    })

    if (destination.owner === APP.player?.name)
      useToast().info(
        `${p!.name} abriu uma rota comercial com ${destination.city!.name}!`
      )

    // Caravaneira: every route it opens pays influence at once
    const influence = useNation().getBonus(p, 'routeInfluence')

    if (influence > 0) {
      p!.resources.influence += influence

      if (p === APP.player)
        useToast().success(`+${influence} de influência pela nova rota!`)
    }

    return true
  }

  const removeRoute = (route: HistoryTradeRoute) => {
    const index = APP.tradeRoutes.indexOf(route)

    if (index >= 0) APP.tradeRoutes.splice(index, 1)
  }

  const cityName = (id: number) => APP.terrain[id]?.city?.name ?? `${id}`

  /** Cancels a route; the human is told when it loses one it takes part in. */
  const cancelRoute = (route: HistoryTradeRoute, reason: string) => {
    removeRoute(route)

    const me = APP.player?.name

    if (me && (route.fromOwner === me || route.toOwner === me))
      useToast().warning(
        `Rota comercial ${cityName(route.from)} → ${cityName(route.to)} cancelada: ${reason}.`
      )
  }

  /** War ends every route between the two players. */
  const cancelRoutesBetween = (a: HistoryPlayer, b: HistoryPlayer) => {
    getRoutesBetween(a, b).forEach((route) => cancelRoute(route, 'guerra'))
  }

  /** A route still holds: both cities stand with the same owners, at peace. */
  const isRouteValid = (route: HistoryTradeRoute) => {
    const from = APP.terrain[route.from]
    const to = APP.terrain[route.to]

    if (!from?.city || !to?.city) return false
    if (from.owner !== route.fromOwner || to.owner !== route.toOwner)
      return false

    const owner = player.getPlayer(route.fromOwner)

    return !!owner && isPartner(owner, route.toOwner)
  }

  /** Drops routes whose cities fell or changed hands. Run once per round. */
  const validateRoutes = () => {
    ;[...APP.tradeRoutes]
      .filter((route) => !isRouteValid(route))
      .forEach((route) => cancelRoute(route, 'a cidade mudou de dono'))
  }

  /** Food and production per round `p` gets from its routes. */
  const getTradeBonus = (p: HistoryPlayer | null): HistoryTradeBonus => {
    const bonus = { food: 0, production: 0, gold: 0 }

    if (!p) return bonus

    APP.tradeRoutes.filter(isRouteValid).forEach((route) => {
      const side =
        route.fromOwner === p.name
          ? TRADE_DEFINE.origin
          : route.toOwner === p.name
            ? TRADE_DEFINE.destination
            : undefined

      if (!side) return

      bonus.food += side.food
      bonus.production += side.production
      // Caravaneira: more gold on each of its routes
      bonus.gold += side.gold + useNation().getBonus(p, 'routeGold')
    })

    return bonus
  }

  return {
    getRoutes,
    getCityRoute,
    getRoutesBetween,
    getOpenedRoutes,
    getRouteLimit,
    getPartnerCities,
    canCreateRoute,
    createRoute,
    cancelRoute,
    cancelRoutesBetween,
    isRouteValid,
    validateRoutes,
    getTradeBonus,
  }
}
