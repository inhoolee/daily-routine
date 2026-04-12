import { MINUTES_PER_DAY, type RoutineJob, type TimeSegment } from '../types'

export function normalizeMinute(minute: number): number {
  const normalized = Math.round(minute) % MINUTES_PER_DAY
  return normalized < 0 ? normalized + MINUTES_PER_DAY : normalized
}

export function minuteToAngle(minute: number): number {
  return (normalizeMinute(minute) / MINUTES_PER_DAY) * 360
}

export function angleToMinute(angle: number): number {
  const normalizedAngle = ((angle % 360) + 360) % 360
  return Math.floor((normalizedAngle / 360) * MINUTES_PER_DAY)
}

export function snapMinute(minute: number, step = 15): number {
  const snapped = Math.round(minute / step) * step
  return normalizeMinute(snapped)
}

export function durationMinutes(startMinute: number, endMinute: number): number {
  const start = normalizeMinute(startMinute)
  const end = normalizeMinute(endMinute)
  if (start === end) {
    return MINUTES_PER_DAY
  }

  return end > start ? end - start : MINUTES_PER_DAY - start + end
}

export function normalizeJobWindow(start: number, end: number): TimeSegment {
  return {
    startMinute: normalizeMinute(start),
    endMinute: normalizeMinute(end),
  }
}

export function enforceMinimumDuration(
  startMinute: number,
  endMinute: number,
  minimum = 15,
): TimeSegment {
  const normalized = normalizeJobWindow(startMinute, endMinute)
  const duration = durationMinutes(normalized.startMinute, normalized.endMinute)

  if (duration >= minimum) {
    return normalized
  }

  return {
    startMinute: normalized.startMinute,
    endMinute: normalizeMinute(normalized.startMinute + minimum),
  }
}

export function splitWrappedJob(job: Pick<RoutineJob, 'startMinute' | 'endMinute'>): TimeSegment[] {
  const start = normalizeMinute(job.startMinute)
  const end = normalizeMinute(job.endMinute)

  if (start === end) {
    return [{ startMinute: 0, endMinute: MINUTES_PER_DAY }]
  }

  if (start < end) {
    return [{ startMinute: start, endMinute: end }]
  }

  return [
    { startMinute: start, endMinute: MINUTES_PER_DAY },
    { startMinute: 0, endMinute: end },
  ]
}

export function formatMinute(minute: number): string {
  const normalized = normalizeMinute(minute)
  const hours = Math.floor(normalized / 60)
  const mins = normalized % 60
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`
}

export function parseClockValue(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim())

  if (!match) {
    return null
  }

  const hours = Number(match[1])
  const minutes = Number(match[2])

  if (hours > 23 || minutes > 59) {
    return null
  }

  return hours * 60 + minutes
}

export function minutesToClockLabel(startMinute: number, endMinute: number): string {
  return `${formatMinute(startMinute)} - ${formatMinute(endMinute)}`
}

export function signedMinuteDelta(fromMinute: number, toMinute: number): number {
  const from = normalizeMinute(fromMinute)
  const to = normalizeMinute(toMinute)
  const raw = to - from
  const half = MINUTES_PER_DAY / 2

  if (raw > half) {
    return raw - MINUTES_PER_DAY
  }

  if (raw < -half) {
    return raw + MINUTES_PER_DAY
  }

  return raw
}

export function shiftWindow(
  startMinute: number,
  endMinute: number,
  deltaMinutes: number,
): TimeSegment {
  return {
    startMinute: normalizeMinute(startMinute + deltaMinutes),
    endMinute: normalizeMinute(endMinute + deltaMinutes),
  }
}

export function getCurrentMinuteInTimezone(timezone: string, date = new Date()): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  })

  const parts = formatter.formatToParts(date)
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0)
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0)

  return hour * 60 + minute
}
