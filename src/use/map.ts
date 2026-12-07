import { Color, Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import { markRaw } from 'vue'
import { useApplicationStore } from '../store/application'
import { HistoryContainer, HistorySpriteHexagonOptions } from '../types/sprite'
import {
  HistoryMapCreateOptions,
  HistoryMapHexagonCreateOptions,
  HistoryTerrain,
  HistoryTerrainType,
  HistoryVisibility,
} from '../types/map'
import { useOptionsState } from '../store/options'
import { useUtils } from './utils'
import { useDefines } from './defines'
import { Coordinates } from '../types/utils'
import { useListeners } from './listeners'
import { useFactory } from './factory'
import { usePlayer } from './player'
import { HistoryPlayer } from '../types/player'
import { useTrade } from './trade'
import { HistoryTradeRoute } from '../types/trade'
import CONTINENTS_DEFINE from '../defines/terrain/generate/continents.json'
import ARCHIPELAGO_DEFINE from '../defines/terrain/generate/archipelago.json'
import WORLD_DEFINE from '../defines/terrain/generate/world.json'
import MIXES_DEFINE from '../defines/terrain/generate/mixes.json'
import { MAP_SIZES } from '../store/options'
import { useWonders } from './wonders'
import { useFragments } from './fragments'
import { useNaturals } from './naturals'
import { RIVER_FOOD_BONUS, useRivers } from './rivers'
import { useWrap } from './wrap'
import { BARBARIAN_MARK } from './colors'
import { useDiplomacy } from './diplomacy'
import { useNation } from './nation'
import { useToast } from 'vue-toastification'

const BARBARIAN_MARK_NUMBER = new Color(BARBARIAN_MARK).toNumber()

/** Border of a hex that has an owner, in the owner's colour. */
export const TERRITORY_BORDER = 3
/** How much thicker a hex border gets under the mouse. */
export const HOVER_BORDER_EXTRA = 2

/** Visibility the trade routes were last drawn with. */
let lastVisibility: HistoryVisibility[] = []

export const useMap = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()

  const utils = useUtils()
  const defines = useDefines()
  const listeners = useListeners()
  const factory = useFactory()
  const player = usePlayer()

  /**
   * Hexes across and down for the chosen size (`terrain/sizes.json`).
   * Widths stay even: neighbours rely on id parity matching column parity.
   */
  const getSize = (): { width: number; height: number } => {
    // the world map is one fixed grid, whatever size was picked
    if (OPTIONS.map.type === 'world')
      return { width: WORLD_DEFINE.width, height: WORLD_DEFINE.height }

    const { width, height } = MAP_SIZES[OPTIONS.map.size]

    return { width, height }
  }

  /**
   * The terrain of the Mapa-Mundi at (x, y): Earth drawn once in
   * `terrain/generate/world.json` (40 columns of 9° of longitude from 180°W,
   * 16 rows of 11.25° of latitude from the north pole), not generated.
   */
  const getWorldType = ({ x, y }: Coordinates): HistoryTerrainType => {
    const letter = WORLD_DEFINE.rows[y]?.[x] ?? '~'

    return (
      (WORLD_DEFINE.legend as Record<string, HistoryTerrainType>)[letter] ??
      'water'
    )
  }

  /**
   * The sea of the continents map: a channel of columns running from the top
   * to the bottom of the map, wandering one column at a time, that splits the
   * land in two continents. Each row also covers the channel of the row above,
   * so no diagonal land bridge crosses it. Wide maps get a ragged coast.
   */
  const getContinentsSea = (width: number, height: number): Set<string> => {
    const define = CONTINENTS_DEFINE
    const sea = new Set<string>()
    const channel = Math.max(1, Math.round(width * define.channel))
    // a wrapping map joins the two edges: a second sea runs down the first
    // column, or the continents would meet across the edge
    const wrap = !!APP.wrapWidth

    if (wrap) for (let y = 0; y < height; y++) sea.add(`0,${y}`)

    // at least two land columns on each side
    const min = wrap ? 3 : 2
    const max = Math.max(min, width - channel - 2)

    let start = Math.floor((width - channel) / 2)
    let previous = start

    for (let y = 0; y < height; y++) {
      start = Math.min(
        max,
        Math.max(min, start + utils.getRandomInArray([-1, 0, 0, 1]))
      )

      const from = Math.min(start, previous)
      const to = Math.max(start, previous) + channel - 1

      for (let x = from; x <= to; x++) sea.add(`${x},${y}`)

      if (width >= 10) {
        if (utils.getRandomPercentage() <= define.coast)
          sea.add(`${from - 1},${y}`)
        if (utils.getRandomPercentage() <= define.coast)
          sea.add(`${to + 1},${y}`)
      }

      previous = start
    }

    return sea
  }

  /**
   * Neighbours of a hex in map coordinates. Matches `utils.isAdjacentHex`:
   * map widths are even, so a hex's id parity is its column parity.
   */
  const getNeighbourCoords = (x: number, y: number): [number, number][] => {
    const width = APP.wrapWidth
    const coords = getRawNeighbourCoords(x, y)

    // a wrapping map: the first and last columns are neighbours
    return width
      ? coords.map(([nx, ny]) => [((nx % width) + width) % width, ny])
      : coords
  }

  const getRawNeighbourCoords = (x: number, y: number): [number, number][] =>
    x % 2 === 0
      ? [
          [x, y - 1],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
          [x - 1, y + 1],
          [x - 1, y],
        ]
      : [
          [x, y - 1],
          [x + 1, y - 1],
          [x + 1, y],
          [x, y + 1],
          [x - 1, y],
          [x - 1, y - 1],
        ]

  /**
   * The sea of the archipelago map: small islands (`islandSize` hexes) grown
   * one hex at a time from random seeds until `land` of the map is land. An
   * island never touches another one: at least one water hex lies between
   * them, so squads need Navegação to leave their island.
   */
  const getArchipelagoSea = (width: number, height: number): Set<string> => {
    const define = ARCHIPELAGO_DEFINE
    const key = (x: number, y: number) => `${x},${y}`
    const island = new Map<string, number>()
    const inside = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height

    // free for island `id`: water, and no other island next to it
    const isFree = (x: number, y: number, id: number) =>
      inside(x, y) &&
      !island.has(key(x, y)) &&
      getNeighbourCoords(x, y).every(([nx, ny]) => {
        const other = island.get(key(nx, ny))

        return other === undefined || other === id
      })

    const target = Math.round(width * height * define.land)
    const [minSize, maxSize] = define.islandSize

    let id = 0

    for (
      let attempt = 0;
      attempt < define.attempts && island.size < target;
      attempt++
    ) {
      const x = Math.floor(Math.random() * width)
      const y = Math.floor(Math.random() * height)

      if (!isFree(x, y, id)) continue

      const cells: [number, number][] = [[x, y]]
      island.set(key(x, y), id)

      const size = minSize + Math.floor(Math.random() * (maxSize - minSize + 1))

      while (cells.length < size && island.size < target) {
        const options = cells
          .flatMap(([cx, cy]) => getNeighbourCoords(cx, cy))
          .filter(([nx, ny]) => isFree(nx, ny, id))

        if (options.length === 0) break

        const [nx, ny] = utils.getRandomInArray(options)
        cells.push([nx, ny])
        island.set(key(nx, ny), id)
      }

      id++
    }

    const sea = new Set<string>()

    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (!island.has(key(x, y))) sea.add(key(x, y))

    return sea
  }

  /**
   * Where the plains start and how much of them is desert on this map: the
   * biome's own numbers, changed by the map's terrain mix (more desert, plains
   * or forests, `terrain/generate/mixes.json`).
   */
  const getMix = (define: {
    forest: number
    plain: number
    desert?: number
  }): { plain: number; desert: number } => {
    const mix = (MIXES_DEFINE as Record<string, Record<string, number>>)[
      OPTIONS.map.terrain ?? 'normal'
    ]

    return {
      plain:
        mix?.plain ??
        (mix?.plainAbove !== undefined
          ? define.forest + mix.plainAbove
          : define.plain),
      desert: mix?.desert ?? define.desert ?? 0,
    }
  }

  const generateType = (
    { x, y }: Coordinates,
    sea?: Set<string>
  ): HistoryTerrainType => {
    if (OPTIONS.map.type === 'world') return getWorldType({ x, y })

    const define = defines.getTerrainGenerateDefine(OPTIONS.map.type)

    const random = utils.getRandomPercentage()

    const { height } = getSize()

    if (sea?.has(`${x},${y}`)) return 'water'

    if (
      OPTIONS.map.type === 'pangea' ||
      OPTIONS.map.type === 'continents' ||
      OPTIONS.map.type === 'archipelago'
    ) {
      if (
        (y <= define.snow[0] && random > define.snow[1]) ||
        (height - 1 - define.snow[0] <= y && random > define.snow[1])
      ) {
        return 'snow'
      }

      if (
        (y <= define.tundra[0] && random > define.tundra[1]) ||
        (height - 1 - define.tundra[0] <= y && random > define.tundra[1])
      ) {
        return 'tundra'
      }

      const mix = getMix(define)

      if (random > mix.plain) {
        // a share of the open land is mountain, then stone, and of the rest
        // desert (`mountain`, `stone` and `desert`, in percent)
        if (utils.getRandomPercentage() <= (define.mountain ?? 0))
          return 'mountain'

        if (utils.getRandomPercentage() <= (define.stone ?? 0)) return 'stone'

        return utils.getRandomPercentage() <= mix.desert ? 'desert' : 'plain'
      }

      if (random > define.forest) {
        return 'forest'
      }

      return 'water'
    }

    return 'plain'
  }

  /**
   * The wonder on a hex: a golden monument with its name, drawn with the
   * terrain (fog covers it like the rest of the hex).
   */
  const drawWonder = (target: HistoryContainer, terrain: HistoryTerrain) => {
    const wonder = useWonders().getWonder(terrain.wonder)

    if (!wonder) return

    const badge = new Container() as HistoryContainer
    badge.type = 'wonder'
    badge.eventMode = 'none'

    const icon = Sprite.from('icon_wonder')
    icon.anchor.set(0.5)
    icon.width = 70
    icon.height = 70
    icon.y = -5

    const name = new Text({
      text: wonder.name,
      style: {
        fontFamily: 'Arial',
        fontSize: 15,
        fontWeight: 'bold',
        fill: 0xffe27a,
        stroke: { color: 0x2a1d05, width: 4 },
        align: 'center',
      },
    })
    name.anchor.set(0.5)
    name.y = 45

    badge.addChild(icon)
    badge.addChild(name)
    target.addChild(badge)
  }

  /** A natural resource: its icon low on the right of the hex. */
  const drawNatural = (target: HistoryContainer, id: string) => {
    const badge = new Container() as HistoryContainer
    badge.type = 'natural'
    badge.eventMode = 'none'

    const icon = Sprite.from(`natural_${id}`)
    icon.anchor.set(0.5)
    icon.width = 46
    icon.height = 46
    icon.x = 38
    icon.y = 22

    badge.addChild(icon)
    target.addChild(badge)
  }

  /** A fragment: a glowing shard, drawn with the terrain (fog covers it). */
  const drawFragment = (target: HistoryContainer) => {
    const badge = new Container() as HistoryContainer
    badge.type = 'fragment'
    badge.eventMode = 'none'

    const icon = Sprite.from('icon_fragment')
    icon.anchor.set(0.5)
    icon.width = 44
    icon.height = 44

    badge.addChild(icon)
    target.addChild(badge)
  }

  /**
   * Hover outline: the hex border, `HOVER_BORDER_EXTRA` px thicker. An owned
   * hex's border (`TERRITORY_BORDER`, owner colour) grows; a free hex, which
   * has none, gets a thin white one. Hexes in fog do not react, as with
   * clicks.
   */
  const setHover = (target: HistoryContainer, on: boolean) => {
    target.children
      .filter((c) => (c as HistoryContainer).type === 'hover')
      .forEach((c) => {
        target.removeChild(c)
        c.destroy()
      })

    if (
      !on ||
      target.children.some((c) => (c as HistoryContainer).type === 'fog')
    )
      return

    const terrain = APP.terrain[target.id]
    const owner = terrain?.owner ? player.getPlayer(terrain.owner) : undefined

    const outline = new Graphics()
      .poly(factory.hexagonPoints(OPTIONS.map.radius))
      .stroke({
        width: (owner ? TERRITORY_BORDER : 0) + HOVER_BORDER_EXTRA,
        color: owner ? new Color(owner.color).toNumber() : 0xffffff,
        alpha: owner ? 1 : 0.85,
      }) as unknown as HistoryContainer
    outline.type = 'hover'
    outline.eventMode = 'none'

    target.addChild(outline)
  }

  const hexTerrain = (
    options: HistoryMapHexagonCreateOptions
  ): HistoryContainer => {
    const texture: string | undefined = options.texture
    // the human's nation may change what the terrain yields (Boreal: snow)
    const own = useNation().getTerrainYield(
      { nation: OPTIONS.game.player.nation } as HistoryPlayer,
      options.type
    )
    const shown = own
      ? {
          ...options.resources,
          ...own,
          // a river adds to the nation's own yield too
          food: own.food + (options.river ? RIVER_FOOD_BONUS : 0),
        }
      : options.resources

    const target = factory.hexagon({
      type: 'fog',
      radius: OPTIONS.map.radius,
      color: Number(options.typeDefine.backgroundColor),
      colorAlpha: texture ? 0.95 : 0.6,
      texture: texture ? Texture.from(texture) : undefined,
    })

    const { x, y } = factory.hexagonTile({
      x: options.x,
      y: options.y,
      radius: OPTIONS.map.radius,
    })
    target.x = x
    target.y = y
    // where the hex sits on the map; a wrapping map moves x (useWrap)
    target.baseX = x
    target.id = options.id
    target.eventMode = 'static'
    target.cursor = 'pointer'
    target.on('click', listeners.onTerrainInfo)
    target.on('tap', listeners.onTerrainInfo)
    target.on('pointerover', () => setHover(target, true))
    target.on('pointerout', () => setHover(target, false))

    // the river runs from the middle of the hex to the middle of each edge
    // it crosses; the next hex draws its half
    if (options.river && options.river.length > 0) {
      const river = new Graphics()

      options.river.forEach(({ x, y }) =>
        river.moveTo(0, 0).lineTo(x / 2, y / 2)
      )
      river.stroke({ width: 11, color: 0x2f7fd1, alpha: 0.95, cap: 'round' })

      const flow = new Graphics()

      options.river.forEach(({ x, y }) =>
        flow.moveTo(0, 0).lineTo(x / 2, y / 2)
      )
      flow.stroke({ width: 4, color: 0x8cc8ff, alpha: 0.9, cap: 'round' })

      river.circle(0, 0, 5.5).fill({ color: 0x2f7fd1 })

      const water = new Container() as HistoryContainer
      water.type = 'river'
      water.eventMode = 'none'
      water.addChild(river)
      water.addChild(flow)
      target.addChild(water)
    }

    // the forest texture already draws its trees
    if (options.type === 'forest' && !texture) {
      const color = Number(options.typeDefine.treeColor)
      const positions = [
        [30, 30],
        [-20, 0],
        [40, -20],
        [10, 0],
        [-15, 50],
      ]

      positions.forEach(([x, y]) => {
        const tree = new Graphics()
          .poly([30, 0, 15, 30, 0, 0, 15, 0])
          .fill({ color, alpha: 1 })
        tree.rotation = 3
        tree.x = x
        tree.y = y

        target.addChild(tree)
      })
    }

    if (options.type === 'water') {
      const waves = new Graphics()
      const rows: [number, number, number][] = [
        [-60, -45, 3],
        [-45, -5, 4],
        [-55, 35, 3],
      ]

      rows.forEach(([startX, y, count]) => {
        waves.moveTo(startX, y)
        for (let i = 0; i < count; i++) {
          const x = startX + i * 30
          waves.quadraticCurveTo(x + 7.5, y - 6, x + 15, y)
          waves.quadraticCurveTo(x + 22.5, y + 6, x + 30, y)
        }
      })

      waves.stroke({ width: 2, color: 0xffffff, alpha: 0.35 })

      target.addChild(waves)
    }

    const production = new Container()
    production.y = -50
    production.x = 30
    const productionIcon = Sprite.from('icon_production')
    productionIcon.x = -26
    production.addChild(productionIcon)
    const productionValue = new Text({
      text: String(shown.production),
      style: {
        fontFamily: 'Arial',
        fontSize: 16,
        fill: 0xe0b14a,
        align: 'center',
      },
    })
    production.addChild(productionValue)

    const food = new Container()
    food.y = -25
    food.x = 30
    const foodIcon = Sprite.from('icon_food')
    foodIcon.x = -26
    food.addChild(foodIcon)
    const foodValue = new Text({
      text: String(shown.food),
      style: {
        fontFamily: 'Arial',
        fontSize: 18,
        fill: 0xe0b14a,
        align: 'center',
      },
    })
    food.addChild(foodValue)

    target.addChild(production)
    target.addChild(food)

    if (OPTIONS.debug) {
      const text = new Text({
        text: String(options.id),
        style: {
          fontFamily: 'Arial',
          fontSize: 16,
          fill: 0xff1010,
          align: 'center',
        },
      })
      text.y = 50
      text.x = -40

      target.addChild(text)
    }

    return target
  }

  const hexOwner = (options: HistorySpriteHexagonOptions) => {
    const target = factory.hexagon({
      type: 'fog',
      radius: OPTIONS.map.radius,
      color: options.color,
      colorAlpha: options.barbarian ? 0.3 : 0.15,
      border: options.barbarian ? undefined : TERRITORY_BORDER,
      borderAlpha: 1.0,
    })

    // barbarian land: a red border with a dark one inside it, unlike any
    // empire's single border in its own colour
    if (options.barbarian) {
      const radius = OPTIONS.map.radius

      target.addChild(
        new Graphics()
          .poly(factory.hexagonPoints(radius))
          .stroke({ width: TERRITORY_BORDER + 1, color: BARBARIAN_MARK_NUMBER })
          .poly(factory.hexagonPoints(radius - 7))
          .stroke({ width: 2, color: 0x000000, alpha: 0.7 })
      )
    }

    const { x, y } = factory.hexagonTile({
      radius: 100,
      x: options.x,
      y: options.y,
    })
    target.x = x
    target.y = y
    target.id = options.id
    target.type = 'territory'

    return target
  }

  /**
   * The point handed to `factory.hexagonTile` for a hex, which snaps it to the
   * grid. It comes from the column and row, never from a running sum: rows
   * once stepped by 1.8 radius while a row is 1.73 radius tall, the error
   * grew row by row and from the 10th row on even columns skipped a row
   * (black holes on tall maps). Row r sits at (r + 1.2) hex heights, which
   * snaps to row r + 1 in every column.
   */
  const getTileOrigin = (column: number, row: number, radius: number) => ({
    x: radius * 2 + column * radius * 1.5,
    y: (row + 1.2) * radius * Math.sqrt(3),
  })

  /**
   * Picks a texture variant for the hex at (x, y), never one a neighbour
   * already shows, so the same trees or rocks never sit side by side.
   * `placed` holds the texture of each hex drawn so far.
   */
  const pickTexture = (
    type: HistoryTerrainType,
    x: number,
    y: number,
    placed: Map<string, string>
  ): string | undefined => {
    const textures = defines.getTerrainTextures(type)

    if (textures.length === 0) return undefined

    const taken = getNeighbourCoords(x, y).map(([nx, ny]) =>
      placed.get(`${nx},${ny}`)
    )
    const free = textures.filter((t) => !taken.includes(t))

    return utils.getRandomInArray(free.length > 0 ? free : textures)
  }

  /**
   * Builds the map: a new random one, or, with `saved` (a restored game),
   * the hexes of the save with their own terrain, resources and textures.
   */
  const create = (opts: HistoryMapCreateOptions, saved?: HistoryTerrain[]) => {
    const { width, height } = getSize()

    // set first: map generation already needs the neighbours across the edge
    APP.wrapWidth = opts.wrap ? width : 0

    let ID = 0
    const placed = new Map<string, string>()

    const terrain = markRaw(new Container())

    const sea =
      saved || OPTIONS.map.type === 'pangea' || OPTIONS.map.type === 'world'
        ? undefined
        : OPTIONS.map.type === 'continents'
          ? getContinentsSea(width, height)
          : getArchipelagoSea(width, height)

    // the terrain of every hex first: the rivers need to see the whole map
    const types: HistoryTerrainType[] = []

    for (let counterY = 0; counterY < height; counterY++)
      for (let counterX = 0; counterX < width; counterX++)
        types.push(
          saved?.[types.length]?.type ??
            generateType({ x: counterX, y: counterY }, sea)
        )

    // rivers: planned on a new map, kept from a saved one
    const rivers = saved
      ? new Map(
          saved
            .filter((t) => t.river)
            .map((t) => [t.id, t.river as number[]] as [number, number[]])
        )
      : useRivers().placeRivers(types, width, getNeighbourCoords)

    for (let counterY = 0; counterY < height; counterY++) {
      for (let counterX = 0; counterX < width; counterX++) {
        const { x, y } = getTileOrigin(counterX, counterY, opts.radius)
        const old = saved?.[ID]
        const type = types[ID]
        const river = rivers.get(ID)
        const typeDefine = defines.getTerrainDefine(type)
        const texture =
          old?.texture ?? pickTexture(type, counterX, counterY, placed)
        if (texture) placed.set(`${counterX},${counterY}`, texture)

        const base = utils.getRandomInArray(typeDefine.resources)
        // a river brings more food (copied: the define's sets are shared)
        const resourcesSet = old
          ? old.resources
          : river
            ? { ...base, food: base.food + RIVER_FOOD_BONUS }
            : base
        const hex = hexTerrain({
          type,
          id: ID,
          radius: opts.radius,
          x,
          y,
          typeDefine,
          texture,
          river: river?.map((id) =>
            useRivers().getOffset(
              { x: counterX, y: counterY },
              { x: id % width, y: Math.floor(id / width) },
              opts.radius,
              APP.wrapWidth
            )
          ),
          resources: resourcesSet,
        })

        terrain.addChild(hex)

        if (old) {
          APP.terrain.push({ ...old, texture })
          ID++
          continue
        }

        APP.terrain.push({
          texture,
          id: ID,
          x: counterX,
          y: counterY,
          isColonizable: typeDefine.isColonizable,
          isAccessible: typeDefine.isAccessible,
          isAttachable: typeDefine.isAttachable,
          isSpecialHex: typeDefine.isSpecialHex,
          owner: undefined,
          type,
          structure: undefined,
          city: undefined,
          resources: resourcesSet,
          units: undefined,
          river,
        })

        ID++
      }
    }

    // wonders: placed on a new map, kept from a saved one
    if (!saved) useWonders().placeWonders(APP.terrain)
    APP.terrain
      .filter((t) => t.wonder)
      .forEach((t) => drawWonder(terrain.children[t.id] as HistoryContainer, t))

    // natural resources: the same
    if (!saved) useNaturals().placeNaturals(APP.terrain)
    APP.terrain
      .filter((t) => t.natural)
      .forEach((t) =>
        drawNatural(terrain.children[t.id] as HistoryContainer, t.natural!)
      )

    // fragments: scattered on a new map, kept from a saved one
    if (!saved) useFragments().placeFragments(APP.terrain)
    APP.terrain
      .filter((t) => t.fragment)
      .forEach((t) => drawFragment(terrain.children[t.id] as HistoryContainer))

    APP.viewport?.addChild(terrain)
    APP.terrainContainer = terrain

    // trade route lines sit above the hexes
    const routes = markRaw(new Container()) as HistoryContainer
    routes.type = 'routes'
    routes.eventMode = 'none'
    APP.viewport?.addChild(routes)

    // a wrapping map keeps the hexes around the camera every frame
    if (APP.wrapWidth) APP.context?.ticker.add(() => useWrap().update())
  }

  const getRoutesLayer = () =>
    APP.viewport?.children.find(
      (c) => (c as HistoryContainer).type === 'routes'
    ) as HistoryContainer | undefined

  /**
   * Trade routes the human sees: its own (also the ones an IA opened to it,
   * even when the IA's city is out of sight) and any route whose two cities
   * are visible.
   */
  const isRouteShown = (
    route: HistoryTradeRoute,
    visibility: HistoryVisibility[]
  ) => {
    const me = APP.player?.name

    if (me && (route.fromOwner === me || route.toOwner === me)) return true

    return (
      visibility[route.from] === 'visible' && visibility[route.to] === 'visible'
    )
  }

  /** Redraws the routes with the last visibility (hexes moved, useWrap). */
  const redrawTradeRoutes = () => drawTradeRoutes(lastVisibility)

  /** Gold lines for the trade routes the human sees. */
  const drawTradeRoutes = (visibility: HistoryVisibility[]) => {
    lastVisibility = visibility

    const layer = getRoutesLayer()

    if (!layer) return

    layer.removeChildren().forEach((c) => c.destroy())

    useTrade()
      .getRoutes()
      .filter((r) => isRouteShown(r, visibility))
      .forEach((route) => {
        const from = APP.terrainContainer?.children[route.from]
        const to = APP.terrainContainer?.children[route.to]

        if (!from || !to) return

        layer.addChild(
          new Graphics()
            .moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width: 2, color: 0xe0b14a, alpha: 0.8 })
            .circle(from.x, from.y, 6)
            .circle(to.x, to.y, 6)
            .fill({ color: 0xe0b14a })
        )
      })
  }

  /**
   * What the human sees of a hex: its own land, the land of players it knows
   * and every hex next to its land or squads.
   */
  const isVisible = (terrain: HistoryTerrain) =>
    (!!APP.player &&
      !!terrain.owner &&
      (terrain.owner === APP.player.name ||
        player.isKnownPlayer(APP.player, terrain.owner))) ||
    isSighted(terrain)

  /**
   * What the human's own eyes reach: its land and every hex next to its
   * land or squads (known players' land aside).
   */
  const isSighted = (terrain: HistoryTerrain) =>
    (!!APP.player && terrain.owner === APP.player.name) ||
    player.isAdjacentTerritory(APP.player, terrain) ||
    !!player.isAdjacentUnitOwnerTerritory(APP.player, terrain)

  /**
   * Meets the leaders whose hexes the human sees for the first time: they
   * become known (both ways), so all of their land is in sight from now on.
   * Returns the players met.
   */
  const meetSighted = (): HistoryPlayer[] => {
    const me = APP.player

    if (!me) return []

    const sighted = getSightedIds()
    const owners = new Set(
      APP.terrain
        .filter(
          (t) =>
            t.owner &&
            t.owner !== me.name &&
            !player.isKnownPlayer(me, t.owner) &&
            sighted.has(t.id)
        )
        .map((t) => t.owner!)
    )

    const met = [...owners]
      .map((name) => player.getPlayer(name))
      .filter((p): p is HistoryPlayer => !!p)

    met.forEach((other) => {
      useDiplomacy().meet(me, other)
      useToast().info(
        other.isBarbarian
          ? `Você encontrou ${other.name}: as terras deles foram reveladas.`
          : `Você encontrou ${other.name}: todo o território do império foi revelado.`
      )
    })

    return met
  }

  /**
   * Visibility of every hex, by terrain id: `visible`; `fog` for the ring of
   * hexes right around the visible ones and for hexes seen before (explored);
   * `black` for the rest of the map.
   */
  const getVisibility = (): HistoryVisibility[] => {
    const sighted = getSightedIds()
    const visible = APP.terrain.filter(
      (t) =>
        sighted.has(t.id) ||
        (!!APP.player &&
          !!t.owner &&
          (t.owner === APP.player.name ||
            player.isKnownPlayer(APP.player, t.owner)))
    )
    const visibleIds = new Set(visible.map((t) => t.id))
    const explored = new Set(APP.explored)
    // the ring around the visible hexes, found from them (one pass) instead
    // of testing every hex against every visible one
    const ring = getAroundIds(visible)

    return APP.terrain.map((t) => {
      if (visibleIds.has(t.id)) return 'visible'
      if (explored.has(t.id)) return 'fog'

      return ring.has(t.id) ? 'fog' : 'black'
    })
  }

  /** Ids of the hexes next to any of these (wrapping like `isAdjacentHex`). */
  const getAroundIds = (hexes: HistoryTerrain[]): Set<number> => {
    const byPlace = new Map<number, number>()

    APP.terrain.forEach((t) => byPlace.set(t.y * 100000 + t.x, t.id))

    const around = new Set<number>()

    hexes.forEach((h) =>
      getNeighbourCoords(h.x, h.y).forEach(([x, y]) => {
        const id = byPlace.get(y * 100000 + x)

        if (id !== undefined) around.add(id)
      })
    )

    return around
  }

  /**
   * `isSighted` for the whole map at once: the ids of the human's land and
   * of the hexes next to its land or squads.
   */
  const getSightedIds = (): Set<number> => {
    const me = APP.player

    if (!me) return new Set()

    const sources = APP.terrain.filter(
      (t) => t.owner === me.name || t.units?.owner === me.name
    )
    const sighted = getAroundIds(sources)

    sources.forEach((t) => sighted.add(t.id))

    return sighted
  }

  /** Remembers the hexes seen now, so they stay in fog instead of black. */
  const explore = (visibility: HistoryVisibility[]) => {
    const explored = new Set(APP.explored)

    visibility.forEach((v, id) => {
      if (v === 'visible' && !explored.has(id)) APP.explored.push(id)
    })
  }

  /**
   * Turns a hex into another terrain type (a Boreal capital with no free
   * snow left): new resources and texture, and its sprite drawn anew.
   */
  const setTerrainType = (id: number, type: HistoryTerrainType) => {
    const terrain = APP.terrain[id]
    const typeDefine = defines.getTerrainDefine(type)
    const texture = pickTexture(type, terrain.x, terrain.y, new Map())

    Object.assign(terrain, {
      type,
      texture,
      isColonizable: typeDefine.isColonizable,
      isAccessible: typeDefine.isAccessible,
      isAttachable: typeDefine.isAttachable,
      isSpecialHex: typeDefine.isSpecialHex,
      resources: { ...utils.getRandomInArray(typeDefine.resources) },
      // a resource of the old terrain is gone with it
      natural: undefined,
    })

    const container = APP.terrainContainer

    if (!container) return

    const old = container.children[id] as HistoryContainer
    const { x, y } = getTileOrigin(terrain.x, terrain.y, OPTIONS.map.radius)
    const hex = hexTerrain({
      type,
      id,
      radius: OPTIONS.map.radius,
      x,
      y,
      typeDefine,
      texture,
      resources: terrain.resources,
    })

    container.removeChildAt(id)
    container.addChildAt(hex, id)
    old.destroy({ children: true })
  }

  /** Moves the camera so `terrain` is in the middle of the screen. */
  const focusOn = (terrain: HistoryTerrain) => {
    const hex = APP.terrainContainer?.children[terrain.id]

    if (!hex || !APP.viewport) return

    APP.viewport.moveCenter(hex.x, hex.y)
  }

  const load = () => {
    // a leader's hex in sight reveals all of its land
    meetSighted()

    const visibility = getVisibility()

    explore(visibility)

    APP.terrain.forEach((t1, index) => {
      const target = APP.terrainContainer?.children[index] as HistoryContainer

      const fog = target.children.find((c) => c.type === 'fog')

      if (fog) target.removeChild(fog)

      if (visibility[index] === 'visible') {
        if (t1.owner) {
          const p = player.getPlayer(t1.owner)

          APP.setTerrainColor(p as HistoryPlayer, index, false)
          APP.setCitySprite(index, t1)
        }

        APP.setStructureSprite(index, t1)
        APP.setSquadSprite(t1)

        return
      }

      const isBlack = visibility[index] === 'black'

      // the fog ring still shows the terrain faintly; the rest is unexplored.
      // Black hexes get a black outline that reaches past their edges, so
      // the antialiased seams between them do not let the terrain show.
      const hex = factory.hexagon({
        type: 'fog',
        radius: OPTIONS.map.radius,
        color: 0x000000,
        colorAlpha: isBlack ? 1 : 0.8,
        border: isBlack ? 4 : undefined,
        borderAlpha: 1,
      })
      hex.visibility = visibility[index]

      target.addChild(hex)
    })

    drawTradeRoutes(visibility)
  }

  return {
    getSize,
    drawWonder,
    drawFragment,
    drawNatural,
    setHover,
    getTileOrigin,
    pickTexture,
    getContinentsSea,
    getArchipelagoSea,
    getWorldType,
    getNeighbourCoords,
    generateType,
    hexTerrain,
    hexOwner,
    create,
    isVisible,
    isSighted,
    meetSighted,
    getVisibility,
    explore,
    focusOn,
    setTerrainType,
    isRouteShown,
    redrawTradeRoutes,
    load,
  }
}
