import { Texture } from 'pixi.js'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain, HistoryTerrainType } from '../types/map'

/** Steps kept between starting positions whenever the map has room. */
export const MIN_SPAWN_DISTANCE = 3
/**
 * A new player starts on any hex at least this share of the farthest
 * possible distance from the others: far from everyone, but not always on
 * the very edge of the map.
 */
export const SPAWN_SPREAD = 0.7

/** Neighbours of every hex of a map, built once (see `getNeighbourHexes`). */
type NeighbourLookup = { stamp: string; byId: Map<number, HistoryTerrain[]> }

const neighbourCache = new WeakMap<object, NeighbourLookup>()

export const useUtils = () => {
  const APP = useApplicationStore()

  const getRandomTerrainID = (
    forceOwner: boolean = false,
    ignoreNotColonizableTerrain: boolean = true
  ): number => {
    const terrain = APP.terrain[Math.floor(Math.random() * APP.terrain.length)]

    if (!forceOwner) {
      if (terrain.owner) return getRandomTerrainID()
    }

    if (ignoreNotColonizableTerrain && !terrain.isColonizable) {
      return getRandomTerrainID()
    }

    return terrain.id
  }

  const getRandomInArray = (arr: any[]): any => {
    return arr[Math.floor(Math.random() * arr.length)]
  }

  /**
   * Hex steps between two terrains, ignoring obstacles. Matches the layout of
   * `isAdjacentHex`: columns where even columns sit half a hex lower than odd
   * ones (map widths are even, so column parity equals id parity). On a
   * map that wraps around, the way across the left/right edge counts too.
   */
  const getHexDistance = (
    a: { x: number; y: number },
    b: { x: number; y: number }
  ): number => {
    const toCube = ({ x, y }: { x: number; y: number }) => {
      const q = x
      const r = y - (x + (x & 1)) / 2

      return { q, r, s: -q - r }
    }

    const ca = toCube(a)
    const steps = (bx: number) => {
      const cb = toCube({ x: bx, y: b.y })

      return Math.max(
        Math.abs(ca.q - cb.q),
        Math.abs(ca.r - cb.r),
        Math.abs(ca.s - cb.s)
      )
    }
    const width = APP.wrapWidth

    // a wrapping map: also across the edge (the width is even, so the
    // shifted column keeps its parity)
    return width
      ? Math.min(steps(b.x), steps(b.x - width), steps(b.x + width))
      : steps(b.x)
  }

  /**
   * Picks a free, colonizable terrain for a new player: anywhere on the map,
   * centre included, but far from every territory already owned (the other
   * players' starting positions). The first player starts on any free hex.
   * The next ones pick at random among the hexes at least
   * `SPAWN_SPREAD` of the farthest distance away, and never closer than
   * `MIN_SPAWN_DISTANCE` steps while the map has room for that.
   */
  const getSpawnTerrainID = (type?: HistoryTerrainType): number => {
    // a nation that starts on a terrain (Boreal: snow) picks among its free
    // hexes, colonizable or not; with none left, anywhere
    // water only for a nation that starts on it (Marítima); everyone else
    // never spawns on water, and nobody ever on a mountain, whatever the
    // terrain data says
    const ofType =
      type && type !== 'mountain'
        ? APP.terrain.filter((t) => !t.owner && !t.wonder && t.type === type)
        : []
    const free =
      ofType.length > 0
        ? ofType
        : APP.terrain.filter(
            (t) =>
              !t.owner &&
              t.isColonizable &&
              t.type !== 'water' &&
              t.type !== 'mountain'
          )

    if (free.length === 0) throw new Error('No free terrain to spawn a player')

    const taken = APP.terrain.filter((t) => t.owner)

    if (taken.length === 0) return getRandomInArray(free).id

    const scored = free.map((t) => ({
      id: t.id,
      distance: Math.min(...taken.map((o) => getHexDistance(o, t))),
    }))
    const farthest = Math.max(...scored.map((s) => s.distance))
    const minimum = Math.min(
      farthest,
      Math.max(MIN_SPAWN_DISTANCE, Math.ceil(farthest * SPAWN_SPREAD))
    )

    return getRandomInArray(scored.filter((s) => s.distance >= minimum)).id
  }

  const getRandomColor = (hex?: string): string => {
    hex = hex ? hex.slice(1) : undefined

    const h =
      hex ||
      Math.floor(Math.random() * 16777215)
        .toString(16)
        .padStart(6, '0')

    return `#${h}`
  }

  const loadImage = (url: string) => {
    const img = new Image()
    img.src = url

    return Texture.from(img)
  }

  /**
   * Columns between two hexes, from `a` to `b`. On a map that wraps around
   * (`APP.wrapWidth`) the shorter way is taken, across the left/right edge
   * when that is closer: the last column sits next to the first one.
   */
  const getColumnDelta = (a: number, b: number): number => {
    const dx = b - a
    const width = APP.wrapWidth

    if (!width) return dx
    if (dx > width / 2) return dx - width
    if (dx < -width / 2) return dx + width

    return dx
  }

  const isAdjacentHex = (
    hex1: HistoryTerrain,
    hex2: HistoryTerrain
  ): boolean => {
    const dx = getColumnDelta(hex1.x, hex2.x)
    const dy = hex2.y - hex1.y

    if (dx === 0) return dy === -1 || dy === 1
    if (dx !== 1 && dx !== -1) return false

    // even columns sit half a hex lower: their side neighbours are on the
    // same row and the row below; odd columns, the same row and the one above
    return hex1.id % 2 === 0 ? dy === 0 || dy === 1 : dy === 0 || dy === -1
  }

  /**
   * The hexes next to `terrain` (the same ones `isAdjacentHex` accepts,
   * across the edge of a wrapping map too), found in one step from a lookup
   * kept per map instead of testing the whole map. Searches walk the map hex
   * by hex, and scanning everything for each one made a turn on a giant map
   * take seconds.
   */
  const getNeighbourHexes = (terrain: HistoryTerrain): HistoryTerrain[] => {
    const all = APP.terrain
    // a map of another size, or the wrap turned on, starts the lookup anew
    const stamp = `${all.length}:${APP.wrapWidth}`
    let lookup = neighbourCache.get(all)

    if (!lookup || lookup.stamp !== stamp) {
      lookup = { stamp, byId: buildNeighbours(all) }
      neighbourCache.set(all, lookup)
    }

    return lookup.byId.get(terrain.id) ?? []
  }

  const buildNeighbours = (all: HistoryTerrain[]) => {
    const width = APP.wrapWidth
    const byPlace = new Map<number, HistoryTerrain>()
    const byId = new Map<number, HistoryTerrain[]>()

    all.forEach((t) => byPlace.set(t.y * 100000 + t.x, t))

    all.forEach((t) => {
      const near = new Set<HistoryTerrain>()

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const x = width ? (((t.x + dx) % width) + width) % width : t.x + dx
          const other = byPlace.get((t.y + dy) * 100000 + x)

          if (other && other !== t && isAdjacentHex(t, other)) near.add(other)
        }
      }

      // in map order, as scanning the whole map gave them
      byId.set(
        t.id,
        [...near].sort((p, q) => p.id - q.id)
      )
    })

    return byId
  }

  const getRandomPercentage = (): number => {
    return Math.round(Math.random() * 99) + 1
  }

  return {
    loadImage,
    getHexDistance,
    getColumnDelta,
    getSpawnTerrainID,
    getRandomTerrainID,
    getRandomInArray,
    getRandomColor,
    isAdjacentHex,
    getNeighbourHexes,
    getRandomPercentage,
  }
}
