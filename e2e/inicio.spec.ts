import { expect, test } from '@playwright/test'

test('la página inicial llega a Supabase', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ato' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Conectado a Supabase')
})
