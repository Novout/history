import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useTrade } from '../use/trade'
import { useDiplomacy, OPINION_PER_ROUND } from '../use/diplomacy'
import { usePlayer } from '../use/player'
import { useIA } from '../use/ia'
import { useNation } from '../use/nation'
import TRADE_DEFINE from '../defines/trade.json'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// 6x6 map. Player 1 has cities at (0,0) and (0,5); IA 1 at (5,5); IA 2 at (5,0).
let me: HistoryPlayer
let ia1: HistoryPlayer
let ia2: HistoryPlayer
let barbarian: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  const city = (x: number, y: number, owner: string, name: string) =>
    Object.assign(grid[y * 6 + x], { owner, city: makeCity({ name }) })

  city(0, 0, 'Player 1', 'Roma')
  city(0, 5, 'Player 1', 'Ostia')
  city(5, 5, 'IA 1', 'Cartago')
  city(5, 0, 'IA 2', 'Atenas')
  city(3, 0, 'Bárbaros 1', 'Acampamento')

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [
    makePlayer({ name: 'IA 1', isIA: 'default' }),
    makePlayer({ name: 'IA 2', isIA: 'default' }),
  ]
  store.barbarians = [
    makePlayer({ name: 'Bárbaros 1', isIA: 'barbarian', isBarbarian: true }),
  ]
  store.tradeRoutes = []

  me = store.player!
  ;[ia1, ia2] = store.IA
  barbarian = store.barbarians[0]

  // everybody has met
  ;[me, ia1, ia2].forEach((a) =>
    [me, ia1, ia2, barbarian].forEach((b) => {
      if (a !== b) a.players.known.push(b.name)
    })
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('partners', () => {
  it('are cities of known players at peace, never barbarians', () => {
    const ids = useTrade()
      .getPartnerCities(me)
      .map((t) => t.id)

    expect(ids.sort((a, b) => a - b)).toEqual(
      [at(5, 0).id, at(5, 5).id].sort((a, b) => a - b)
    )
  })

  it('leave out players at war and players not met', () => {
    useDiplomacy().declareWar(me, ia1)
    me.players.known = me.players.known.filter((n) => n !== ia2.name)

    expect(useTrade().getPartnerCities(me)).toEqual([])
  })

  it('leave out a player the other side has not met yet', () => {
    // IA 2 saw the human first: the human has not met it
    me.players.known = me.players.known.filter((n) => n !== ia2.name)

    expect(
      useTrade()
        .getPartnerCities(ia2)
        .some((t) => t.owner === me.name)
    ).toBe(false)
    expect(useTrade().createRoute(ia2, at(5, 0), at(0, 0))).toBe(false)
  })

  it('open once both sides have met', () => {
    me.players.known = me.players.known.filter((n) => n !== ia2.name)
    useDiplomacy().meet(me, ia2)

    expect(useTrade().createRoute(ia2, at(5, 0), at(0, 0))).toBe(true)
  })

  it('include allies', () => {
    useDiplomacy().makeAlliance(me, ia1)

    expect(
      useTrade()
        .getPartnerCities(me)
        .map((t) => t.id)
    ).toContain(at(5, 5).id)
  })
})

describe('routes', () => {
  it('open from an own city to a partner city', () => {
    expect(useTrade().createRoute(me, at(0, 0), at(5, 5))).toBe(true)

    expect(APP().tradeRoutes).toEqual([
      {
        from: at(0, 0).id,
        to: at(5, 5).id,
        fromOwner: me.name,
        toOwner: ia1.name,
        createdRound: 1,
      },
    ])
  })

  it('allow one route per city, as origin or destination', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))

    // Roma already trades
    expect(trade.createRoute(me, at(0, 0), at(5, 0))).toBe(false)
    // Cartago already trades
    expect(trade.createRoute(me, at(0, 5), at(5, 5))).toBe(false)
    expect(trade.createRoute(ia2, at(5, 0), at(0, 0))).toBe(false)

    // Ostia and Atenas are free
    expect(trade.createRoute(me, at(0, 5), at(5, 0))).toBe(true)
    expect(APP().tradeRoutes).toHaveLength(2)
  })

  it('do not open from a city of someone else or from land without a city', () => {
    const trade = useTrade()
    at(1, 0).owner = me.name

    expect(trade.createRoute(me, at(5, 0), at(5, 5))).toBe(false)
    expect(trade.createRoute(me, at(1, 0), at(5, 5))).toBe(false)
  })

  it('tell the human when an IA opens a route to its city', () => {
    useTrade().createRoute(ia1, at(5, 5), at(0, 0))

    expect(useToast().info).toHaveBeenCalledWith(
      'IA 1 abriu uma rota comercial com Roma!'
    )
  })
})

