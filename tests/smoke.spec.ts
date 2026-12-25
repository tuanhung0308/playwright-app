import { expect, test } from '@playwright/test'
import { NavigationPage } from '../page-objects/navigationPage'

test.describe('Smoke tests', () => {
  test.setTimeout(30_000)

  test('dashboard loads', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL(/\/pages\/iot-dashboard$/)
    await expect(page.getByText('Room Management', { exact: true })).toBeVisible()
  })

  test('form layouts page loads and accepts input', async ({ page }) => {
    await page.goto('/')

    const navigation = new NavigationPage(page)
    await navigation.formLayoutsPage()

    const basicForm = page.locator('nb-card').filter({ hasText: 'Basic form' })
    const emailField = basicForm.getByLabel('Email address')
    const passwordField = basicForm.getByLabel('Password')

    await expect(page).toHaveURL(/\/pages\/forms\/layouts$/)
    await expect(basicForm).toBeVisible()
    await emailField.fill('smoke@example.com')
    await passwordField.fill('SmokeTest123')

    await expect(emailField).toHaveValue('smoke@example.com')
    await expect(passwordField).toHaveValue('SmokeTest123')
  })

  test('datepicker page opens its calendar', async ({ page }) => {
    await page.goto('/')

    const navigation = new NavigationPage(page)
    await navigation.datepickerPage()

    const dateField = page.getByPlaceholder('Form Picker')
    await expect(dateField).toBeVisible()
    await dateField.click()
    await expect(page.locator('nb-calendar')).toBeVisible()
  })

  test('smart table page shows its columns and data', async ({ page }) => {
    await page.goto('/')

    const navigation = new NavigationPage(page)
    await navigation.smartTablePage()

    await expect(page).toHaveURL(/\/pages\/tables\/smart-table$/)
    await expect(page.getByRole('columnheader', { name: 'First Name' })).toBeVisible()
    await expect(page.locator('ng2-smart-table tbody tr').first()).toBeVisible()
  })
})
