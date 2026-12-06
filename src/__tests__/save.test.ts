import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useOptionsState } from '../store/options'
import { SAVE_KEY, SAVE_VERSION, useSave } from '../use/save'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

/** localStorage stand-in. */
const memoryStorage = (): Storage => {
  const data = new Map<string, string>()

  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  }
}

// 6x6 map at round 7. Player 1 has a city at (2,2) and is at war with IA 1,
// whose squad at (3,2) is in a battle against Player 1's squad at (2,3).
let storage: Storage
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const autoSave = () => useSave({ enabled: true, storage })

beforeEach(() => {
  storage = memoryStorage()

  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], {
    owner: 'Player 1',
    city: makeCity({ name: 'Roma' }),
    texture: '/textures/plain-3.svg',
  })
  grid[2 * 6 + 3].units = makeUnits('IA 1', { spearman: 3 })
  grid[3 * 6 + 2].units = makeUnits('Player 1', { spearman: 5 })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []
  store.explored = [14, 15]
  store.tradeRoutes = []

  useCycleState().round = 7
  useCycleState().started = true
  useOptionsState().map.size = 'small'
  useOptionsState().map.type = 'archipelago'

  useBattleStore().battles = [
    {
      terrainId: at(3, 2).id,
      isActive: true,
      attacker: at(2, 3),
      defender: at(3, 2),
      attackerOwner: 'Player 1',
      defenderOwner: 'IA 1',
    },
  ]
})

describe('auto-save', () => {
  it('is off outside production builds', () => {
    const save = useSave({ storage })

    expect(save.isEnabled).toBe(false)
    expect(save.save()).toBe(false)
    expect(storage.getItem(SAVE_KEY)).toBeNull()
  })

  it('waits for the game to start', () => {
    useCycleState().started = false

    expect(autoSave().save()).toBe(false)
  })

  it('stores the whole game', () => {
    expect(autoSave().save()).toBe(true)

    const save = autoSave().read()!
    expect(save.version).toBe(SAVE_VERSION)
    expect(save.round).toBe(7)
    expect(save.options.map).toMatchObject({
      size: 'small',
      type: 'archipelago',
    })
    expect(save.application.terrain).toHaveLength(36)
    expect(save.application.terrain[2 * 6 + 2]).toMatchObject({
      owner: 'Player 1',
      texture: '/textures/plain-3.svg',
      city: { name: 'Roma' },
    })
    expect(save.application.player.name).toBe('Player 1')
    expect(save.application.IA.map((p) => p.name)).toEqual(['IA 1'])
    expect(save.application.explored).toEqual([14, 15])
    expect(save.battles).toHaveLength(1)
  })

  it('keeps the religions and the cities that follow them', () => {
    APP().religions = [
      {
        id: 'r1',
        name: 'Luz',
        founder: 'Player 1',
        beliefs: ['tithes', 'charity'],
        round: 3,
      },
    ]
    at(2, 2).city!.religion = 'r1'

    autoSave().save()
    const save = autoSave().read()!

    expect(save.application.religions).toEqual(APP().religions)
    expect(save.application.terrain[2 * 6 + 2].city?.religion).toBe('r1')

    // a save from before religions restores with none
    APP().religions = []
    autoSave().apply({
      ...save,
      application: { ...save.application, religions: undefined },
    })
    expect(APP().religions).toEqual([])

    autoSave().apply(save)
    expect(APP().religions).toHaveLength(1)
  })

  it('sums up a save for the new game screen', () => {
    autoSave().save()

    expect(autoSave().getSummary(autoSave().read()!)).toMatchObject({
      empire: 'Player 1',
      round: 7,
      size: 'small',
      type: 'archipelago',
    })
  })

  it('removes the save of a finished game', () => {
    autoSave().save()
    useCycleState().exists = false

    expect(autoSave().save()).toBe(false)
    expect(autoSave().read()).toBeNull()
  })

  it('removes the save when the human was defeated', () => {
    autoSave().save()
    APP().player!.isAlive = false

    expect(autoSave().save()).toBe(false)
    expect(autoSave().read()).toBeNull()
  })

  it('ignores saves of another version or broken ones', () => {
    autoSave().save()
    const save = JSON.parse(storage.getItem(SAVE_KEY)!)

    storage.setItem(SAVE_KEY, JSON.stringify({ ...save, version: 0 }))
    expect(autoSave().read()).toBeNull()

    storage.setItem(SAVE_KEY, '{not json')
    expect(autoSave().read()).toBeNull()
  })

  it('turns an old Centro Acadêmico into an Academia', () => {
    autoSave().save()
    const save = JSON.parse(storage.getItem(SAVE_KEY)!)
    save.application.terrain[0].structure = 'academic_center'
    storage.setItem(SAVE_KEY, JSON.stringify(save))

    expect(autoSave().read()!.application.terrain[0].structure).toBe('academy')
  })

  it('keeps no link to the live game', () => {
    autoSave().save()
    APP().player!.resources.food = 999

    expect(autoSave().read()!.application.player.resources.food).not.toBe(999)
  })
})

describe('restoring a save', () => {
  it('puts the players, round and queues back', () => {
    autoSave().save()
    const save = autoSave().read()!

    // a different game is running now
    useCycleState().round = 1
    APP().player = makePlayer({ name: 'Someone else' })
    APP().IA = []
    APP().explored = []

    autoSave().apply(save)

    expect(useCycleState().round).toBe(7)
    expect(useCycleState().exists).toBe(true)
    expect(APP().player?.name).toBe('Player 1')
    expect(APP().IA.map((p) => p.name)).toEqual(['IA 1'])
    expect(APP().explored).toEqual([14, 15])
  })

  it('links the battles to the terrain of the store again', () => {
    autoSave().save()
    const save = autoSave().read()!

    autoSave().apply(save)

    const [battle] = useBattleStore().battles
    expect(battle.attacker).toBe(APP().terrain[at(2, 3).id])
    expect(battle.defender).toBe(APP().terrain[at(3, 2).id])
    expect(battle.defenderOwner).toBe('IA 1')
  })
})
