<template>
  <div
    v-if="wonder"
    data-terrain="wonder"
    class="box-border flex flex-col gap-2 w-full p-3 rounded-lg border-2 border-solid border-amber-300 border-opacity-70 bg-amber-900 bg-opacity-30"
  >
    <div class="flex items-center gap-2">
      <img src="/icons/wonder.svg" alt="" class="w-9 h-9" />
      <div class="flex flex-col">
        <p class="text-xs uppercase tracking-wide text-amber-300">
          Maravilha natural
        </p>
        <p class="text-lg font-bold">{{ wonder.name }}</p>
      </div>
    </div>
    <p class="text-sm opacity-80">{{ wonder.description }}</p>
    <div class="flex flex-wrap items-center gap-3">
      <span class="text-sm">Por rodada:</span>
      <template v-for="bonus in wonder.bonuses" :key="bonus.resource">
        <Food v-if="bonus.resource === 'food'">+{{ bonus.value }}</Food>
        <Production v-else-if="bonus.resource === 'production'"
          >+{{ bonus.value }}</Production
        >
        <Science v-else-if="bonus.resource === 'science'"
          >+{{ bonus.value }}</Science
        >
        <Influence v-else-if="bonus.resource === 'influence'"
          >+{{ bonus.value }}</Influence
        >
        <Gold v-else-if="bonus.resource === 'gold'">+{{ bonus.value }}</Gold>
      </template>
    </div>
    <p class="text-xs" :class="mine ? 'text-green-400' : 'opacity-70'">
      {{
        mine
          ? 'Sua: o bônus entra na sua renda a cada rodada.'
          : terrain.owner
            ? `De ${terrain.owner}: conquiste o território para ficar com o bônus.`
            : 'Anexe ou conquiste este território para receber o bônus. Não aceita cidades nem construções.'
      }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../../store/application'
  import { HistoryTerrain } from '../../../types/map'
  import { useWonders } from '../../../use/wonders'

  const props = defineProps<{ terrain: HistoryTerrain }>()

  const APP = useApplicationStore()

  const wonder = computed(() => useWonders().getWonder(props.terrain.wonder))
  const mine = computed(() => props.terrain.owner === APP.player?.name)
</script>
