<template>
  <div
    v-if="notice"
    data-hud="event-notice"
    class="relative flex items-start gap-2 bg-blur text-white rounded-lg p-3 pr-8 select-none border-2 border-solid border-opacity-80 w-64"
    :class="notice.good ? 'border-green-400' : 'border-red-400'"
  >
    <span class="text-xl">{{ notice.good ? '✨' : '⚠️' }}</span>
    <div class="flex flex-col gap-1">
      <p class="text-sm font-bold">{{ notice.name }}</p>
      <p class="text-xs opacity-90">{{ notice.description }}</p>
      <p
        class="text-xs font-bold"
        :class="notice.good ? 'text-green-400' : 'text-red-400'"
      >
        {{ notice.effect }}
      </p>
    </div>
    <button
      class="absolute top-1 right-2 bg-transparent border-none text-white opacity-70 hover:opacity-100 cursor-pointer text-lg leading-none"
      title="Dispensar"
      @click="APP.eventNotice = null"
    >
      ×
    </button>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'

  const APP = useApplicationStore()
  const notice = computed(() => APP.eventNotice)
</script>
