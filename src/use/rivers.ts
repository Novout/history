import RIVERS_DEFINE from '../defines/rivers.json'
import { HistoryTerrainType } from '../types/map'

/** Food a hex gains from a river running through it. */
export const RIVER_FOOD_BONUS = RIVERS_DEFINE.foodBonus

const RIVER_TERRAIN = RIVERS_DEFINE.terrain as HistoryTerrainType[]

/**
 * Rivers: each one runs from a source on forest or plain land down to the
 * sea (the closest water), hex by hex. A hex a river runs through keeps the
 * ids of the hexes it joins in `terrain.river` (the next one is the sea for
 * the last hex of a river) and yields `RIVER_FOOD_BONUS` more food.
 */
export const useRivers = () => {
  /**
   * Plans the rivers of a map: for every river hex, the ids of the hexes its
   * river joins before and after it. A map with no water has no rivers.
   * `neighbours(x, y)` gives the coordinates around a hex (wrapping or not).
   */
  const placeRivers = (
    types: HistoryTerrainType[],
    width: number,
    neighbours: (x: number, y: number) => [number, number][]
  ): Map<number, number[]> => {
    const rivers = new Map<number, number[]>()
    const height = Math.ceil(types.length / width)
    const around = (id: number): number[] =>
      neighbours(id % width, Math.floor(id / width))
        .filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < height)
        .map(([x, y]) => y * width + x)
        .filter((n) => n < types.length)

    const canRun = (id: number) => RIVER_TERRAIN.includes(types[id])
    const land = types.map((_, id) => id).filter(canRun)
    const seas = types.map((_, id) => id).filter((id) => types[id] === 'water')

    if (seas.length === 0 || land.length === 0) return rivers

    // steps from the sea, over every hex
    const distance = new Array<number>(types.length).fill(Infinity)
    let queue = [...seas]

    seas.forEach((id) => (distance[id] = 0))

    while (queue.length > 0) {
      const next: number[] = []

      queue.forEach((id) =>
        around(id).forEach((n) => {
          if (distance[n] !== Infinity) return

          distance[n] = distance[id] + 1
          next.push(n)
        })
      )
      queue = next
    }

    const count = Math.max(
      land.length >= 8 ? 1 : 0,
      Math.round(land.length * RIVERS_DEFINE.share)
    )
    const pick = <T>(list: T[]): T =>
      list[Math.floor(Math.random() * list.length)]

    for (let made = 0, tries = 0; made < count && tries < count * 25; tries++) {
      // sources far enough from the sea for a river worth drawing
      const sources = land.filter(
        (id) =>
          !rivers.has(id) &&
          distance[id] >= RIVERS_DEFINE.minLength &&
          distance[id] < Infinity
      )
      const fallback = land.filter(
        (id) => !rivers.has(id) && distance[id] >= 2 && distance[id] < Infinity
      )
      const pool = sources.length > 0 ? sources : fallback

      if (pool.length === 0) break

      const path = [pick(pool)]

      // always downhill: one step closer to the sea each time, so it arrives
      while (distance[path[path.length - 1]] > 1) {
        const here = path[path.length - 1]
        const options = around(here).filter(
          (n) => canRun(n) && !rivers.has(n) && distance[n] < distance[here]
        )

        if (options.length === 0) break

        path.push(pick(options))
      }

      const last = path[path.length - 1]

      if (distance[last] !== 1 || path.length < RIVERS_DEFINE.minLength)
        continue

      const mouth = around(last).find((n) => types[n] === 'water')

      if (mouth === undefined) continue

      path.forEach((id, i) =>
        rivers.set(id, [
          ...(i > 0 ? [path[i - 1]] : []),
          i < path.length - 1 ? path[i + 1] : mouth,
        ])
      )
      made++
    }

    return rivers
  }

  /**
   * Where the neighbour's centre lies from this hex's, in pixels of the map
   * (flat-top hexes, even columns half a hex lower): the river is drawn
   * towards the middle of that offset. `width` wraps across the edge.
   */
  const getOffset = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    radius: number,
    width = 0
  ): { x: number; y: number } => {
    const height = radius * Math.sqrt(3)
    let dx = to.x - from.x

    // across the edge of a wrapping map
    if (width && Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width

    const shift =
      ((to.x % 2 === 0 ? 1 : 0) - (from.x % 2 === 0 ? 1 : 0)) * (height / 2)

    return { x: dx * radius * 1.5, y: (to.y - from.y) * height + shift }
  }

  return { placeRivers, getOffset }
}
