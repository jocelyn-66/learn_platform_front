<script setup lang="ts">
import Header from '@/components/Header.vue'
import Footer from '@/components/Footer.vue'
import AiAssistantFloat from '@/components/AiAssistantFloat.vue'
</script>

<template>
  <div class="min-h-screen">
    <Header />
    <main class="container mx-auto px-4 py-6">
      <RouterView v-slot="{ Component, route }">
        <Transition name="fade-slide" mode="out-in">
          <component :is="Component" :key="route.fullPath" />
        </Transition>
      </RouterView>
    </main>
    <Footer />
    <AiAssistantFloat />
  </div>
</template>
