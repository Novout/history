<template>
  <Modal>
    <div
      v-if="b"
      v-provider-close
      :esc="() => (APP.absolute.battleWindow = false)"
      class="flex flex-col w-full md:w-1/3 md:min-w-120 max-h-screen md:max-h-3/4 overflow-y-auto bg-blur text-white p-4 md:p-10 md:rounded-lg gap-3 md:gap-5"
    >
      <div class="flex items-center justify-between">
        <H1>Batalha em {{ b.terrainId }} - Rodada {{ b.round?.value || 0 }}</H1>
        <div @click="APP.absolute.battleWindow = false">
          <IconClose class="w-8 h-8 text-white cursor-pointer" />
        </div>
      </div>

      <div
        v-if="position >= 0 && roundBattles.length > 1"
        class="flex items-center justify-center gap-5"
      >
        <Button @click="go(-1)">Anterior</Button>
        <p>{{ position + 1 }} de {{ roundBattles.length }}</p>
        <Button @click="go(1)">Próxima</Button>
      </div>

      <div
        v-if="b.retreated"
        data-battle="retreated"
        class="p-3 rounded-lg text-center text-xl font-bold bg-dark-500"
      >
        {{
          attackerName === APP.player?.name
            ? 'Você recuou.'
            : `${attackerName} recuou.`
        }}
        {{ defenderName }} manteve o terreno.
      </div>
      <div
        v-else-if="b.winner"
        class="p-3 rounded-lg text-center text-xl font-bold"
        :class="b.winner === APP.player?.name ? 'bg-green-800' : 'bg-red-900'"
      >
        {{ b.winner === APP.player?.name ? 'Vitória!' : 'Derrota!' }} Batalha
        encerrada, vencedor: {{ b.winner }}
      </div>
      <div
        v-else-if="b.draw"
        data-battle="draw"
        class="p-3 rounded-lg text-center text-xl font-bold bg-dark-500"
      >
        Empate! Os dois exércitos foram destruídos.
      </div>

      <div
        v-if="b.lastReport"
        class="flex flex-col gap-3 p-4 rounded-lg bg-dark-800"
      >
        <H3>Baixas na rodada {{ b.lastReport.battleRound }}</H3>
        <div class="flex flex-wrap gap-4 md:gap-10">
          <GameTerrainBattleLosses
            :title="attackerName"
            :losses="b.lastReport.attacker"
          />
          <GameTerrainBattleLosses
            :title="defenderName"
            :losses="b.lastReport.defender"
          />
        </div>
      </div>
      <p v-else class="opacity-70">A batalha começa ao passar a rodada.</p>

      <div
        v-if="b.isActive && attackerName === APP.player?.name"
        data-battle="retreat"
        class="flex flex-wrap items-center gap-3"
      >
        <Button @click="onRetreat">Recuar</Button>
        <p class="text-sm opacity-80">
          As tropas restantes ficam no hexágono de onde atacaram e o inimigo
          mantém o terreno.
        </p>
      </div>

      <div class="flex flex-col w-full gap-5">
        <H2>Atacante - {{ attackerName }}</H2>
        <GameTerrainBattleRow
          v-for="([unit, line, count], index) in b.round?.attacker"
          :key="index"
        >
          <div class="flex items-center gap-2" v-if="count > 0">
            <GameTerrainBattleSlotUnit
              v-for="(value, i) in battle.splitUnitsByStack(
                Math.ceil(count),
                battle.getStack(unit)
              )"
              :key="i"
              :unit="{
                index: i,
                lineType: line,
                unitType: unit,
                value,
                stack: battle.getStack(unit),
              }"
            />
          </div>
        </GameTerrainBattleRow>
      </div>
      <div class="flex flex-col w-full gap-5">
        <H2>Defensor - {{ defenderName }}</H2>
        <GameTerrainBattleRow
          v-for="([unit, line, count], index) in b.round?.defender"
          :key="index"
        >
          <div class="flex items-center gap-2" v-if="count > 0">
            <GameTerrainBattleSlotUnit
              v-for="(value, i) in battle.splitUnitsByStack(
                Math.ceil(count),
                battle.getStack(unit)
              )"
              :key="i"
              :unit="{
                index: i,
                lineType: line,
                unitType: unit,
                value,
                stack: battle.getStack(unit),
              }"
            />
          </div>
        </GameTerrainBattleRow>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../../store/application'
  import { useBattleStore } from '../../../store/battle'
  import { useBattle } from '../../../use/battle'

  const BATTLE = useBattleStore()
  const APP = useApplicationStore()

  const battle = useBattle()

  const b = computed(() => BATTLE.battles[APP.actives.battleClicked])

  const attackerName = computed(
    () => b.value?.attackerOwner ?? b.value?.attacker.units?.owner ?? '?'
  )
  const defenderName = computed(
    () => b.value?.defenderOwner ?? b.value?.defender.units?.owner ?? '?'
  )

  // battles to look at after a round, to page through them
  const roundBattles = computed(() => BATTLE.getPlayerRoundBattles)
  const position = computed(() => roundBattles.value.indexOf(b.value))

  const onRetreat = () => {
    if (
      b.value &&
      confirm('Recuar? A batalha termina e o inimigo mantém o terreno.')
    )
      BATTLE.retreat(b.value)
  }

  const go = (step: number) => {
    const list = roundBattles.value
    const next = list[(position.value + step + list.length) % list.length]

    APP.actives.battleClicked = BATTLE.battles.indexOf(next)
  }
</script>
