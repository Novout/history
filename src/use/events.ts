import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useMap } from './map'
import { usePlayer } from './player'
import { useSave } from './save'
import { useStart } from './start'

export const useEvents = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const player = usePlayer()
  const toast = useToast()
  const map = useMap()

  const setKnownPlayers = () => {
    player.getAllAdjacentTerritories(APP.player).forEach((t) => {
      if (t.owner && !APP.player?.players.known.includes(t.owner)) {
        APP.player?.players.known.push(t.owner)
      }
    })
  }

  const defeatedPlayer = () => {
    player.getAllPlayers().forEach((p) => {
      if (player.getCityTerritories(p).length === 0 && p.isAlive) {
        p.isAlive = false

        APP.terrain.forEach((t) => {
          if (t.owner === p.name) {
            t.owner = undefined
            t.structure = undefined
            t.city = undefined
            t.units = t.units?.owner !== p.name ? t.units : undefined

            APP.resetTerrain(t)
          }
        })

        if (p.isIA) toast.success(`Jogador ${p.name} foi derrotado!`)

        map.load()

        setWinnerPlayer()
      }
    })
  }

  const setWinnerPlayer = () => {
    const lives = player
      .getAllPlayers()
      .filter((p) => p.isAlive && !p.isBarbarian)

    if (lives.length === 1) {
      const [{ name }] = lives

      toast.success(`Jogador ${name} venceu!`)

      CYCLE.exists = false
      // a finished game has nothing to continue
      useSave().clear()

      // back to the main menu, taking the finished game's map down too
      setTimeout(() => {
        useStart().exit({ save: false })
      }, 1000 * 5)
    }
  }

  return { setKnownPlayers, defeatedPlayer }
}
