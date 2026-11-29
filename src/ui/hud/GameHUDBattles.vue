<template>
  <div
    v-if="BATTLE.getPlayerBattles.length > 0"
    data-hud="battles"
    class="z-max select-none overflow-y-auto gap-2 fixed top-1/2 transform -translate-y-1/2 text-white left-0 bg-blur flex flex-col"
    :class="
      isMobile
        ? 'p-3 w-40 max-h-[60vh] rounded-r-md text-sm'
        : 'p-10 max-h-100 w-35 rounded-r-lg rounded-t-md'
    "
  >
    <!-- on phones the list starts closed: a small tab on the left -->
    <button
      v-if="isMobile"
      type="button"
      data-hud-toggle="battles"
      class="flex items-center justify-between gap-2 font-bold text-white bg-transparent border-none cursor-pointer p-0"
      @click="open = !open"
    >
      Batalhas ({{ BATTLE.getPlayerBattles.length }}) {{ open ? '▾' : '▸' }}
    </button>
    <H2 v-else>Batalhas</H2>
    <div
      @click="onOpenBattle(battle)"
      v-for="(battle, index) in !isMobile || open
        ? BATTLE.getPlayerBattles
        : []"
      :key="index"
      class="cursor-pointer"
    >
      <div class="flex items-start gap-2">
        <div>
          <IconAttacker
            v-if="APP.player?.name === battle.attackerOwner"
            class="w-6 h-6"
          />
          <IconDefender v-else class="w-6 h-6" />
        </div>
        <p class="font-bold truncate">
          Batalha em {{ battle.terrainId }} - {{ battle.round?.value }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import { useScreen } from '../../use/screen'
  import { useApplicationStore } from '../../store/application'
  import { useBattleStore } from '../../store/battle'
  import { HistoryBattle } from '../../types/battle'

  const BATTLE = useBattleStore()
  const APP = useApplicationStore()

  // a phone shows the list only when asked
  const { isMobile } = useScreen()
  const open = ref(!isMobile.value)
  watch(isMobile, (mobile) => (open.value = !mobile))

  const onOpenBattle = async (battle: HistoryBattle) => {
    // the list is filtered: find the battle in the full list
    APP.actives.battleClicked = BATTLE.battles.indexOf(battle)
    APP.absolute.terrainInfo = false

    await nextTick

    APP.absolute.battleWindow = true
  }
</script>
