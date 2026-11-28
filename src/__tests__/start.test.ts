import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Application } from 'pixi.js'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useStart } from '../use/start'
import { makeGrid, makePlayer, useTestScene } from './helpers'

// a game at round 5 with a fake Pixi application
let destroy: ReturnType<typeof vi.fn>

beforeEach(() => {
  const store = useTestScene(makeGrid(6, 6))
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]

  destroy = vi.fn()
  store.context = { destroy } as unknown as Application

  useCycleState().started = true
  useCycleState().round = 5
  useBattleStore().battles = [
    {
      terrainId: 1,
      isActive: true,
      attacker: store.terrain[0],
      defender: store.terrain[1],
    },
  ]
})

describe('back to the main menu', () => {
  it('shows the main menu again', () => {
    useStart().exit()

    // App.vue shows GameNew when the game has not started
    expect(useCycleState().started).toBe(false)
    expect(useCycleState().round).toBe(1)
  })

  it('removes the Pixi canvas and its display objects, not the textures', () => {
    useStart().exit()

    expect(destroy).toHaveBeenCalledWith(true, { children: true })
  })

  it('clears the game state', () => {
    useStart().exit()

    const APP = useApplicationStore()
    expect(APP.terrain).toEqual([])
    expect(APP.player).toBeNull()
    expect(APP.IA).toEqual([])
    expect(APP.context).toBeNull()
    expect(useBattleStore().battles).toEqual([])
  })
})
