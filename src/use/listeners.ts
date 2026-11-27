import { nextTick } from 'vue'
import { useApplicationStore } from '../store/application'
import { HistoryContainer } from '../types/sprite'
import { useSquads } from './squads'

export const useListeners = () => {
  const APP = useApplicationStore()

  const onTerrainInfo = async (e: any) => {
    const id: number = e.currentTarget.id
    const target = APP.terrainContainer?.children[id] as HistoryContainer
    const isFog = !!target.children.find((c) => c.type === 'fog')

    // a click on a highlighted hex is a squad order, not a panel double click
    if (!isFog && useSquads().onTerrainClick(id)) {
      APP.actives.terrainClicked = false

      return
    }

    setTimeout(() => {
      APP.actives.terrainClicked = false
    }, 400)

    if (APP.actives.terrainClicked) {
      if (isFog) return

      APP.actives.terrain = id

      await nextTick

      APP.absolute.terrainInfo = true
    }

    APP.actives.terrainClicked = true
  }

  return { onTerrainInfo }
}
