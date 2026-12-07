<template>
  <div class="flex flex-col w-full flex-shrink-0">
    <button
      type="button"
      class="flex items-center justify-between gap-2 py-1 px-2 rounded-md text-sm text-white cursor-pointer bg-blur border-2 border-solid border-transparent hover:border-gray-500"
      data-leader-open
      @click="open = true"
    >
      <span class="font-bold">Líder</span>
      <span class="opacity-80 truncate">{{ chosen?.name }}</span>
    </button>

    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-70"
      @click.self="open = false"
    >
      <div
        class="box-border flex flex-col gap-4 p-4 md:p-6 rounded-xl shadow-xl bg-dark-700 text-white w-full md:w-180 max-h-screen md:max-h-4/5 overflow-y-auto"
        data-leader-panel
      >
        <div class="flex items-center justify-between">
          <H1>Líderes</H1>
          <button
            type="button"
            class="text-xl cursor-pointer opacity-80 hover:opacity-100"
            title="Fechar"
            @click="open = false"
          >
            ✕
          </button>
        </div>
        <p class="text-xs opacity-70">
          Escolha quem governa o seu império. Os bônus do líder somam aos da
          nação.
        </p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div
            v-for="leader in nation.getLeaders()"
            :key="leader.id"
            :data-leader="leader.id"
            class="box-border flex flex-col gap-1 p-3 rounded-lg border-2 border-solid cursor-pointer"
            :class="
              chosen?.id === leader.id
                ? 'border-white bg-white bg-opacity-10'
                : 'border-gray-600 hover:border-gray-400'
            "
            @click="pick(leader.id)"
          >
            <p class="font-bold">{{ leader.name }}</p>
            <p class="text-xs opacity-70">{{ leader.title }}</p>
            <ul class="text-sm list-disc pl-5">
              <li v-for="b in leader.bonuses" :key="b.label">{{ b.label }}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useOptionsState } from '../store/options'
  import { HistoryLeaderId } from '../types/leader'
  import { useNation } from '../use/nation'

  const OPTIONS = useOptionsState()
  const nation = useNation()

  const open = ref(false)
  const chosen = computed(() => nation.getLeader(OPTIONS.game.player.leader))

  const pick = (id: HistoryLeaderId) => {
    OPTIONS.game.player.leader = id
    open.value = false
  }
</script>
