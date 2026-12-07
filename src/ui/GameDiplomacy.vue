<template>
  <Modal>
    <div
      v-if="other && me"
      v-provider-close
      :esc="close"
      class="flex flex-col gap-4 md:gap-5 w-full md:w-120 max-h-screen md:max-h-3/4 overflow-y-auto bg-blur text-white p-4 md:p-10 md:rounded-lg"
    >
      <div class="flex items-center justify-between">
        <H1>Diplomacia - {{ other.name }}</H1>
        <div @click="close">
          <IconClose class="w-8 h-8 text-white cursor-pointer" />
        </div>
      </div>

      <div v-if="otherNation" class="flex flex-col gap-1">
        <p>
          Nação: <b>{{ otherNation.name }}</b>
        </p>
        <ul class="text-sm list-disc pl-5 opacity-80">
          <li v-for="b in otherNation.bonuses" :key="b.label">
            {{ b.label }}
          </li>
        </ul>
      </div>

      <div v-if="otherLeader" class="flex flex-col gap-1" data-leader>
        <p>
          Líder: <b>{{ otherLeader.name }}</b>
        </p>
        <ul class="text-sm list-disc pl-5 opacity-80">
          <li v-for="b in otherLeader.bonuses" :key="b.label">
            {{ b.label }}
          </li>
        </ul>
      </div>

      <div class="flex items-center gap-3">
        <span
          class="px-3 py-1 rounded-lg font-bold"
          :class="RELATION_STYLE[relation]"
          >{{ RELATION_NAME[relation] }}</span
        >
        <p>
          Opinião de {{ other.name }} sobre você:
          <b :class="opinionClass(theirOpinion)">{{ signed(theirOpinion) }}</b>
        </p>
      </div>

      <div class="w-full h-3 rounded-full bg-dark-800 relative">
        <div
          class="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white opacity-50"
        />
        <div
          class="absolute top-0 bottom-0 rounded-full"
          :class="theirOpinion >= 0 ? 'bg-green-500' : 'bg-red-500'"
          :style="barStyle"
        />
      </div>

      <div class="flex flex-col gap-1">
        <H3>Nesta rodada</H3>
        <div v-for="m in modifiers" :key="m.label" class="flex justify-between">
          <p>{{ m.label }}</p>
          <p :class="opinionClass(m.value)">{{ signed(m.value) }}</p>
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <template v-if="relation === 'enemy'">
          <Button
            :class="canPeace ? '' : 'pointer-events-none opacity-50'"
            @click="peace"
            >Propor paz</Button
          >
          <p class="text-sm opacity-70">
            Aceita com opinião de pelo menos {{ OPINION.PEACE }} e sem batalhas
            entre vocês.
          </p>
        </template>
        <template v-else-if="relation === 'neutral'">
          <Button
            :class="canAlliance ? '' : 'pointer-events-none opacity-50'"
            @click="alliance"
            >Propor aliança</Button
          >
          <p class="text-sm opacity-70">
            Aceita com opinião de pelo menos {{ OPINION.ALLIANCE }}. Atacar
            declara guerra. Aliados entram juntos nas guerras um do outro.
          </p>
        </template>
        <template v-else>
          <Button @click="breakUp">Romper aliança</Button>
          <p class="text-sm opacity-70">
            {{ other.name }} rompe sozinho se a opinião cair abaixo de
            {{ OPINION.BREAK_ALLIANCE }}. Romper custa {{ OPINION.BETRAYED }} de
            opinião. Se um de vocês entrar em guerra, o outro entra junto contra
            o inimigo.
          </p>
        </template>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useToast } from 'vue-toastification'
  import { useApplicationStore } from '../store/application'
  import { OPINION, useDiplomacy } from '../use/diplomacy'
  import { usePlayer } from '../use/player'
  import { useNation } from '../use/nation'
  import { HistoryPlayer, HistoryRelation } from '../types/player'

  const RELATION_NAME: Record<HistoryRelation, string> = {
    neutral: 'Neutro',
    ally: 'Aliado',
    enemy: 'Inimigo',
  }
  const RELATION_STYLE: Record<HistoryRelation, string> = {
    neutral: 'bg-gray-600',
    ally: 'bg-green-700',
    enemy: 'bg-red-800',
  }

  const APP = useApplicationStore()
  const diplomacy = useDiplomacy()
  const nation = useNation()
  const player = usePlayer()
  const toast = useToast()

  const me = computed(() => APP.player)
  const other = computed(
    () =>
      (player.getPlayer(APP.actives.diplomacy) || undefined) as
        HistoryPlayer | undefined
  )

  const otherNation = computed(() => nation.getNation(other.value?.nation))
  const otherLeader = computed(() => nation.getLeader(other.value?.leader))

  const relation = computed(() =>
    diplomacy.getRelation(me.value!, other.value!.name)
  )
  const theirOpinion = computed(() =>
    Math.round(diplomacy.getOpinion(other.value!, me.value!.name))
  )
  const modifiers = computed(() =>
    diplomacy.getOpinionModifiers(other.value!, me.value!)
  )
  const canPeace = computed(() =>
    diplomacy.canAcceptPeace(other.value!, me.value!)
  )
  const canAlliance = computed(() =>
    diplomacy.canAcceptAlliance(other.value!, me.value!)
  )

  const barStyle = computed(() => {
    const width = Math.abs(theirOpinion.value) / 2

    return theirOpinion.value >= 0
      ? { left: '50%', width: `${width}%` }
      : { right: '50%', width: `${width}%` }
  })

  const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`)
  const opinionClass = (value: number) =>
    value > 0 ? 'text-green-400' : value < 0 ? 'text-red-400' : ''

  const close = () => {
    APP.absolute.diplomacy = false
  }

  const peace = () => {
    if (diplomacy.proposePeace(me.value!, other.value!))
      toast.success(`${other.value!.name} aceitou a paz!`)
  }

  const alliance = () => {
    if (diplomacy.proposeAlliance(me.value!, other.value!))
      toast.success(`${other.value!.name} agora é seu aliado!`)
  }

  const breakUp = () => {
    diplomacy.breakAlliance(me.value!, other.value!)
    toast.info(`Você rompeu a aliança com ${other.value!.name}.`)
  }
</script>
