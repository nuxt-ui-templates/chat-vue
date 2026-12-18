import { ref } from 'vue'

// One model for both states of the sidebar: expanded on desktop, the menu on mobile
const open = ref(true)

export const useSidebarOpen = () => open
