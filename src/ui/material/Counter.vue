<template>
  <p v-if="value >= 0.0" class="text-green-400 text-base">+{{ text }}</p>
  <p v-else class="text-red-600 text-base">{{ text }}</p>
</template>

<script setup lang="ts">
  import { computed } from 'vue'

  const props = defineProps<{
    value: number
  }>()

  // multipliers make fractional income: show one decimal when there is one
  const text = computed(() => {
    const rounded = Math.round(props.value * 10) / 10

    return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)
  })
</script>
