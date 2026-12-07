import {
  HistoryTerrain,
  HistoryTerrainType,
  HistoryVisibility,
} from '../types/map'
import { useApplicationStore } from '../store/application'
import { usePlayer } from './player'
import { HistoryContainer } from '../types/sprite'

/** Terrain colours of the minimap, close to the land textures. */
export const MINIMAP_TERRAIN_COLORS: Record<HistoryTerrainType, string> = {
  plain: '#7cc157',
  forest: '#467f3a',
  snow: '#eef5fd',
  tundra: '#b4b592',
  desert: '#e6cc7e',
  // green like the plain, a shade greyer so the two still differ
  mountain: '#8fa876',
  // green like the forest, a shade greyer so the two still differ
  stone: '#5f7d55',
  water: '#6f9fe8',
}

/** Never seen hexes: a shade above the canvas background, so the map shape shows. */
export const MINIMAP_BLACK = '#232323'

export interface MinimapHex {
  id: number
  /** Centre of the hex in map (Pixi) coordinates */
  x: number
  y: number
  /** Terrain colour */
  fill: string
  /** Colour of the owner's territory, shown on top when the hex is visible */
  owner?: string
  /** Darkened: seen before, not in sight now */
  fog: boolean
  city: boolean
  /** The hex's owner is a barbarian tribe: its camp is drawn apart */
  barbarian: boolean
  /** Colour of the squad on the hex, when one is in sight */
  squad?: string
  /** A wonder stands here (shown once the hex has been seen) */
  wonder: boolean
  /** A marvel has been built here (shown once the hex has been seen) */
  marvel: boolean
}

/**
 * The minimap: the whole map in small, following what the human knows.
 * Never seen hexes are black, hexes seen before are darkened terrain, and
 * visible hexes show their owner's colour (every player in its own colour:
 * enemies too), cities and squads.
 */
export const useMinimap = () => {
  const APP = useApplicationStore()
  const player = usePlayer()

  const colorOf = (name?: string): string | undefined => {
    const owner = name ? player.getPlayer(name) : undefined

    return owner ? owner.color : undefined
  }

  const isBarbarianLand = (name?: string) => {
    const owner = name ? player.getPlayer(name) : undefined

    return !!owner && owner.isBarbarian
  }

  /** What the minimap draws for one hex. */
  const getHex = (
    terrain: HistoryTerrain,
    visibility: HistoryVisibility,
    position: { x: number; y: number }
  ): MinimapHex => {
    const base = {
      id: terrain.id,
      x: position.x,
      y: position.y,
      city: false,
      fog: false,
      wonder: false,
      marvel: false,
      barbarian: false,
    }

    if (visibility === 'black') return { ...base, fill: MINIMAP_BLACK }

    if (visibility === 'fog')
      return {
        ...base,
        fill: MINIMAP_TERRAIN_COLORS[terrain.type],
        fog: true,
        wonder: !!terrain.wonder,
        marvel: !!terrain.marvel,
      }

    return {
      ...base,
      fill: MINIMAP_TERRAIN_COLORS[terrain.type],
      owner: colorOf(terrain.owner),
      city: !!terrain.city,
      barbarian: isBarbarianLand(terrain.owner),
      squad: terrain.units ? colorOf(terrain.units.owner) : undefined,
      wonder: !!terrain.wonder,
      marvel: !!terrain.marvel,
    }
  }

  /** Bounds of the hex centres, padded by one hex radius. */
  const getBounds = (hexes: { x: number; y: number }[], radius: number) => {
    const xs = hexes.map((h) => h.x)
    const ys = hexes.map((h) => h.y)

    return {
      left: Math.min(...xs) - radius,
      top: Math.min(...ys) - radius,
      right: Math.max(...xs) + radius,
      bottom: Math.max(...ys) + radius,
    }
  }

  /**
   * Scale and offset that fit `bounds` in a `width` x `height` box at zoom 1,
   * zoomed by `zoom` around the map point `center`.
   */
  const getTransform = (
    bounds: ReturnType<typeof getBounds>,
    width: number,
    height: number,
    zoom: number,
    center: { x: number; y: number }
  ) => {
    const fit = Math.min(
      width / (bounds.right - bounds.left),
      height / (bounds.bottom - bounds.top)
    )
    const scale = fit * zoom

    return {
      scale,
      offsetX: width / 2 - center.x * scale,
      offsetY: height / 2 - center.y * scale,
    }
  }

  /**
   * Keeps the centre of a zoomed minimap inside the map, so panning never
   * drifts into empty space.
   */
  const clampCenter = (
    center: { x: number; y: number },
    bounds: ReturnType<typeof getBounds>,
    zoom: number
  ) => {
    const halfW = (bounds.right - bounds.left) / 2 / zoom
    const halfH = (bounds.bottom - bounds.top) / 2 / zoom
    const clamp = (v: number, min: number, max: number) =>
      min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v))

    return {
      x: clamp(center.x, bounds.left + halfW, bounds.right - halfW),
      y: clamp(center.y, bounds.top + halfH, bounds.bottom - halfH),
    }
  }

  /** The hex whose centre is closest to a map point. */
  const getClosestHex = <T extends { x: number; y: number }>(
    hexes: T[],
    point: { x: number; y: number }
  ): T | undefined =>
    hexes.reduce<T | undefined>((best, h) => {
      if (!best) return h

      const d = (h.x - point.x) ** 2 + (h.y - point.y) ** 2
      const b = (best.x - point.x) ** 2 + (best.y - point.y) ** 2

      return d < b ? h : best
    }, undefined)

  /**
   * Hex centres in map coordinates, read from the Pixi scene: where each hex
   * sits on the map (`baseX`), not where a wrapping map moved it.
   */
  const getPositions = () =>
    APP.terrain.map((t) => {
      const hex = APP.terrainContainer?.children[t.id] as
        HistoryContainer | undefined

      return { x: hex?.baseX ?? hex?.x ?? 0, y: hex?.y ?? 0 }
    })

  return {
    getHex,
    getBounds,
    getTransform,
    clampCenter,
    getClosestHex,
    getPositions,
  }
}
