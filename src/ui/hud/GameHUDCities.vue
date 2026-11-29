<template>
  <div
    data-hud="cities"
    class="select-none overflow-y-auto gap-2 fixed top-1/2 transform -translate-y-1/2 text-white right-0 z-max bg-blur flex flex-col"
    :class="
      isMobile
        ? 'p-3 w-40 max-h-[60vh] rounded-l-md text-sm'
        : 'p-10 h-100 w-35 rounded-t-md'
    "
  >
    <!-- on phones the list starts closed: a small tab on the right -->
    <button
      v-if="isMobile"
      type="button"
      data-hud-toggle="cities"
      class="flex items-center justify-between gap-2 font-bold text-white bg-transparent border-none cursor-pointer p-0"
      @click="open = !open"
    >
      Cidades {{ open ? '▾' : '▸' }}
    </button>
    <template v-if="!isMobile || open">
      <H2 v-if="!isMobile">Cidades</H2>
      <div
        v-for="(terrain, index) in player.getCityTerritories(APP.player)"
        :key="index"
      >
        <div
          @click="onTerrainInfo(terrain.id)"
          class="flex w-full gap-2 items-center cursor-pointer"
        >
          <div>
            <IconCity class="w-5 h-5" />
          </div>
          <H3 class="truncate"
            >{{ terrain.city?.name }} {{ terrain.city?.structure.townHall }}</H3
          >
        </div>
        <GameRecruitProgress
          v-if="recruit.getCityOrder(terrain.id)"
          :order="recruit.getCityOrder(terrain.id)!"
          compact
          class="mt-1 cursor-pointer"
          @click="onTerrainInfo(terrain.id)"
        />
      </div>
      <H2 class="mt-3">Tropas</H2>
      <div
        class="cursor-pointer"
        v-for="(terrain, index) in player.getUnitsTerritories(APP.player)"
        :key="index"
      >
        <div
          @click="onTerrainInfo(terrain.id)"
          class="flex flex-col w-full pt-3 my-1"
        >
          <div class="flex items-center gap-2">
            <div>
              <IconMilitar class="w-7 h-7" />
            </div>
            <H3 class="truncate"
              >{{ terrain.units?.squad }} - {{ terrain.id }}</H3
            >
          </div>
          <div>
            <div class="flex flex-wrap justify-between gap-2 w-full">
              <div class="flex gap-2 items-center">
                <IconUnitSpear class="w-5 h-5" />
                <H3>{{ terrain.units?.spearman.count }}</H3>
              </div>
              <div class="flex gap-2 items-center">
                <IconUnitArcher class="w-5 h-5" />
                <H3>{{ terrain.units?.archer.count }}</H3>
              </div>
            </div>
            <div class="flex flex-wrap justify-between gap-2 w-full">
              <div class="flex gap-2 items-center">
                <IconUnitCatapult class="w-5 h-5" />
                <H3>{{ terrain.units?.catapult.count }}</H3>
              </div>
              <div class="flex gap-2 items-center">
                <IconUnitDragon class="w-5 h-5" />
                <H3>{{ terrain.units?.dragon.count }}</H3>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import { useScreen } from '../../use/screen'
  import { useApplicationStore } from '../../store/application'
  import { useCycleState } from '../../store/cycle'
  import { useGame } from '../../use/game'
  import { usePlayer } from '../../use/player'
  import { useRecruit } from '../../use/recruit'

  const CYCLE = useCycleState()
  const APP = useApplicationStore()

  const game = useGame()
  const player = usePlayer()
  const recruit = useRecruit()

  // a phone shows the list only when asked
  const { isMobile } = useScreen()
  const open = ref(!isMobile.value)
  watch(isMobile, (mobile) => (open.value = !mobile))

  const onTerrainInfo = async (index: number) => {
    APP.actives.terrain = index

    await nextTick

    APP.absolute.terrainInfo = true
  }
</script>
