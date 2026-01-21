<script setup lang="ts">
import { computed } from "vue"
import { RouterLink, RouterView, useRouter } from "vue-router"
import { useAuthStore } from "@/stores/auth"

const auth = useAuthStore()
const router = useRouter()

const navLinks = computed(() => {
  const role = auth.role
  const links = [{ to: "/dashboard", label: "Overview" }]

  if (role === "admin" || role === "superuser") {
    links.push({ to: "/library", label: "Library" })
    links.push({ to: "/reports", label: "Reports" })
    links.push({ to: "/admin", label: "Admin" })
  }
  if (role === "librarian") {
    links.push({ to: "/library", label: "Library" })
    links.push({ to: "/reports", label: "Reports" })
  }
  if (role === "teacher") {
    links.push({ to: "/teacher", label: "Teacher" })
  }
  if (role === "student") {
    links.push({ to: "/student", label: "Student" })
  }

  return links
})

const handleLogout = () => {
  auth.logout()
  router.push("/login")
}
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="brand">
        <div class="brand-title">Maktaba</div>
        <div class="brand-subtitle">Library suite for modern schools</div>
      </div>
      <nav v-if="auth.isAuthenticated" class="app-nav">
        <RouterLink v-for="link in navLinks" :key="link.to" :to="link.to" class="nav-link">
          {{ link.label }}
        </RouterLink>
      </nav>
      <div class="header-actions">
        <div v-if="auth.isAuthenticated" class="user-pill">
          <span class="user-name">{{ auth.user?.full_name || auth.user?.username }}</span>
          <button class="ghost-button" type="button" @click="handleLogout">Logout</button>
        </div>
        <RouterLink v-else to="/login" class="ghost-button">Sign in</RouterLink>
      </div>
    </header>

    <main class="app-main">
      <RouterView />
    </main>
  </div>
</template>
