<template>
  <div class="flex flex-col gap-1">
    <p class="font-bold">{{ title }}</p>
    <p v-if="entries.length === 0" class="opacity-70">Nenhuma baixa</p>
    <div
      v-for="[type, count] in entries"
      :key="type"
      class="flex items-center gap-2"
    >
      <IconUnitWall v-if="type === 'wall'" class="w-5 h-5" />
      <IconUnitBarrier v-else-if="type === 'barrier'" class="w-5 h-5" />
      <IconUnitSpear v-else-if="type === 'spearman'" class="w-5 h-5" />
      <IconUnitArcher v-else-if="type === 'archer'" class="w-5 h-5" />
      <IconUnitCatapult v-else-if="type === 'catapult'" class="w-5 h-5" />
      <IconUnitDragon v-else-if="type === 'dragon'" class="w-5 h-5" />
      <p>{{ NAMES[type] }}</p>
      <p class="text-red-400 font-bold">-{{ count }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { HistoryBattleLosses } from '../../../types/battle'
  import { HistoryUnitType } from '../../../types/units'

  const NAMES: Record<HistoryUnitType, string> = {
    spearman: 'Lanceiros',
    archer: 'Arqueiros',
    catapult: 'Catapultas',
    dragon: 'Dragões',
    wall: 'Muralha',
    barrier: 'Barreira',
  }

  const props = defineProps<{
    title: string
    losses: HistoryBattleLosses
  }>()

  const entries = computed(
    () => Object.entries(props.losses) as [HistoryUnitType, number][]
  )
</script>
