import { expect, test } from '@playwright/test'
import { encodeSharedRoutine } from '../../src/lib/share'

function pointForMinute(
  minute: number,
  bounds: { x: number; y: number; width: number; height: number },
  radius = 168,
) {
  const scale = Math.min(bounds.width / 420, bounds.height / 420)
  const renderedWidth = 420 * scale
  const renderedHeight = 420 * scale
  const offsetX = bounds.x + (bounds.width - renderedWidth) / 2
  const offsetY = bounds.y + (bounds.height - renderedHeight) / 2

  const centerX = 210
  const centerY = 210
  const angle = (minute / 1440) * Math.PI * 2 - Math.PI / 2
  const viewX = centerX + radius * Math.cos(angle)
  const viewY = centerY + radius * Math.sin(angle)

  return {
    x: offsetX + (viewX / 420) * renderedWidth,
    y: offsetY + (viewY / 420) * renderedHeight,
  }
}

test('creates overlapping and midnight-crossing jobs and persists after reload', async ({
  page,
}) => {
  await page.goto('/')

  const clock = page.getByTestId('radial-clock-svg')
  const bounds = await clock.boundingBox()
  expect(bounds).not.toBeNull()

  const safeBounds = bounds as { x: number; y: number; width: number; height: number }

  const createJob = async (startMinute: number, endMinute: number, radius = 168) => {
    const start = pointForMinute(startMinute, safeBounds, radius)
    const end = pointForMinute(endMinute, safeBounds, radius)

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, { steps: 16 })
    await page.mouse.up()
  }

  await createJob(480, 720)
  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(1)
  await createJob(600, 780, 124)
  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(2)
  await createJob(1380, 60, 124)
  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(3)

  await page.reload()

  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(3)
})

test('supports touch-like mobile viewport interactions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  const clock = page.getByTestId('radial-clock-svg')
  const bounds = await clock.boundingBox()
  expect(bounds).not.toBeNull()

  const safeBounds = bounds as { x: number; y: number; width: number; height: number }
  const start = pointForMinute(0, safeBounds)
  const end = pointForMinute(180, safeBounds)

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 12 })
  await page.mouse.up()

  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(1)
})

test('copies a share URL for the current routine', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          ;(window as Window & { __copiedShareUrl?: string }).__copiedShareUrl = text
        },
      },
    })

    Object.defineProperty(window.navigator, 'share', {
      configurable: true,
      value: undefined,
    })
  })

  await page.goto('/')

  const clock = page.getByTestId('radial-clock-svg')
  const bounds = await clock.boundingBox()
  expect(bounds).not.toBeNull()

  const safeBounds = bounds as { x: number; y: number; width: number; height: number }
  const start = pointForMinute(0, safeBounds)
  const end = pointForMinute(360, safeBounds)

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 12 })
  await page.mouse.up()

  await page.getByRole('button', { name: 'Share Link' }).click()
  await expect(page.getByText('Share link copied.')).toBeVisible()

  const copiedUrl = await page.evaluate(
    () => (window as Window & { __copiedShareUrl?: string }).__copiedShareUrl,
  )

  expect(copiedUrl).toContain('#r=')
})

test('loads jobs from a shared URL hash', async ({ page }) => {
  const encoded = encodeSharedRoutine({
    timezone: 'Asia/Seoul',
    jobs: [
      {
        id: 'share-1',
        title: 'Sleep',
        color: '#ff0000',
        startMinute: 1380,
        endMinute: 60,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
      {
        id: 'share-2',
        title: 'Focus',
        color: '#0088ff',
        startMinute: 540,
        endMinute: 720,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
    ],
    ui: {
      selectedJobId: null,
    },
  })

  await page.goto(`/#r=${encoded}`)

  await expect(page.locator('input[aria-label="Job title"]')).toHaveCount(2)
  await expect(page.locator('input[aria-label="Job title"][value="Sleep"]')).toBeVisible()
  await expect(page.locator('input[aria-label="Job title"][value="Focus"]')).toBeVisible()
})

test('persists edits after importing from a shared URL', async ({ page }) => {
  const encoded = encodeSharedRoutine({
    timezone: 'Asia/Seoul',
    jobs: [
      {
        id: 'share-1',
        title: 'Shared Routine',
        color: '#ff0000',
        startMinute: 480,
        endMinute: 720,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
    ],
    ui: {
      selectedJobId: null,
    },
  })

  await page.goto(`/#r=${encoded}`)

  const titleInput = page.getByLabel('Job title')
  await titleInput.fill('Edited Routine')

  await page.reload()

  await expect(page.locator('input[aria-label="Job title"][value="Edited Routine"]')).toBeVisible()
})

test('keeps midnight-crossing jobs intact through shared URLs', async ({ page }) => {
  const encoded = encodeSharedRoutine({
    timezone: 'Asia/Seoul',
    jobs: [
      {
        id: 'share-1',
        title: 'Night Shift',
        color: '#ff0000',
        startMinute: 1380,
        endMinute: 90,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
    ],
    ui: {
      selectedJobId: null,
    },
  })

  await page.goto(`/#r=${encoded}`)

  await expect(page.getByText('23:00 - 01:30')).toBeVisible()
  await expect(page.locator('path.radial-clock__arc')).toHaveCount(2)
})
