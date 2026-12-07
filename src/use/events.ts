import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useMap } from './map'
import { usePlayer } from './player'
import { useSave } from './save'
import { useProfile } from './profile'
import { HistoryVictoryType } from '../types/game'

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
        p.defeatedRound = CYCLE.round

        APP.terrain.forEach((t) => {
          if (t.owner === p.name) {
            t.owner = undefined
            t.structure = undefined
            t.construction = undefined
            t.city = undefined
            t.units = t.units?.owner !== p.name ? t.units : undefined

            APP.resetTerrain(t)
          }
        })

        if (p.isIA) toast.success(`Jogador ${p.name} foi derrotado!`)

        map.load()

        // the human lost its last city: the game is over for it
        if (p === APP.player) endGame('defeat')

        setWinnerPlayer()
      }
    })
  }

  const setWinnerPlayer = () => {
    const lives = player
      .getAllPlayers()
      .filter((p) => p.isAlive && !p.isBarbarian)

    if (lives.length === 1) {
      const [winner] = lives

      endGame(winner === APP.player ? 'victory' : 'defeat', winner.name)
    }
  }

  /**
   * Ends the game once: no more rounds, no save to continue, and the victory
   * or defeat screen (`GameOver.vue`) with the match data and the way back
   * to the main menu.
   */
  const endGame = (
    outcome: 'victory' | 'defeat',
    winner?: string,
    type?: HistoryVictoryType
  ) => {
    if (CYCLE.result) {
      // a defeat seen first may still get its winner
      if (winner && !CYCLE.result.winner) CYCLE.result.winner = winner

      return
    }

    CYCLE.exists = false
    CYCLE.result = { outcome, winner, round: CYCLE.round, type }

    // a finished game pays its XP (shown on the result screen)
    useProfile().awardMatch('end')

    // a finished game has nothing to continue
    useSave().clear()

    // the result screen takes the place of any open window
    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = false
  }

  return { setKnownPlayers, defeatedPlayer, endGame }
}
