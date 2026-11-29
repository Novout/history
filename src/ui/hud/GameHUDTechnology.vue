<template>
  <div
    class="bg-blur text-white rounded-lg p-2 md:p-3 cursor-pointer select-none flex flex-col gap-1 text-sm md:text-base"
    title="Abrir tecnologias"
    @click="open"
  >
    <div class="flex items-center gap-2">
      <IconScience class="w-6 h-6" />
      <p class="font-bold">Tecnologias</p>
    </div>
    <p class="text-sm opacity-80">
      {{ researched }}/{{ total }} pesquisadas
      <span v-if="available > 0" class="text-green-400 font-bold">
        · {{ available }} {{ available === 1 ? 'disponível' : 'disponíveis' }}
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useTechnology } from '../../use/technology'

  const APP = useApplicationStore()
  const technology = useTechnology()

  const total = technology.getTechnologies().length
  const researched = computed(() => APP.player?.technologies.length ?? 0)
  // ready to research now: requirements met and enough science
  const available = computed(
    () =>
      technology
        .getTechnologies()
        .filter((t) => technology.canResearch(APP.player, t.id)).length
  )

  const open = () => {
    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = true
    // the window shows what can be researched: the notice is read
    technology.dismissResearchNotice()
  }
</script>
