<template>
  <div data-profile="level" class="flex items-center gap-3 text-white">
    <div
      class="flex items-center justify-center w-11 h-11 rounded-full bg-amber-400 text-dark-900 font-bold text-lg flex-shrink-0"
      :title="`Nível ${progress.level}`"
    >
      {{ progress.level }}
    </div>
    <div class="flex flex-col gap-1 flex-1 min-w-40">
      <div class="flex items-center justify-between gap-3 text-sm">
        <p class="font-bold">Nível {{ progress.level }}</p>
        <p class="opacity-80">
          {{ progress.xpInLevel }} / {{ progress.xpForNext }} XP
        </p>
      </div>
      <div class="w-full h-2 rounded-full bg-dark-800 overflow-hidden">
        <div
          class="h-full rounded-full bg-amber-400 transition-all"
          :style="{ width: `${percent}%` }"
        />
      </div>
      <p v-if="!compact" class="text-xs opacity-70">{{ nextText }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useProfileStore } from '../store/profile'
  import { getLevel, useProfile } from '../use/profile'

  defineProps<{ compact?: boolean }>()

  const PROFILE = useProfileStore()
  const profile = useProfile()

  const progress = computed(() => getLevel(PROFILE.xp))
  const percent = computed(() =>
    Math.round((progress.value.xpInLevel / progress.value.xpForNext) * 100)
  )

  const nextText = computed(() => {
    void PROFILE.xp
    const [next] = profile.getNextRewards()

    return next
      ? `Nível ${next.level}: libera ${next.name}`
      : 'Ganhe XP terminando partidas: os níveis vão liberar poderes de nação e biomas novos.'
  })
</script>
