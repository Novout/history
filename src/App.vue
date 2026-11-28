<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useApplicationStore } from './store/application'
  import { useCycleState } from './store/cycle'

  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const game = ref<HTMLElement | null>(null)

  // App is the root: it only unmounts when a hot reload (dev) mounts it again,
  // so it never takes the game down. A remount brings a new <main>: the
  // running game's Pixi canvas moves into it. Leaving a game is
  // useStart().exit().
  onMounted(() => {
    const canvas = APP.context?.canvas

    if (canvas && game.value && canvas.parentElement !== game.value)
      game.value.appendChild(canvas)
  })
</script>

<template>
  <main ref="game" class="h-screen w-full overflow-hidden bg-main" id="game" />
  <GameNew v-if="!CYCLE.started" />
  <GameProvider v-else />
</template>
