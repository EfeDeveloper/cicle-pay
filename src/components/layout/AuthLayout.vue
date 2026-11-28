<script setup lang="ts">
import { RouterView } from 'vue-router'
import AuthBrandPanel from '@/components/auth/AuthBrandPanel.vue'
</script>

<template>
  <div class="relative bg-background min-h-dvh overflow-hidden">
    <div class="lg:grid lg:grid-cols-2 min-h-dvh">
      <AuthBrandPanel />

      <div class="z-10 relative flex flex-col justify-center mx-auto px-4 py-10 w-full max-w-md min-h-dvh">
        <AuthBrandPanel class="lg:hidden mb-8" compact />
        <RouterView />
      </div>
    </div>
  </div>
</template>
