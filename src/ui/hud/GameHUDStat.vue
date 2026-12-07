<template>
  <div
    ref="root"
    class="flex items-center cursor-help"
    :data-stat="stat"
    @mouseenter="show"
    @mouseleave="hide"
    @click="toggle"
  >
    <slot />
    <Teleport to="body">
      <div
        v-if="open && data"
        class="fixed box-border flex flex-col gap-1 p-3 rounded-lg shadow-xl bg-dark-800 border border-solid border-gray-600 text-white text-sm pointer-events-none"
        :style="style"
        :data-tooltip="stat"
      >
        <p class="font-bold">{{ data.title }}</p>
        <p v-if="data.lines.length === 0" class="opacity-70">
          Nada contribui ainda.
        </p>
        <div
          v-for="line in data.lines"
          :key="line.label"
          class="flex justify-between gap-4"
        >
          <span class="opacity-80">{{ line.label }}</span>
          <span :class="line.value < 0 ? 'text-red-400' : 'text-green-400'">{{
            signed(line.value)
          }}</span>
        </div>
        <div
          class="flex justify-between gap-4 pt-1 border-0 border-t border-solid border-gray-600 font-bold"
        >
          <span>{{ data.totalLabel }}</span>
          <span>{{ number(data.total) }}</span>
        </div>
        <p v-for="note in data.notes" :key="note" class="text-xs opacity-70">
          {{ note }}
        </p>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { HistoryHeaderStat, useBreakdown } from '../../use/breakdown'

  const WIDTH = 290

  const props = defineProps<{ stat: HistoryHeaderStat }>()

  const breakdown = useBreakdown()

  const root = ref<HTMLElement>()
  const open = ref(false)
  const style = ref<Record<string, string>>({})

  // worked out only while the tooltip is on screen
  const data = computed(() =>
    open.value ? breakdown.getBreakdown(props.stat) : null
  )

  /** Under the number, kept inside the window. */
  const show = () => {
    const box = root.value?.getBoundingClientRect()

    if (!box) return

    const width = Math.min(WIDTH, window.innerWidth - 16)
    const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8))

    style.value = {
      top: `${box.bottom + 8}px`,
      left: `${left}px`,
      width: `${width}px`,
      zIndex: '1000',
    }
    open.value = true
  }

  const hide = () => (open.value = false)

  // a touch screen has no hover: a tap opens and closes it
  const toggle = () => {
    if (!open.value) show()
    else if (window.matchMedia?.('(hover: none)').matches) hide()
  }

  const number = (value: number) => {
    const rounded = Math.round(value * 10) / 10

    return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)
  }

  const signed = (value: number) =>
    value > 0 ? `+${number(value)}` : number(value)
</script>
