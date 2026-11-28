import { Texture } from 'pixi.js'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain } from '../types/map'

/** Steps kept between starting positions whenever the map has room. */
export const MIN_SPAWN_DISTANCE = 3
/**
 * A new player starts on any hex at least this share of the farthest
 * possible distance from the others: far from everyone, but not always on
 * the very edge of the map.
 */
export const SPAWN_SPREAD = 0.7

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
   * ones (map widths are even, so column parity equals id parity).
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
    const cb = toCube(b)

    return Math.max(
      Math.abs(ca.q - cb.q),
      Math.abs(ca.r - cb.r),
      Math.abs(ca.s - cb.s)
    )
  }

  /**
   * Picks a free, colonizable terrain for a new player: anywhere on the map,
   * centre included, but far from every territory already owned (the other
   * players' starting positions). The first player starts on any free hex.
   * The next ones pick at random among the hexes at least
   * `SPAWN_SPREAD` of the farthest distance away, and never closer than
   * `MIN_SPAWN_DISTANCE` steps while the map has room for that.
   */
  const getSpawnTerrainID = (): number => {
    const free = APP.terrain.filter((t) => !t.owner && t.isColonizable)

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

  const isAdjacentHex = (
    hex1: HistoryTerrain,
    hex2: HistoryTerrain
  ): boolean => {
    const isEven = hex1.id % 2 === 0

    if (isEven) {
      const case1 = hex1.x === hex2.x && hex1.y - 1 === hex2.y
      const case2 = hex1.x + 1 === hex2.x && hex1.y === hex2.y
      const case3 = hex1.x + 1 === hex2.x && hex1.y + 1 === hex2.y
      const case4 = hex1.x === hex2.x && hex1.y + 1 === hex2.y
      const case5 = hex1.x - 1 === hex2.x && hex1.y + 1 === hex2.y
      const case6 = hex1.x - 1 === hex2.x && hex1.y === hex2.y

      return case1 || case2 || case3 || case4 || case5 || case6
    }

    const case1 = hex1.x === hex2.x && hex1.y - 1 === hex2.y
    const case2 = hex1.x + 1 === hex2.x && hex1.y - 1 === hex2.y
    const case3 = hex1.x + 1 === hex2.x && hex1.y === hex2.y
    const case4 = hex1.x === hex2.x && hex1.y + 1 === hex2.y
    const case5 = hex1.x - 1 === hex2.x && hex1.y === hex2.y
    const case6 = hex1.x - 1 === hex2.x && hex1.y - 1 === hex2.y

    return case1 || case2 || case3 || case4 || case5 || case6
  }

  const getRandomPercentage = (): number => {
    return Math.round(Math.random() * 99) + 1
  }

  return {
    loadImage,
    getHexDistance,
    getSpawnTerrainID,
    getRandomTerrainID,
    getRandomInArray,
    getRandomColor,
    isAdjacentHex,
    getRandomPercentage,
  }
}
