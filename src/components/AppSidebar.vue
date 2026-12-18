<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useChats } from '../composables/useChats'
import { useUserSession } from '../composables/useUserSession'
import { useChatActions } from '../composables/useChatActions'
import { useSidebarOpen } from '../composables/useSidebarOpen'
import { useSearchOpen } from '../composables/useSearchOpen'
import AppLogo from './AppLogo.vue'

const route = useRoute()
const { loggedIn, openInPopup } = useUserSession()
const { groups } = useChats()
const { renameChat, deleteChat } = useChatActions()

const sidebarOpen = useSidebarOpen()
const searchOpen = useSearchOpen()

// Same breakpoint as `USidebar`, the menu closes on navigation but the desktop sidebar stays
const isDesktop = () => window.matchMedia('(min-width: 64rem)').matches

function closeMenu() {
  if (!isDesktop()) {
    sidebarOpen.value = false
  }
}

watch([() => route.fullPath, loggedIn], closeMenu)

const items = computed(() => groups.value?.flatMap((group) => {
  return [{
    label: group.label,
    type: 'label' as const
  }, ...group.items.map(item => ({
    ...item,
    slot: 'chat' as const,
    icon: undefined,
    class: item.label === 'Untitled' ? 'text-muted' : '',
    onSelect: closeMenu
  }))]
}))

function getChatActions(item: { id: string, label: string }): DropdownMenuItem[][] {
  return [[
    {
      label: 'Rename',
      icon: 'i-lucide-pencil',
      onSelect: () => renameChat(item.id, item.label === 'Untitled' ? '' : item.label)
    }
  ], [
    {
      label: 'Delete',
      icon: 'i-lucide-trash',
      color: 'error' as const,
      onSelect: () => deleteChat(item.id)
    }
  ]]
}
</script>

<template>
  <USidebar
    v-model:open="sidebarOpen"
    collapsible="icon"
    variant="inset"
    rail
    :menu="{ title: 'Navigation' }"
    :ui="{ body: 'py-2' }"
  >
    <template #header="{ state, close }">
      <ULink
        v-if="state === 'expanded'"
        to="/"
        class="flex items-end gap-0.5 outline-primary/25 focus-visible:outline-3 rounded-md"
        @click="closeMenu"
      >
        <AppLogo class="h-8 w-auto shrink-0" />
        <span class="text-xl font-bold text-highlighted">Chat</span>
      </ULink>

      <UButton
        :icon="state === 'expanded' ? 'i-lucide-panel-left-close' : 'i-lucide-panel-left-open'"
        color="neutral"
        variant="ghost"
        aria-label="Toggle sidebar"
        :aria-expanded="sidebarOpen"
        class="ms-auto hidden lg:flex"
        @click="sidebarOpen = !sidebarOpen"
      />

      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        aria-label="Close menu"
        class="ms-auto lg:hidden"
        @click="close"
      />
    </template>

    <template #default="{ state }">
      <UNavigationMenu
        :items="[{
          label: 'New chat',
          to: '/',
          kbds: ['meta', 'o'],
          icon: 'i-lucide-circle-plus',
          onSelect: closeMenu
        }, {
          label: 'Search',
          icon: 'i-lucide-search',
          kbds: ['meta', 'k'],
          onSelect: () => {
            searchOpen = true
          }
        }]"
        :collapsed="state === 'collapsed'"
        orientation="vertical"
      >
        <template #item-trailing="{ item }">
          <div
            v-if="item.kbds?.length"
            class="flex items-center gap-px opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <UKbd
              v-for="kbd in item.kbds"
              :key="kbd"
              :value="kbd"
              size="sm"
              variant="soft"
              class="bg-accented/50"
            />
          </div>
        </template>
      </UNavigationMenu>

      <UNavigationMenu
        v-if="state === 'expanded'"
        :items="items"
        orientation="vertical"
        :ui="{
          link: 'overflow-hidden pr-7.5',
          linkTrailing: 'translate-x-full group-hover:translate-x-0 group-has-data-[state=open]:translate-x-0 transition-transform ms-0 absolute inset-e-px'
        }"
      >
        <template #chat-trailing="{ item }">
          <UDropdownMenu
            :items="getChatActions(item as { id: string, label: string })"
            :content="{ align: 'end' }"
          >
            <UButton
              as="div"
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="link"
              size="sm"
              class="rounded-[5px] hover:bg-accented/50 focus-visible:bg-accented/50 data-[state=open]:bg-accented/50"
              aria-label="Chat actions"
              tabindex="-1"
              @click.stop.prevent
            />
          </UDropdownMenu>
        </template>
      </UNavigationMenu>
    </template>

    <template #footer="{ state }">
      <UserMenu
        v-if="loggedIn"
        :collapsed="state === 'collapsed'"
      />
      <UButton
        v-else
        :label="state === 'collapsed' ? '' : 'Login with GitHub'"
        icon="i-simple-icons:github"
        color="neutral"
        variant="ghost"
        class="w-full"
        @click="openInPopup('/auth/github')"
      />
    </template>
  </USidebar>
</template>
