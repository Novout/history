import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useEvents } from '../use/events'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, makeUnits } from './helpers'

// Map redraws need the Pixi scene; the events only need to trigger them.
const load = vi.fn()
vi.mock('../use/map', () => ({ useMap: () => ({ load }) }))

let grid: HistoryTerrain[]
let me: HistoryPlayer
let ia: HistoryPlayer
const at = (x: number, y: number) => grid[y * 6 + x]

beforeEach(() => {
  grid = makeGrid(6, 6)
  me = makePlayer({ name: 'Player 1' })
  ia = makePlayer({ name: 'IA 1', isIA: 'default' })

  Object.assign(at(2, 2), { owner: me.name, city: makeCity() })
  Object.assign(at(5, 5), { owner: ia.name, city: makeCity() })

  const APP = useApplicationStore()
  APP.terrain = grid
  APP.player = me
  APP.IA = [ia]
  APP.barbarians = []
  // removes Pixi sprites; not part of these tests
  vi.spyOn(APP, 'resetTerrain').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useEvents', () => {
  describe('setKnownPlayers', () => {
    it('meets the owners of neighbouring territories', () => {
      at(3, 2).owner = ia.name

      useEvents().setKnownPlayers()

      expect(me.players.known).toEqual(['IA 1'])
    })

    it('does not add the same player twice', () => {
      at(3, 2).owner = ia.name
      at(2, 1).owner = ia.name

      useEvents().setKnownPlayers()
      useEvents().setKnownPlayers()

      expect(me.players.known).toEqual(['IA 1'])
    })

    it('ignores players that are far away', () => {
      useEvents().setKnownPlayers()

      expect(me.players.known).toEqual([])
    })
  })

  describe('defeatedPlayer', () => {
    it('keeps players that still have a city', () => {
      useEvents().defeatedPlayer()

      expect(me.isAlive).toBe(true)
      expect(ia.isAlive).toBe(true)
      expect(load).not.toHaveBeenCalled()
    })

    it('removes a player without cities from the map', () => {
      const IA_LAND = at(5, 4)
      Object.assign(IA_LAND, {
        owner: ia.name,
        structure: 'farm',
        units: makeUnits(ia.name, { spearman: 3 }),
      })
      at(5, 5).city = undefined

      useEvents().defeatedPlayer()

      expect(ia.isAlive).toBe(false)
      expect(IA_LAND.owner).toBeUndefined()
      expect(IA_LAND.structure).toBeUndefined()
      expect(IA_LAND.units).toBeUndefined()
      expect(useApplicationStore().resetTerrain).toHaveBeenCalledWith(IA_LAND)
      expect(useToast().success).toHaveBeenCalledWith(
        'Jogador IA 1 foi derrotado!',
      )
      expect(load).toHaveBeenCalled()
    })

    it('keeps other players units on the defeated player land', () => {
      at(5, 5).city = undefined
      at(5, 5).units = makeUnits(me.name, { spearman: 3 })

      useEvents().defeatedPlayer()

      expect(at(5, 5).units?.owner).toBe(me.name)
    })

    it('ends the game when one player is left', () => {
      vi.useFakeTimers()
      at(5, 5).city = undefined

      useEvents().defeatedPlayer()

      const CYCLE = useCycleState()
      expect(useToast().success).toHaveBeenCalledWith(
        'Jogador Player 1 venceu!',
      )
      expect(CYCLE.exists).toBe(false)

      // the game resets 5 seconds later
      CYCLE.round = 10
      vi.advanceTimersByTime(5000)
      expect(CYCLE.round).toBe(1)
      expect(CYCLE.exists).toBe(true)
    })

    it('does not count barbarians as players left', () => {
      vi.useFakeTimers()
      const barbarian = makePlayer({ name: 'Bárbaro 1', isBarbarian: true })
      at(0, 0).owner = barbarian.name
      at(0, 0).city = makeCity()
      useApplicationStore().barbarians = [barbarian]
      at(5, 5).city = undefined

      useEvents().defeatedPlayer()

      expect(useCycleState().exists).toBe(false)
    })
  })
})
