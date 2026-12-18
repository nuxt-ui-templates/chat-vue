<script setup lang="ts">
import { useChats } from '../composables/useChats'
import { useSearchOpen } from '../composables/useSearchOpen'

const { groups } = useChats()
const searchOpen = useSearchOpen()
</script>

<template>
  <UModal
    v-model:open="searchOpen"
    title="Search chats"
    :ui="{ content: 'sm:max-w-3xl h-full sm:h-112' }"
  >
    <template #content>
      <UCommandPalette
        placeholder="Search chats..."
        close
        :groups="[{
          id: 'links',
          items: [{
            label: 'New chat',
            to: '/',
            icon: 'i-lucide-circle-plus'
          }]
        }, ...groups]"
        @update:model-value="searchOpen = false"
        @update:open="searchOpen = $event"
      />
    </template>
  </UModal>
</template>
