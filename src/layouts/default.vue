<script setup lang="ts">
import { watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useChats } from '../composables/useChats'
import { useUserSession } from '../composables/useUserSession'
import { useSearchOpen } from '../composables/useSearchOpen'
import AppSidebar from '../components/AppSidebar.vue'
import AppSearch from '../components/AppSearch.vue'

const router = useRouter()
const route = useRoute()
const { loggedIn, fetchSession } = useUserSession()
const { fetchChats } = useChats()

await fetchSession()
await fetchChats()

const searchOpen = useSearchOpen()

watch(loggedIn, () => {
  fetchChats()
})

defineShortcuts({
  meta_o: () => {
    router.push('/')
  },
  meta_k: {
    usingInput: true,
    handler: () => {
      searchOpen.value = !searchOpen.value
    }
  }
})
</script>

<template>
  <div class="flex h-svh overflow-hidden">
    <AppSidebar />

    <div class="flex-1 flex m-4 lg:ms-0 rounded-lg ring ring-default bg-default/75 shadow-sm min-w-0 overflow-hidden">
      <RouterView :key="route.path" />
    </div>

    <AppSearch />
  </div>
</template>
