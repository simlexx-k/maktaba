<script setup lang="ts">
import { ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/stores/auth"

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const username = ref("")
const password = ref("")
const errorMessage = ref("")

const handleSubmit = async () => {
  errorMessage.value = ""
  if (!username.value || !password.value) {
    errorMessage.value = "Enter your username and password."
    return
  }

  try {
    const ok = await auth.login(username.value, password.value)
    if (ok) {
      const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/dashboard"
      router.replace(redirect)
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Login failed."
  }
}
</script>

<template>
  <section class="page">
    <div>
      <div class="tag">Auth Portal</div>
      <h1 class="page-title">Welcome to Maktaba</h1>
      <p class="page-subtitle">
        Sign in with your school credentials to access role-based library workflows.
      </p>
    </div>

    <div class="card form-card">
      <form class="card-grid" @submit.prevent="handleSubmit">
        <div class="form-field">
          <label class="label" for="username">Username or Email</label>
          <input id="username" v-model="username" class="input" placeholder="staff@school.ac.ke" />
        </div>
        <div class="form-field">
          <label class="label" for="password">Password</label>
          <input
            id="password"
            v-model="password"
            type="password"
            class="input"
            placeholder="••••••••"
          />
        </div>
        <div v-if="errorMessage" class="muted">{{ errorMessage }}</div>
        <button class="primary-button" type="submit" :disabled="auth.loading">
          {{ auth.loading ? "Signing in..." : "Sign in" }}
        </button>
        <p class="muted">Need access? Contact your library administrator.</p>
      </form>
    </div>
  </section>
</template>
