<script setup lang="ts">
import { RouterView } from 'vue-router'
import { Toaster } from 'vue-sonner'
import ChatBubble from '@/components/chat/ChatBubble.vue'
import 'vue-sonner/style.css'
</script>

<template>
  <RouterView />
  <ChatBubble />
  <Toaster position="top-right" richColors />
</template>

<style>
</style>
