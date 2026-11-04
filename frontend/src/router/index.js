import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import CreateBillView from '../views/CreateBillView.vue'
import BillWorkspaceView from '../views/BillWorkspaceView.vue'
import JoinBillView from '../views/JoinBillView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/create', name: 'create-bill', component: CreateBillView },
    { path: '/join/:shareCode?', name: 'join-bill', component: JoinBillView },
    { path: '/bill/:shareCode/:section(items|tax|claim|split|overview)?', name: 'bill', component: BillWorkspaceView },
    { path: '/demo/:section(items|tax|claim|split|overview)?', name: 'demo', component: BillWorkspaceView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  const titles = { home: 'SplitBite — Split the bill, not the friendship.', 'create-bill': 'Create a bill — SplitBite', 'join-bill': 'Join a bill — SplitBite' }
  document.title = titles[to.name] || `${({ items: 'Receipt items', tax: 'Tax & Tip', claim: 'Choose your items', split: 'My split', overview: 'Overview' })[to.params.section || 'items']} — SplitBite`
})
export default router
