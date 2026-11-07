<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="page-centered" style="min-height: 100vh">
    <section class="card" style="width: min(460px, 100%); text-align: center">
      <p class="eyebrow">404</p>
      <h1>页面不存在</h1>
      <p class="muted" style="margin-top: 8px">你访问的地址可能已被移动或删除。</p>
      <div class="row" style="justify-content: center; margin-top: 18px">
        <RouterLink class="btn" to="/dashboard/overview">返回数据总览</RouterLink>
        <RouterLink class="btn btn-ghost" to="/my-usage/overview">我的用量</RouterLink>
      </div>
    </section>
  </main>
</template>
