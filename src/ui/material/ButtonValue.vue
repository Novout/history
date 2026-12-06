<template>
  <div
    class="flex items-center bg-blur text-white rounded-r-2xl w-45"
    :class="disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
  >
    <button
      :disabled="disabled"
      class="flex-1 text-white text-xl bg-transparent border-none"
      :class="disabled ? 'cursor-not-allowed' : 'cursor-pointer'"
    >
      <slot />
    </button>
    <p
      class="border-l border-dark-50 rounded-r-xl bg-dark-100 h-max w-5 flex items-center justify-center text-xl p-1"
    >
      {{ value }}
    </p>
  </div>
</template>

<script setup lang="ts">
  defineProps<{
    value: number
    disabled?: boolean
  }>()
</script>