describe('bonus', () => {
  it('gives food and production to both sides, more to the origin', () => {
    const trade = useTrade()
    const before = {
      me: usePlayer().getFood(me),
      ia: usePlayer().getProduction(ia1),
    }

    trade.createRoute(me, at(0, 0), at(5, 5))

    expect(trade.getTradeBonus(me)).toEqual(TRADE_DEFINE.origin)
    expect(trade.getTradeBonus(ia1)).toEqual(TRADE_DEFINE.destination)
    expect(trade.getTradeBonus(ia2)).toEqual({ food: 0, production: 0, gold: 0 })
    expect(usePlayer().getFood(me)).toBe(before.me + TRADE_DEFINE.origin.food)
    expect(usePlayer().getProduction(ia1)).toBe(
      before.ia + TRADE_DEFINE.destination.production
    )
  })

  it('adds up over several routes', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))
    trade.createRoute(me, at(0, 5), at(5, 0))

    expect(trade.getTradeBonus(me).food).toBe(2 * TRADE_DEFINE.origin.food)
  })

  it('brings the two players closer every round', () => {
    useTrade().createRoute(me, at(0, 0), at(5, 5))

    expect(useDiplomacy().getOpinionModifiers(ia1, me)).toContainEqual({
      label: 'Rota comercial',
      value: OPINION_PER_ROUND.TRADE,
    })
  })
})

describe('cancelling', () => {
  it('war cancels the routes between the two players', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))
    trade.createRoute(me, at(0, 5), at(5, 0))

    useDiplomacy().declareWar(ia1, me)

    expect(APP().tradeRoutes.map((r) => r.toOwner)).toEqual([ia2.name])
    expect(useToast().warning).toHaveBeenCalledWith(
      'Rota comercial Roma → Cartago cancelada: guerra.'
    )
  })

  it('a city changing hands ends the route and its bonus', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))

    at(5, 5).owner = ia2.name
    expect(trade.getTradeBonus(me)).toEqual({ food: 0, production: 0, gold: 0 })

    trade.validateRoutes()
    expect(APP().tradeRoutes).toEqual([])
  })

  it('a destroyed city ends the route', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))

    at(5, 5).city = undefined
    trade.validateRoutes()

    expect(APP().tradeRoutes).toEqual([])
  })

  it('the human can cancel a route', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))

    trade.cancelRoute(APP().tradeRoutes[0], 'cancelada por você')

    expect(APP().tradeRoutes).toEqual([])
    expect(trade.createRoute(me, at(0, 0), at(5, 0))).toBe(true)
  })
})

describe('limit', () => {
  beforeEach(() => {
    // a third city for each side
    Object.assign(at(2, 2), {
      owner: me.name,
      city: makeCity({ name: 'Nápoles' }),
    })
    Object.assign(at(2, 5), {
      owner: ia1.name,
      city: makeCity({ name: 'Útica' }),
    })
  })

  it('lets a player open 2 routes', () => {
    const trade = useTrade()

    expect(trade.getRouteLimit(me)).toBe(2)
    expect(trade.createRoute(me, at(0, 0), at(5, 5))).toBe(true)
    expect(trade.createRoute(me, at(0, 5), at(5, 0))).toBe(true)
    expect(trade.createRoute(me, at(2, 2), at(2, 5))).toBe(false)

    expect(trade.getOpenedRoutes(me)).toHaveLength(2)
  })

  it('does not count routes other players open to its cities', () => {
    const trade = useTrade()
    trade.createRoute(ia1, at(5, 5), at(0, 0))
    trade.createRoute(ia2, at(5, 0), at(0, 5))

    expect(trade.getOpenedRoutes(me)).toHaveLength(0)
    expect(trade.createRoute(me, at(2, 2), at(2, 5))).toBe(true)
  })

  it('frees a slot when a route is cancelled', () => {
    const trade = useTrade()
    trade.createRoute(me, at(0, 0), at(5, 5))
    trade.createRoute(me, at(0, 5), at(5, 0))

    trade.cancelRoute(APP().tradeRoutes[0], 'cancelada por você')

    expect(trade.createRoute(me, at(2, 2), at(2, 5))).toBe(true)
  })

  it('gives Mercantil nations 2 more routes', () => {
    useNation().applyNation(me, 'mercantile')
    const trade = useTrade()

    expect(trade.getRouteLimit(me)).toBe(4)
    expect(trade.createRoute(me, at(0, 0), at(5, 5))).toBe(true)
    expect(trade.createRoute(me, at(0, 5), at(5, 0))).toBe(true)
    expect(trade.createRoute(me, at(2, 2), at(2, 5))).toBe(true)
  })

  it('keeps the IA within its limit', () => {
    Object.assign(at(3, 3), { owner: ia1.name, city: makeCity() })
    ia1.opinions[me.name] = 10
    ia1.opinions[ia2.name] = 10

    useIA().openTradeRoutes(ia1)

    expect(useTrade().getOpenedRoutes(ia1)).toHaveLength(2)
  })
})

describe('IA', () => {
  it('opens routes to partners it does not dislike, allies first', () => {
    Object.assign(at(2, 3), { owner: ia1.name, city: makeCity() })
    useDiplomacy().makeAlliance(ia1, ia2)
    ia1.opinions[me.name] = 10

    useIA().openTradeRoutes(ia1)

    const routes = APP().tradeRoutes
    expect(routes).toHaveLength(2)
    // the ally comes first; the second city trades with the human
    expect(routes[0].toOwner).toBe(ia2.name)
    expect(routes[1].toOwner).toBe(me.name)
  })

  it('does not trade with players it dislikes', () => {
    ia1.opinions[me.name] = -5
    ia1.opinions[ia2.name] = -5

    useIA().openTradeRoutes(ia1)

    expect(APP().tradeRoutes).toEqual([])
  })
})
