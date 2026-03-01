import { expect, test } from '@playwright/test'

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
