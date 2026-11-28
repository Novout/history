import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useNation } from '../use/nation'
import { useTrade } from '../use/trade'
import { useGold } from '../use/gold'
import { HistoryPlayer } from '../types/player'
import TRADE_DEFINE from '../defines/trade.json'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// 6x6 map. Player 1 (Caravaneira) has a city at (2,2); IA 1 at (5,5) and
// (0,5); they know each other.
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[5 * 6 + 5], { owner: 'IA 1', city: makeCity() })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  useNation().applyNation(me, 'caravan')
  me.players.known.push(ia.name)
  ia.players.known.push(me.name)
})

describe('Caravaneira', () => {
  it('has three trade bonuses', () => {
    expect(useNation().getNation('caravan')).toMatchObject({
      name: 'Caravaneira',
    })
    expect(useNation().getNation('caravan')?.bonuses).toHaveLength(3)
  })

  it('gets 50 influence for every trade route it opens', () => {
    const influence = me.resources.influence

    expect(useTrade().createRoute(me, at(2, 2), at(5, 5))).toBe(true)

    expect(me.resources.influence).toBe(influence + 50)
  })

  it('gets nothing for routes others open to it', () => {
    const influence = me.resources.influence

    useTrade().createRoute(ia, at(5, 5), at(2, 2))

    expect(me.resources.influence).toBe(influence)
  })

  it('earns 2 more gold a round on each of its routes', () => {
    useTrade().createRoute(me, at(2, 2), at(5, 5))

    expect(useTrade().getTradeBonus(me).gold).toBe(TRADE_DEFINE.origin.gold + 2)
    // the partner gets only the usual gold
    expect(useTrade().getTradeBonus(ia).gold).toBe(
      TRADE_DEFINE.destination.gold
    )
    expect(useGold().getGoldIncome(me)).toBeGreaterThan(
      useGold().getGoldIncome(ia)
    )
  })

  it('may open one more route than the base', () => {
    expect(useTrade().getRouteLimit(me)).toBe(TRADE_DEFINE.routesPerPlayer + 1)
  })

  it('is never given to an IA', () => {
    const random = vi.spyOn(Math, 'random')

    // every slot of the random draw
    for (let i = 0; i < 20; i++) {
      random.mockReturnValue(i / 20)
      expect(useNation().getRandomNationId()).not.toBe('caravan')
    }
  })
})
