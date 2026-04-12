import LZString from 'lz-string'
import { normalizeMinute } from './timeMath'
import type { RoutineState, SharedRoutineJob, SharedRoutineV1 } from '../types'

const { compressToEncodedURIComponent, decompressFromEncodedURIComponent } = LZString

function toSharedJob(job: SharedRoutineJob): SharedRoutineJob {
  return {
    title: typeof job.title === 'string' ? job.title : 'New Job',
    color: typeof job.color === 'string' ? job.color : '#D1495B',
    startMinute:
      typeof job.startMinute === 'number' ? normalizeMinute(job.startMinute) : normalizeMinute(0),
    endMinute:
      typeof job.endMinute === 'number' ? normalizeMinute(job.endMinute) : normalizeMinute(15),
  }
}

function toSharedRoutine(state: RoutineState): SharedRoutineV1 {
  return {
    version: 1,
    timezone: state.timezone,
    jobs: state.jobs.map((job) =>
      toSharedJob({
        title: job.title,
        color: job.color,
        startMinute: job.startMinute,
        endMinute: job.endMinute,
      }),
    ),
  }
}

export function encodeSharedRoutine(state: RoutineState): string {
  return compressToEncodedURIComponent(JSON.stringify(toSharedRoutine(state)))
}

export function decodeSharedRoutine(encoded: string): SharedRoutineV1 | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded)

    if (!json) {
      return null
    }

    const parsed = JSON.parse(json) as Partial<SharedRoutineV1>

    if (parsed.version !== 1 || !Array.isArray(parsed.jobs)) {
      return null
    }

    return {
      version: 1,
      timezone: typeof parsed.timezone === 'string' && parsed.timezone ? parsed.timezone : 'UTC',
      jobs: parsed.jobs.map((job) => toSharedJob(job as SharedRoutineJob)),
    }
  } catch {
    return null
  }
}

export function buildShareUrl(state: RoutineState, location: Location): string {
  const base = `${location.origin}${location.pathname}${location.search}`
  return `${base}#r=${encodeSharedRoutine(state)}`
}
