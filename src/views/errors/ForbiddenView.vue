<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="error-page">
    <section class="card error-card">
      <p class="eyebrow">403 · FORBIDDEN</p>
      <h1>无权访问</h1>
      <p class="card-hint">当前登录身份没有访问该页面的权限。</p>
      <div class="error-actions">
        <RouterLink class="btn" to="/dashboard/overview">返回数据总览</RouterLink>
        <RouterLink class="btn btn-ghost" to="/login">切换账号</RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.error-page {
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 32px 20px;
  background: var(--canvas);
}
.error-card {
  width: min(460px, 100%);
  padding: 34px 28px 30px;
  text-align: center;
}
.error-card .eyebrow {
  margin: 0 0 8px;
  color: var(--dim2);
}
.error-card h1 {
  margin: 0;
  font-size: 24px;
  letter-spacing: -0.01em;
}
.error-card .card-hint {
  max-width: 36ch;
  margin: 8px auto 0;
}
.error-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 22px;
}
.error-actions .btn {
  justify-content: center;
  min-width: 120px;
}
</style>
