import { test } from '@playwright/test'
import { chromium } from '@playwright/test'
import { playAudit } from 'playwright-lighthouse'

const PORT = 9222
const URL = 'http://localhost:4200/'

test.describe('Lighthouse audit', () => {
  test('home page - accessibility, best practices, SEO, performance (dev mode)', async () => {
    const browser = await chromium.launch({
      args: [`--remote-debugging-port=${PORT}`],
    })
    const page = await browser.newPage()

    try {
      await page.goto(URL, { waitUntil: 'load' })

      await playAudit({
        page,
        port: PORT,
        thresholds: {
          // Performance thấp vì dev mode chưa tối ưu - chỉ đặt để bắt regression rõ rệt
          performance: 30,
          accessibility: 80,
          'best-practices': 70,
          seo: 60,
          // pwa: không áp dụng, app demo này không cấu hình PWA
        },
        reports: {
          formats: { html: true },
          directory: 'lighthouse-report',
          name: `lighthouse-home-${Date.now()}`,
        },
      })
    } finally {
      await browser.close()
    }
  })
})