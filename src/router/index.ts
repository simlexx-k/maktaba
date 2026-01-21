import { createRouter, createWebHistory } from "vue-router"
import LoginView from "@/views/LoginView.vue"
import DashboardView from "@/views/DashboardView.vue"
import AdminView from "@/views/AdminView.vue"
import TeacherView from "@/views/TeacherView.vue"
import StudentView from "@/views/StudentView.vue"
import LibraryView from "@/views/LibraryView.vue"
import ReportsView from "@/views/ReportsView.vue"
import UnauthorizedView from "@/views/UnauthorizedView.vue"
import NotFoundView from "@/views/NotFoundView.vue"
import { useAuthStore } from "@/stores/auth"

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/dashboard" },
    { path: "/login", name: "login", component: LoginView, meta: { public: true } },
    { path: "/dashboard", name: "dashboard", component: DashboardView },
    { path: "/library", name: "library", component: LibraryView, meta: { roles: ["admin", "superuser", "librarian"] } },
    { path: "/reports", name: "reports", component: ReportsView, meta: { roles: ["admin", "superuser", "librarian"] } },
    { path: "/admin", name: "admin", component: AdminView, meta: { roles: ["admin", "superuser"] } },
    { path: "/teacher", name: "teacher", component: TeacherView, meta: { roles: ["teacher"] } },
    { path: "/student", name: "student", component: StudentView, meta: { roles: ["student"] } },
    { path: "/unauthorized", name: "unauthorized", component: UnauthorizedView, meta: { public: true } },
    { path: "/:pathMatch(.*)*", name: "not-found", component: NotFoundView, meta: { public: true } },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (!auth.hydrated) auth.hydrate()

  if (to.name === "login" && auth.isAuthenticated) {
    return { name: "dashboard" }
  }
  if (to.meta.public) return true
  if (!auth.isAuthenticated) {
    return { name: "login", query: { redirect: to.fullPath } }
  }

  const roles = to.meta.roles as string[] | undefined
  if (roles && auth.role && !roles.includes(auth.role)) {
    return { name: "unauthorized" }
  }

  return true
})

export default router
