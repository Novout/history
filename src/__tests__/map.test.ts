import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { HOVER_BORDER_EXTRA, TERRITORY_BORDER, useMap } from '../use/map'
import { Container, Graphics } from 'pixi.js'
import { useFactory } from '../use/factory'
import { useOptionsState } from '../store/options'
import { useUtils } from '../use/utils'
import { HistoryContainer } from '../types/sprite'
import { makeGrid, makePlayer, makeUnits, useTestScene } from './helpers'

// 6x6 map: the human owns only (2,2)
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  grid[2 * 6 + 2].owner = 'Player 1'

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('visibility', () => {
  it('shows the land and its neighbours, fogs the next ring and blacks out the rest', () => {
    const visibility = useMap().getVisibility()
    const utils = useUtils()

    APP().terrain.forEach((t) => {
      const distance = utils.getHexDistance(at(2, 2), t)
      const expected =
        distance <= 1 ? 'visible' : distance === 2 ? 'fog' : 'black'

      expect(visibility[t.id], `hex ${t.id}`).toBe(expected)
    })
  })

  it('lets squads see their neighbours', () => {
    at(5, 5).units = makeUnits('Player 1', { spearman: 1 })

    const visibility = useMap().getVisibility()

    expect(visibility[at(5, 5).id]).toBe('visible')
    expect(visibility[at(4, 5).id]).toBe('visible')
  })

  it('shows the land of players the human knows', () => {
    at(5, 5).owner = 'IA 1'
    expect(useMap().getVisibility()[at(5, 5).id]).toBe('black')

    APP().player!.players.known.push('IA 1')
    expect(useMap().getVisibility()[at(5, 5).id]).toBe('visible')
  })
})

describe('load', () => {
  const fogOf = (id: number) =>
    (APP().terrainContainer!.children[id] as HistoryContainer).children.find(
      (c) => c.type === 'fog'
    ) as HistoryContainer | undefined

  it('draws faint fog on the ring and solid black beyond', () => {
    useMap().load()

    expect(fogOf(at(2, 2).id)).toBeUndefined()
    expect(fogOf(at(2, 1).id)).toBeUndefined()

    expect(fogOf(at(2, 0).id)?.visibility).toBe('fog')
    expect(fogOf(at(5, 5).id)?.visibility).toBe('black')
  })

  it('keeps one fog layer per hex when loaded again', () => {
    useMap().load()
    useMap().load()

    const hex = APP().terrainContainer!.children[
      at(5, 5).id
    ] as HistoryContainer
    expect(hex.children.filter((c) => c.type === 'fog')).toHaveLength(1)
  })

  it('lifts the black as the territory grows', () => {
    useMap().load()
    // 2 hexes away: fog; 3 hexes away: black
    expect(fogOf(at(4, 2).id)?.visibility).toBe('fog')
    expect(fogOf(at(5, 2).id)?.visibility).toBe('black')

    at(3, 2).owner = 'Player 1'
    useMap().load()

    expect(fogOf(at(4, 2).id)).toBeUndefined()
    expect(fogOf(at(5, 2).id)?.visibility).toBe('fog')
  })

  it('draws squads on every visible hex, owned or not', () => {
    at(2, 1).units = makeUnits('IA 1', { spearman: 1 })

    useMap().load()

    expect(APP().setSquadSprite).toHaveBeenCalledWith(at(2, 1))
  })
})

describe('camera', () => {
  it('centres the viewport on a hex', () => {
    const moveCenter = vi.fn()
    APP().viewport = { moveCenter } as any
    const hex = APP().terrainContainer!.children[at(2, 2).id]
    hex.x = 300
    hex.y = 450

    useMap().focusOn(at(2, 2))

    expect(moveCenter).toHaveBeenCalledWith(300, 450)
  })

  it('does nothing before the viewport exists', () => {
    APP().viewport = null

    expect(() => useMap().focusOn(at(2, 2))).not.toThrow()
  })
})

