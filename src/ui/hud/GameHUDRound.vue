<template>
  <div
    class="p-2 gap-1 md:p-5 md:gap-5 fixed text-white bottom-0 right-2 md:right-20 z-max bg-blur flex flex-col items-center rounded-t-md"
  >
    <button
      data-hud="main-menu"
      class="text-xs text-white opacity-70 hover:opacity-100 bg-transparent border-none cursor-pointer select-none"
      title="Voltar ao menu principal"
      @click="toMainMenu"
    >
      ← Menu principal
    </button>
    <p class="font-bold text-sm md:text-lg select-none">
      Rodada {{ CYCLE.round }}
    </p>
    <Icon @click="game.next()">
      <IconNext class="w-8 h-8 md:w-10 md:h-10" />
    </Icon>
  </div>
</template>

<script setup lang="ts">
  import { useCycleState } from '../../store/cycle'
  import { useGame } from '../../use/game'
  import { useSave } from '../../use/save'
  import { useStart } from '../../use/start'

  const game = useGame()
  const { exit } = useStart()

  const CYCLE = useCycleState()

  const toMainMenu = () => {
    const message = useSave().isEnabled
      ? 'Voltar ao menu principal? O jogo é salvo e pode ser continuado.'
      : 'Voltar ao menu principal? O progresso desta partida será perdido.'

    if (confirm(message)) exit()
  }
</script>
