import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import {
  MINIMAP_BLACK,
  MINIMAP_TERRAIN_COLORS,
  useMinimap,
} from '../use/minimap'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 (red) owns a city at (2,2); IA 1 (blue), an enemy, owns
// (3,2) with a squad on it.
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const POS = { x: 10, y: 20 }

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'IA 1',
    type: 'forest',
    units: makeUnits('IA 1', { spearman: 3 }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', color: '#ff0000' })
  store.IA = [makePlayer({ name: 'IA 1', color: '#0000ff', isIA: 'default' })]
  store.barbarians = []
  store.player.players.enemies.push('IA 1')
})

describe('minimap hexes', () => {
  it('shows never seen hexes as black, with nothing on them', () => {
    const hex = useMinimap().getHex(at(3, 2), 'black', POS)

    expect(hex).toMatchObject({ fill: MINIMAP_BLACK, fog: false, city: false })
    expect(hex.owner).toBeUndefined()
    expect(hex.squad).toBeUndefined()
  })

  it('shows hexes seen before as darkened terrain, without owners', () => {
    const hex = useMinimap().getHex(at(3, 2), 'fog', POS)

    expect(hex.fill).toBe(MINIMAP_TERRAIN_COLORS.forest)
    expect(hex.fog).toBe(true)
    expect(hex.owner).toBeUndefined()
    expect(hex.squad).toBeUndefined()
  })

  it('shows an enemy hex in the enemy colour, with its squad', () => {
    const hex = useMinimap().getHex(at(3, 2), 'visible', POS)

    expect(hex.fill).toBe(MINIMAP_TERRAIN_COLORS.forest)
    expect(hex.owner).toBe('#0000ff')
    expect(hex.squad).toBe('#0000ff')
  })

  it('shows the human land in its own colour, with its cities', () => {
    const hex = useMinimap().getHex(at(2, 2), 'visible', POS)

    expect(hex).toMatchObject({ owner: '#ff0000', city: true, x: 10, y: 20 })
  })

  it('marks a barbarian camp apart from an empire city', () => {
    APP().barbarians = [
      makePlayer({
        name: 'Bárbaros 1',
        isIA: 'barbarian',
        isBarbarian: true,
      }),
    ]
    Object.assign(at(5, 5), { owner: 'Bárbaros 1', city: makeCity() })

    expect(useMinimap().getHex(at(5, 5), 'visible', POS)).toMatchObject({
      city: true,
      barbarian: true,
    })
    expect(useMinimap().getHex(at(2, 2), 'visible', POS).barbarian).toBe(false)
  })

  it('shows free land in its terrain colour', () => {
    const hex = useMinimap().getHex(at(0, 0), 'visible', POS)

    expect(hex.fill).toBe(MINIMAP_TERRAIN_COLORS.plain)
    expect(hex.owner).toBeUndefined()
  })
})

describe('minimap view', () => {
  const hexes = [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
    { x: 0, y: 100 },
    { x: 300, y: 100 },
  ]

  it('fits the whole map at zoom 1', () => {
    const minimap = useMinimap()
    const bounds = minimap.getBounds(hexes, 50)

    expect(bounds).toEqual({ left: -50, top: -50, right: 350, bottom: 150 })

    // 400 x 200 of map in a 200 x 200 box: the width decides
    const t = minimap.getTransform(bounds, 200, 200, 1, { x: 150, y: 50 })
    expect(t.scale).toBe(0.5)
    expect(t.offsetX + bounds.left * t.scale).toBe(0)
    expect(t.offsetX + bounds.right * t.scale).toBe(200)
  })

  it('zooms in around the centre', () => {
    const minimap = useMinimap()
    const bounds = minimap.getBounds(hexes, 50)
    const t = minimap.getTransform(bounds, 200, 200, 2, { x: 150, y: 50 })

    expect(t.scale).toBe(1)
    // the centre stays in the middle of the box
    expect(t.offsetX + 150 * t.scale).toBe(100)
    expect(t.offsetY + 50 * t.scale).toBe(100)
  })

  it('keeps a zoomed view inside the map', () => {
    const minimap = useMinimap()
    const bounds = minimap.getBounds(hexes, 50)

    expect(minimap.clampCenter({ x: -999, y: 999 }, bounds, 2)).toEqual({
      x: 50,
      y: 100,
    })
    // at zoom 1 the whole map shows: centred
    expect(minimap.clampCenter({ x: 0, y: 0 }, bounds, 1)).toEqual({
      x: 150,
      y: 50,
    })
  })

  it('finds the hex under a click', () => {
    expect(useMinimap().getClosestHex(hexes, { x: 280, y: 90 })).toEqual({
      x: 300,
      y: 100,
    })
  })
})