describe('trade route lines', () => {
  const route = (fromOwner: string, toOwner: string) => ({
    from: at(0, 0).id,
    to: at(5, 5).id,
    fromOwner,
    toOwner,
    createdRound: 1,
  })

  it('shows the human routes even when the other city is out of sight', () => {
    const visibility = useMap().getVisibility()
    expect(visibility[at(5, 5).id]).toBe('black')

    // an IA opened a route to the human
    expect(useMap().isRouteShown(route('IA 1', 'Player 1'), visibility)).toBe(
      true
    )
    expect(useMap().isRouteShown(route('Player 1', 'IA 1'), visibility)).toBe(
      true
    )
  })

  it('shows routes between other players only when both cities are visible', () => {
    const visibility = useMap().getVisibility()

    expect(useMap().isRouteShown(route('IA 1', 'IA 2'), visibility)).toBe(false)

    const allVisible = visibility.map(() => 'visible' as const)
    expect(useMap().isRouteShown(route('IA 1', 'IA 2'), allVisible)).toBe(true)
  })
})

describe('explored hexes', () => {
  it('stay in fog after the squad that saw them leaves', () => {
    // a scout at (5,5), far from the human's land at (2,2)
    at(5, 5).units = makeUnits('Player 1', { spearman: 1 })
    useMap().load()
    expect(useMap().getVisibility()[at(4, 5).id]).toBe('visible')

    // the scout leaves
    at(5, 5).units = undefined
    useMap().load()

    const visibility = useMap().getVisibility()
    expect(visibility[at(5, 5).id]).toBe('fog')
    expect(visibility[at(4, 5).id]).toBe('fog')
  })

  it('keep hexes never seen black', () => {
    useMap().load()

    expect(useMap().getVisibility()[at(5, 5).id]).toBe('black')
    expect(APP().explored).not.toContain(at(5, 5).id)
  })

  it('remember each hex once', () => {
    useMap().load()
    useMap().load()

    expect(new Set(APP().explored).size).toBe(APP().explored.length)
    expect(APP().explored).toContain(at(2, 2).id)
  })

  it('draw explored hexes with fog, not black', () => {
    at(5, 5).units = makeUnits('Player 1', { spearman: 1 })
    useMap().load()
    at(5, 5).units = undefined
    useMap().load()

    const hex = APP().terrainContainer!.children[
      at(5, 5).id
    ] as HistoryContainer
    const fog = hex.children.find((c) => c.type === 'fog') as HistoryContainer

    expect(fog.visibility).toBe('fog')
  })
})

describe('map size', () => {
  it('grows from Pequeno to Gigante', () => {
    const OPTIONS = useOptionsState()
    const sizes = (['small', 'medium', 'large', 'giant'] as const).map(
      (size) => {
        OPTIONS.map.size = size

        return useMap().getSize()
      }
    )

    expect(sizes).toEqual([
      { width: 6, height: 6 },
      { width: 12, height: 8 },
      { width: 30, height: 8 },
      { width: 40, height: 16 },
    ])
    // widths stay even: neighbours rely on id parity matching column parity
    sizes.forEach(({ width }) => expect(width % 2).toBe(0))
  })
})

describe('hex positions', () => {
  it.each([
    [6, 6],
    [12, 8],
    [30, 8],
    [40, 16],
  ])('gives every hex of a %ix%i map its own place', (width, height) => {
    const radius = 100
    const hexHeight = radius * Math.sqrt(3)
    const place = (column: number, row: number) =>
      useFactory().hexagonTile({
        radius,
        ...useMap().getTileOrigin(column, row, radius),
      })

    const seen = new Set<string>()

    for (let column = 0; column < width; column++) {
      for (let row = 0; row < height; row++) {
        const { x, y } = place(column, row)
        seen.add(`${Math.round(x)},${Math.round(y)}`)

        // rows one hex height apart: no row skipped (the black holes)
        if (row > 0) expect(y - place(column, row - 1).y).toBeCloseTo(hexHeight)
      }

      // even columns sit half a hex lower, as isAdjacentHex expects
      if (column % 2 === 1)
        expect(place(column - 1, 0).y - place(column, 0).y).toBeCloseTo(
          hexHeight / 2
        )
    }

    expect(seen.size).toBe(width * height)
  })
})

