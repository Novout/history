import { acceptHMRUpdate, defineStore } from 'pinia'
import { useToast } from 'vue-toastification'
import { HistoryBattle } from '../types/battle'
import { HistoryPlayer } from '../types/player'
import { BattleState } from '../types/stores'
import { useBattle } from '../use/battle'
import { usePlayer } from '../use/player'
import { useUtils } from '../use/utils'
import { useDiplomacy } from '../use/diplomacy'
import { useNation } from '../use/nation'
import { useBarbarians } from '../use/barbarians'
import { useApplicationStore } from './application'
import { useCycleState } from './cycle'

const getAttackerName = (battle: HistoryBattle) =>
  battle.attackerOwner ?? battle.attacker.units?.owner

const getDefenderName = (battle: HistoryBattle) =>
  battle.defenderOwner ?? battle.defender.units?.owner

const isPlayerBattle = (battle: HistoryBattle) => {
  const name = useApplicationStore().player?.name

  return (
    !!name &&
    (getAttackerName(battle) === name || getDefenderName(battle) === name)
  )
}

export const useBattleStore = defineStore('battle', {
  state: (): BattleState => ({
    battles: [],
  }),
  actions: {
    runBattles() {
      const APP = useApplicationStore()
      const battles = useBattle()
      const gameRound = useCycleState().round

      this.battles?.forEach((battle) => {
        if (!battle.isActive || !battle.round) return

        const attackerBefore = battles.getAliveByType(battle.round.attacker)
        const defenderBefore = battles.getAliveByType(battle.round.defender)

        const asWall = battles.asType(battle.round.defender, 'wall')

        // nation bonuses: damage dealt (attack) and damage taken (defense)
        const nation = useNation()
        const attackerPlayer = usePlayer().getPlayer(
          getAttackerName(battle) ?? ''
        )
        const defenderPlayer = usePlayer().getPlayer(
          getDefenderName(battle) ?? ''
        )
        const toDefender =
          nation.getBonus(attackerPlayer || null, 'attack') *
          nation.getBonus(defenderPlayer || null, 'defense')
        const toAttacker =
          nation.getBonus(defenderPlayer || null, 'attack') *
          nation.getBonus(attackerPlayer || null, 'defense')

        // a defender's units take less damage in a forest or a city
        const defense = battles.getDefenseFactor(
          APP.terrain[battle.defender.id]
        )
        const attackerDmg =
          (asWall
            ? battles.damageInWall(battle.round.attacker)
            : battles.damageInUnits(battle.round.attacker) * defense) *
          toDefender
        const defenderDmg =
          (asWall
            ? battles.damageInUnitsWithWall(
                battle.round.defender,
                battle.defender.city!.structure.wall
              )
            : battles.damageInUnits(battle.round.defender)) * toAttacker

        if (asWall) {
          const result = battles.wallSet(
            battle.round.defender[0],
            attackerDmg,
            battle.defender.city!.structure.wall
          )

          if (result === true) {
            // the share of the blow the wall did not need goes on to the
            // units behind it, at their own (field) attack
            const wallHP =
              asWall[2] *
              battles.getWallHP(battle.defender.city!.structure.wall)
            const spare = attackerDmg > 0 ? 1 - wallHP / attackerDmg : 0

            battle.round.defender = battle.round.defender.filter(
              (d) => d[1] !== 'wall'
            )

            if (spare > 0)
              battle.round.defender = battles.killUnits(
                battles.damageInUnits(battle.round.attacker) *
                  defense *
                  toDefender *
                  spare,
                battle.round.defender
              )
          } else {
            battle.round.defender.forEach((d) => {
              if (d[1] === 'wall') d[2] -= result
            })
          }
        } else {
          battle.round.defender = battles.killUnits(
            attackerDmg,
            battle.round.defender
          )
        }

        battle.round.attacker = battles.killUnits(
          defenderDmg,
          battle.round.attacker
        )

        battle.lastReport = {
          gameRound,
          battleRound: battle.round.value,
          attacker: battles.getLosses(
            attackerBefore,
            battles.getAliveByType(battle.round.attacker)
          ),
          defender: battles.getLosses(
            defenderBefore,
            battles.getAliveByType(battle.round.defender)
          ),
        }

        // the dead leave the squads on the map too
        battles.syncSquad(
          APP.terrain[battle.attacker.id],
          battle.round.attacker
        )
        battles.syncSquad(
          APP.terrain[battle.defender.id],
          battle.round.defender
        )

        const isADefeatedAttacker =
          battles.getCounterUnitsInContext(battle.round.attacker) === 0
        const isADefeatedDefender =
          battles.getCounterUnitsInContext(battle.round.defender) === 0

        const attackerName = getAttackerName(battle)
        const defenderName = getDefenderName(battle)
        const me = APP.player?.name

        // both sides fell in the same round: a draw, nobody takes the hex
        if (isADefeatedAttacker && isADefeatedDefender) {
          battle.isActive = false
          battle.draw = true

          APP.terrain[battle.attacker.id].units = undefined
          APP.removeSquadSprite(battle.attacker)
          APP.terrain[battle.defender.id].units = undefined
          APP.removeSquadSprite(battle.defender)

          if (attackerName === me || defenderName === me)
            useToast().info(
              `Empate em ${battle.defender.id}: os dois exércitos foram destruídos.`
            )

          return
        }

        if (isADefeatedAttacker) {
          battle.isActive = false
          battle.winner = defenderName

          APP.terrain[battle.attacker.id].units = undefined
          APP.removeSquadSprite(battle.attacker)

          if (APP.terrain[battle.defender.id].units)
            APP.terrain[battle.defender.id].units!.inCombat = false

          if (defenderName === me)
            useToast().success(
              `Você ganhou a batalha em ${battle.defender.id}!`
            )
          if (attackerName === me)
            useToast().error(`Você perdeu a batalha em ${battle.defender.id}!`)

          return
        }

        if (isADefeatedDefender) {
          battle.isActive = false
          battle.winner = attackerName

          // a barbarian camp pays its prize to whoever takes it
          const wasCamp = useBarbarians().isCamp(
            APP.terrain[battle.terrainId],
            defenderPlayer
          )

          APP.terrain[battle.defender.id].units = undefined
          APP.removeSquadSprite(battle.defender)

          APP.terrain[battle.attacker.id].units!.inCombat = false

          if (defenderName === me)
            useToast().error(`Você perdeu a batalha em ${battle.defender.id}!`)
          if (attackerName === me)
            useToast().success(
              `Você ganhou a batalha em ${battle.defender.id}!`
            )

          if (useUtils().isAdjacentHex(battle.attacker, battle.defender)) {
            const winner = usePlayer().getPlayer(
              battle.winner as string
            ) as HistoryPlayer
            const formerOwner = APP.terrain[battle.terrainId].owner

            APP.setTerrainOwner(winner, battle.terrainId, false)
            useDiplomacy().onLandTaken(winner, formerOwner)
          }

          APP.moveSquad(battle.attacker, battle.defender)

          if (wasCamp) {
            // a city only within the winner's city limit, razed otherwise
            useBarbarians().settleCamp(
              attackerPlayer,
              APP.terrain[battle.defender.id]
            )
            useBarbarians().rewardCampTaken(
              attackerPlayer,
              APP.terrain[battle.defender.id]
            )
          }

          return
        }

        APP.setSquadSprite(APP.terrain[battle.attacker.id])
        APP.setSquadSprite(APP.terrain[battle.defender.id])

        battle.round.value++
      })
    },
    /**
     * Whether the hex is fighting a battle right now, as attacker or as
     * defender (a city under siege included). A squad fights one battle at a
     * time: attacking it again made it fight with all its units in both
     * battles, and the map kept only one of its losses.
     */
    isEngaged(terrain: { id: number }): boolean {
      return this.battles.some(
        (b) =>
          b.isActive &&
          (b.attacker.id === terrain.id || b.defender.id === terrain.id)
      )
    },
    /**
     * Whether the hex is being attacked right now (a city under siege).
     */
    isUnderSiege(terrain: { id: number }): boolean {
      return this.battles.some(
        (b) => b.isActive && b.defender.id === terrain.id
      )
    },
    /**
     * The attacker calls off its attack: its remaining units stay on the hex
     * they attacked from, the defender keeps its hex and wins the battle.
     * Only the attacker may retreat, and only while the battle goes on.
     * Returns whether the battle ended.
     */
    retreat(battle: HistoryBattle): boolean {
      if (!battle.isActive) return false

      const APP = useApplicationStore()
      const me = APP.player?.name
      const attackerName = getAttackerName(battle)
      const defenderName = getDefenderName(battle)

      battle.isActive = false
      battle.retreated = true
      battle.winner = defenderName

      const attacker = APP.terrain[battle.attacker.id]
      const defender = APP.terrain[battle.defender.id]

      // the retreating squad is spent for this round
      if (attacker.units) {
        attacker.units.inCombat = false
        attacker.units.wasMoved = true
        APP.setSquadSprite(attacker)
      }

      if (defender.units) {
        defender.units.inCombat = false
        APP.setSquadSprite(defender)
      }

      if (attackerName === me)
        useToast().info(
          `Suas tropas recuaram da batalha em ${battle.defender.id}.`
        )
      else if (defenderName === me)
        useToast().success(
          `${attackerName} recuou da batalha em ${battle.defender.id}!`
        )

      return true
    },
    /**
     * Opens the battle window on the first of the human's battles to look at
     * after a round: the ones still going and the ones that just ended.
     */
    showPlayerRoundBattles() {
      const [first] = this.getPlayerRoundBattles

      if (!first) return

      const APP = useApplicationStore()

      APP.absolute.terrainInfo = false
      APP.actives.battleClicked = this.battles.indexOf(first)
      APP.absolute.battleWindow = true
    },
  },
  getters: {
    /** The human's battles that are still going. */
    getPlayerBattles(state): HistoryBattle[] {
      return state.battles.filter(
        (battle) => isPlayerBattle(battle) && battle.isActive && !battle.winner
      )
    },
    /** The human's battles going on or fought in the round that just passed. */
    getPlayerRoundBattles(state): HistoryBattle[] {
      const lastRound = useCycleState().round - 1

      return state.battles.filter(
        (battle) =>
          isPlayerBattle(battle) &&
          (battle.isActive || battle.lastReport?.gameRound === lastRound)
      )
    },
  },
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useBattleStore, import.meta.hot))
