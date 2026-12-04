<template>
  <template v-for="bonus in bonuses" :key="bonus.resource">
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
    <Militar
      v-else-if="bonus.resource === 'militaryCapacity'"
      title="Capacidade militar"
      >+{{ bonus.value }}</Militar
    >
  </template>
</template>

<script setup lang="ts">
  import { HistoryMarvelBonus } from '../../../types/marvel'

  defineProps<{ bonuses: HistoryMarvelBonus[] }>()
</script>
