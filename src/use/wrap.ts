import { Container, Matrix, RenderTexture, Sprite } from 'pixi.js'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { HistoryContainer } from '../types/sprite'
import { useMap } from './map'

/**
 * Width in pixels of one turn around a wrapping map: columns are 1.5 radius
 * apart, so after `width` columns the first one comes back.
 */
export const getWrapPeriod = (width: number, radius: number) =>
  width * radius * 1.5

/**
 * The x of the copy of a hex (at `baseX` on the map) closest to `cameraX`:
 * every hex sits within half a turn of the camera, so whatever the camera
 * looks at, the hexes on both sides of the edge are next to each other.
 */
export const getWrappedX = (baseX: number, cameraX: number, period: number) =>
  baseX + Math.round((cameraX - baseX) / period) * period

/**
 * Keeps the camera's x within one turn around the middle of the map, so it
 * never drifts away while the player keeps scrolling one way. Moving it by a
 * whole turn shows exactly the same picture.
 */
export const getWrappedCameraX = (
  cameraX: number,
  middle: number,
  period: number
) => cameraX - Math.round((cameraX - middle) / period) * period

/**
 * A map whose left and right edges meet (`OPTIONS.map.wrap`). There is one
 * set of hexes: every frame each hex moves to the copy of its place closest
 * to the camera, so scrolling past an edge goes on into the other side. When
 * the map is narrower than the screen, two pictures of it (`'wrap'` sprites,
 * redrawn every frame, not clickable) fill the sides.
 */
export const useWrap = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()

  const getPeriod = () => getWrapPeriod(APP.wrapWidth, OPTIONS.map.radius)

  /** The middle column's x: the camera stays within half a turn of it. */
  const getMiddle = () => {
    const hexes = APP.terrainContainer?.children as HistoryContainer[]
    const first = hexes?.[0]
    const last = hexes?.[APP.wrapWidth - 1]

    return first && last ? (first.baseX + last.baseX) / 2 : 0
  }

  const getGhosts = () =>
    APP.viewport?.children.find(
      (c) => (c as HistoryContainer).type === 'wrap'
    ) as HistoryContainer | undefined

  /** Pictures of the map on both sides, for maps narrower than the screen. */
  const drawGhosts = (terrain: Container, period: number) => {
    const viewport = APP.viewport!
    const renderer = APP.context?.renderer
    let ghosts = getGhosts()

    if (viewport.worldScreenWidth <= period - OPTIONS.map.radius * 2) {
      if (ghosts) ghosts.visible = false

      return
    }

    if (!renderer) return

    const bounds = terrain.getLocalBounds()
    const width = Math.ceil(bounds.width)
    const height = Math.ceil(bounds.height)

    if (!ghosts) {
      ghosts = new Container() as HistoryContainer
      ghosts.type = 'wrap'
      ghosts.eventMode = 'none'
      ghosts.texture = RenderTexture.create({ width, height })
      ghosts.addChild(new Sprite(ghosts.texture), new Sprite(ghosts.texture))
      // under the hexes: the real ones win where the edges overlap
      viewport.addChildAt(ghosts, viewport.getChildIndex(terrain))
    }

    const texture = ghosts.texture as RenderTexture

    if (texture.width !== width || texture.height !== height)
      texture.resize(width, height)

    renderer.render({
      container: terrain,
      target: texture,
      clear: true,
      transform: new Matrix().translate(-bounds.x, -bounds.y),
    })

    ghosts.visible = true
    ghosts.children.forEach((sprite, i) => {
      sprite.x = bounds.x + (i === 0 ? -period : period)
      sprite.y = bounds.y
    })
  }

  /** Moves the hexes around the camera; called on every frame. */
  const update = () => {
    const viewport = APP.viewport
    const terrain = APP.terrainContainer

    if (!APP.wrapWidth || !viewport || !terrain || viewport.destroyed) return

    const period = getPeriod()
    const center = viewport.center
    const cameraX = getWrappedCameraX(center.x, getMiddle(), period)

    if (cameraX !== center.x) viewport.moveCenter(cameraX, center.y)

    let moved = false

    terrain.children.forEach((child) => {
      const hex = child as HistoryContainer
      const x = getWrappedX(hex.baseX ?? hex.x, cameraX, period)

      if (hex.x !== x) {
        hex.x = x
        moved = true
      }
    })

    // the route lines join the hexes where they are now
    if (moved) useMap().redrawTradeRoutes()

    drawGhosts(terrain as Container, period)
  }

  return { getPeriod, getMiddle, update }
}
