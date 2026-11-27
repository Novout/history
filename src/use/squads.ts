import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { HistoryTerrain } from '../types/map'
import { HistoryContainer } from '../types/sprite'
import { useFactory } from './factory'
import { usePlayer } from './player'

const SELECTED_COLOR = 0xffffff
const MOVE_COLOR = 0x4ade80
const ATTACK_COLOR = 0xef4444

/**
 * Squad orders on the map: a click on one of the human's ready squads selects
 * it and highlights the hexes it can march to (green) or attack (red); a click
 * on a highlighted hex gives the order.
 */
export const useSquads = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()

  const player = usePlayer()
  const factory = useFactory()

  const getSelected = (): HistoryTerrain | undefined =>
    APP.actives.squad >= 0 ? APP.terrain[APP.actives.squad] : undefined

  const getHexContainer = (id: number) =>
    APP.terrainContainer?.children[id] as HistoryContainer | undefined

  const clearHighlights = () => {
    APP.terrainContainer?.children.forEach((hex) => {
      ;(hex as HistoryContainer).children
        .filter((c) => c.type === 'highlight')
        .forEach((c) => hex.removeChild(c))
    })
  }

  const highlight = (terrain: HistoryTerrain, color: number) => {
    const hex = getHexContainer(terrain.id)

    if (!hex) return

    hex.addChild(
      factory.hexagon({
        type: 'highlight',
        radius: OPTIONS.map.radius - 4,
        color,
        colorAlpha: 0.2,
        border: 4,
        borderAlpha: 0.9,
      })
    )
  }

  const deselect = () => {
    APP.actives.squad = -1

    clearHighlights()
  }

  /** Selects the human's squad on `terrain` if it can still act this round. */
  const select = (terrain: HistoryTerrain): boolean => {
    deselect()

    if (!player.isSquadReady(APP.player, terrain)) return false

    APP.actives.squad = terrain.id

    highlight(terrain, SELECTED_COLOR)
    player
      .getSquadMoves(APP.player, terrain)
      .forEach((t) => highlight(t, MOVE_COLOR))
    player
      .getSquadAttacks(APP.player, terrain)
      .forEach((t) => highlight(t, ATTACK_COLOR))

    return true
  }

  /**
   * Handles a click on a hex. Returns true when the click was an order (march
   * or attack), so it should not also open the terrain panel.
   */
  const onTerrainClick = (id: number): boolean => {
    const target = APP.terrain[id]
    const selected = getSelected()

    if (selected && selected.id !== id) {
      if (APP.marchSquad(APP.player, selected, target)) {
        deselect()

        return true
      }

      if (
        player.getSquadAttacks(APP.player, selected).some((t) => t.id === id)
      ) {
        deselect()
        APP.attack(selected, target)

        return true
      }

      deselect()
    }

    if (!selected || selected.id !== id) select(target)

    return false
  }

  return { getSelected, select, deselect, onTerrainClick }
}
