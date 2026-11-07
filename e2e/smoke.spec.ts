import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  // mock 默认已登录；先置为匿名，走一遍真实登录流程。
  await page.addInitScript(() => sessionStorage.setItem('cc_mock_anon', '1'))
})

test('登录后进入数据看板并可切换工作区', async ({ page }) => {
  await page.goto('/dashboard/overview')
  await expect(page).toHaveURL(/\/login/)

  await page.getByPlaceholder('请输入口令').fill('demo')
  await page.getByRole('button', { name: '登录' }).click()

  await expect(page.getByRole('heading', { name: '数据看板' })).toBeVisible()
  await expect(page.getByText('今日用量')).toBeVisible()

  await page.getByRole('link', { name: '错误记录' }).click()
  await expect(page).toHaveURL(/\/dashboard\/errors/)
  await expect(page.getByText('错误记录').first()).toBeVisible()
})

test('成员页用 Key 打开概览、签到与热力图', async ({ page }) => {
  await page.goto('/my-usage/overview?key=cf0b2ff0ac004d58891d10f708bd3831.wxNI0u09Wihdefl4')

  await expect(page.getByText('今日用量', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: '活跃热力图' })).toBeVisible()

  await page.getByRole('link', { name: '排行榜' }).click()
  await expect(page).toHaveURL(/\/my-usage\/leaderboard/)
  await expect(page.getByRole('heading', { name: '排行榜' })).toBeVisible()
})
