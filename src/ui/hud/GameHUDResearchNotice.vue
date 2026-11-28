<template>
  <div
    v-if="names.length > 0"
    data-hud="research-notice"
    class="relative flex items-start gap-2 bg-blur text-white rounded-lg p-3 pr-8 select-none cursor-pointer border-2 border-solid border-green-400 border-opacity-70 w-64"
    title="Abrir tecnologias"
    @click="open"
  >
    <IconScience class="w-6 h-6 text-green-400 flex-shrink-0" />
    <div class="flex flex-col gap-1">
      <p class="text-sm font-bold">
        {{
          names.length === 1
            ? 'Nova tecnologia disponível!'
            : 'Novas tecnologias disponíveis!'
        }}
      </p>
      <p class="text-xs opacity-90">
        Ciência suficiente para pesquisar
        <b>{{ names.join(', ') }}</b>.
      </p>
    </div>
    <button
      data-hud="research-notice-close"
      class="absolute top-1 right-2 bg-transparent border-none text-white opacity-70 hover:opacity-100 cursor-pointer text-lg leading-none"
      title="Dispensar"
      @click.stop="technology.dismissResearchNotice()"
    >
      ×
    </button>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useTechnology } from '../../use/technology'

  const APP = useApplicationStore()
  const technology = useTechnology()

  const names = computed(() =>
    APP.research.notice.map((id) => technology.getTechnology(id)?.name ?? id)
  )

  /** Opens the technologies; the notice has been seen. */
  const open = () => {
    technology.dismissResearchNotice()

    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = true
  }
</script>