describe('texture variants', () => {
  it('never shows the same variant on two neighbouring hexes', () => {
    const map = useMap()
    const width = 40
    const height = 16

    for (let run = 0; run < 5; run++) {
      const placed = new Map<string, string>()

      // drawn in row order, like map.create
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          placed.set(`${x},${y}`, map.pickTexture('forest', x, y, placed)!)

      placed.forEach((texture, key) => {
        const [x, y] = key.split(',').map(Number)

        map.getNeighbourCoords(x, y).forEach(([nx, ny]) => {
          const other = placed.get(`${nx},${ny}`)

          if (other) expect(other).not.toBe(texture)
        })
      })
    }
  })

  it('uses every variant across a map', () => {
    const map = useMap()
    const placed = new Map<string, string>()

    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 12; x++)
        placed.set(`${x},${y}`, map.pickTexture('plain', x, y, placed)!)

    expect(new Set(placed.values()).size).toBe(8)
  })

  it('has no texture for water', () => {
    expect(useMap().pickTexture('water', 0, 0, new Map())).toBeUndefined()
  })
})

describe('hex hover', () => {
  const hex = (x: number, y: number) =>
    APP().terrainContainer!.children[y * 6 + x] as HistoryContainer
  const hovers = (x: number, y: number) =>
    hex(x, y).children.filter((c) => (c as HistoryContainer).type === 'hover')
  const width = (x: number, y: number) =>
    (hovers(x, y)[0] as unknown as Graphics).strokeStyle.width

  beforeEach(() => {
    // the scene's hex containers carry the terrain id, as map.create does
    APP().terrainContainer!.children.forEach(
      (c, id) => ((c as HistoryContainer).id = id)
    )
  })

  it('thickens an owned hex border by 2px, in the owner colour', () => {
    useMap().setHover(hex(2, 2), true)

    expect(hovers(2, 2)).toHaveLength(1)
    expect(width(2, 2)).toBe(TERRITORY_BORDER + HOVER_BORDER_EXTRA)
  })

  it('gives a free hex a 2px border', () => {
    useMap().setHover(hex(0, 0), true)

    expect(width(0, 0)).toBe(HOVER_BORDER_EXTRA)
  })

  it('takes the outline away when the mouse leaves, never stacking it', () => {
    const map = useMap()

    map.setHover(hex(2, 2), true)
    map.setHover(hex(2, 2), true)
    expect(hovers(2, 2)).toHaveLength(1)

    map.setHover(hex(2, 2), false)
    expect(hovers(2, 2)).toHaveLength(0)
  })

  it('ignores hexes in fog', () => {
    const fog = new Container() as HistoryContainer
    fog.type = 'fog'
    hex(5, 5).addChild(fog)

    useMap().setHover(hex(5, 5), true)

    expect(hovers(5, 5)).toHaveLength(0)
  })
})

describe('barbarian land', () => {
  // no textures in tests: Pixi warns about the missing assets
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))

  it('gets a red double border, unlike an empire', () => {
    const map = useMap()
    const empire = map.hexOwner({ id: 1, x: 0, y: 0, color: 0x3355ff })
    const tribe = map.hexOwner({
      id: 2,
      x: 0,
      y: 0,
      color: 0x4a341c,
      barbarian: true,
    })

    // the hex itself, plus the red and dark borders
    expect(tribe.children.length).toBe(empire.children.length + 1)
    expect(tribe.type).toBe('territory')
  })
})
