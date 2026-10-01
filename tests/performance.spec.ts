import { test, expect, Browser } from '@playwright/test'

/**
 * Performance test - đo thời gian tải trang bằng Performance API của browser.
 *
 * Cải tiến so với bản đầu:
 *  - Chạy nhiều lần (RUNS) trên context mới (cache lạnh) rồi lấy MEDIAN,
 *    để số đo ổn định hơn so với 1 lần đo đơn lẻ.
 *  - Các test chạy tuần tự (serial) để không tranh CPU với nhau làm sai số đo.
 *
 * Lưu ý: app chạy bằng `ng serve` (dev mode) nên số đo KHÔNG đại diện cho
 * production - chỉ dùng để so sánh giữa các lần chạy / phát hiện chậm bất thường.
 */

const URL = 'http://localhost:4200/'
const RUNS = 5

// Ngưỡng (ms) áp dụng cho MEDIAN. CI chậm hơn local nên nới rộng hơn.
// Sau khi có đủ số liệu, chỉnh cho sát baseline (khoảng 1.5x median quan sát được).
const budget = process.env.CI
  ? { ttfb: 1500, domContentLoaded: 10000, load: 15000, lcp: 12000 }
  : { ttfb: 500, domContentLoaded: 5000, load: 9000, lcp: 7000 }

type Sample = { ttfb: number; domContentLoaded: number; load: number; lcp?: number }

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

async function measureOnce(browser: Browser, withLcp: boolean): Promise<Sample> {
  // Context mới = cache trống, mỗi lần đo là một lần "vào trang lần đầu"
  const context = await browser.newContext()
  const page = await context.newPage()
  try {
    await page.goto(URL, { waitUntil: 'load' })

    // loadEventEnd có thể còn = 0 ngay lúc load event vừa bắn, nên đợi nó có giá trị
    await page.waitForFunction(() => {
      const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
      return nav && nav.loadEventEnd > 0
    })

    const timing = await page.evaluate(() => {
      const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
      return {
        ttfb: Math.round(nav.responseStart - nav.startTime),
        domContentLoaded: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
        load: Math.round(nav.loadEventEnd - nav.startTime),
      }
    })

    let lcp: number | undefined
    if (withLcp) {
      lcp = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            new PerformanceObserver((list) => {
              const entries = list.getEntries()
              resolve(Math.round(entries[entries.length - 1].startTime))
            }).observe({ type: 'largest-contentful-paint', buffered: true })
          })
      )
    }

    return { ...timing, lcp }
  } finally {
    await context.close()
  }
}

test.describe('Performance - page load', () => {
  // serial: không chạy song song với test khác; timeout riêng vì mỗi test đo RUNS lần
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  test('home page load timing (median of several runs)', async ({ browser, browserName }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', 'Chỉ đo trên desktop')

    // LCP chỉ được Chromium hỗ trợ đầy đủ
    const withLcp = browserName === 'chromium'

    const samples: Sample[] = []
    for (let i = 0; i < RUNS; i++) {
      samples.push(await measureOnce(browser, withLcp))
    }

    const result = {
      ttfb: median(samples.map((s) => s.ttfb)),
      domContentLoaded: median(samples.map((s) => s.domContentLoaded)),
      load: median(samples.map((s) => s.load)),
      lcp: withLcp ? median(samples.map((s) => s.lcp as number)) : undefined,
    }

    console.log(`[${testInfo.project.name}] samples:`, samples)
    console.log(`[${testInfo.project.name}] MEDIAN (ms):`, result)

    await testInfo.attach('performance-samples', {
      body: JSON.stringify({ samples, median: result }, null, 2),
      contentType: 'application/json',
    })

    expect(result.ttfb, 'TTFB (median)').toBeLessThan(budget.ttfb)
    expect(result.domContentLoaded, 'DOMContentLoaded (median)').toBeLessThan(budget.domContentLoaded)
    expect(result.load, 'Load (median)').toBeLessThan(budget.load)
    if (result.lcp !== undefined) {
      expect(result.lcp, 'LCP (median)').toBeLessThan(budget.lcp)
    }
  })
})