<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="page-centered" style="min-height: 100vh">
    <section class="card" style="width: min(460px, 100%); text-align: center">
      <p class="eyebrow">403</p>
      <h1>无权访问</h1>
      <p class="muted" style="margin-top: 8px">当前登录身份没有访问该页面的权限。</p>
      <div class="row" style="justify-content: center; margin-top: 18px">
        <RouterLink class="btn" to="/dashboard/overview">返回数据总览</RouterLink>
        <RouterLink class="btn btn-ghost" to="/login">切换账号</RouterLink>
      </div>
    </section>
  </main>
</template>
