<script setup lang="ts">
import { computed } from "vue"
import { useAuthStore } from "@/stores/auth"

const auth = useAuthStore()

const greeting = computed(() => {
  const name = auth.user?.full_name || auth.user?.username || "Reader"
  return `Welcome back, ${name}`
})
</script>

<template>
  <section class="page">
    <div>
      <div class="tag">Dashboard</div>
      <h1 class="page-title">{{ greeting }}</h1>
      <p class="page-subtitle">
        Your Maktaba workspace aligns with your role: {{ auth.role || "guest" }}.
      </p>
    </div>

    <div class="card card-grid cols-3">
      <div>
        <div class="label">Library Inventory</div>
        <p class="muted">Track collections, issues, and returns in real time.</p>
      </div>
      <div>
        <div class="label">Reading Rooms</div>
        <p class="muted">Coordinate seating, reservations, and usage trends.</p>
      </div>
      <div>
        <div class="label">Student Access</div>
        <p class="muted">Manage borrowing policies and student permissions.</p>
      </div>
    </div>

    <div class="card card-grid">
      <div class="label">Next steps</div>
      <ul class="muted">
        <li v-if="auth.role === 'admin' || auth.role === 'superuser'">Review admin policies under the Admin workspace.</li>
        <li v-else-if="auth.role === 'teacher'">Open the Teacher workspace to manage class reading lists.</li>
        <li v-else-if="auth.role === 'student'">Visit the Student workspace to browse available titles.</li>
        <li v-else>Ask your administrator to assign you a role for full access.</li>
      </ul>
    </div>
  </section>
</template>
