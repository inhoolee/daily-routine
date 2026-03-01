import type { RoutineJob, TimeSegment } from '../types'
import { splitWrappedJob } from './timeMath'

function intersects(a: TimeSegment, b: TimeSegment): boolean {
  return a.startMinute < b.endMinute && b.startMinute < a.endMinute
}

interface LaneState {
  segments: TimeSegment[]
}

export interface JobLaneAssignment {
  laneByJobId: Record<string, number>
  laneCount: number
}

export function assignLanes(jobs: RoutineJob[]): JobLaneAssignment {
  const sortedJobs = [...jobs].sort((a, b) => {
    if (a.startMinute !== b.startMinute) {
      return a.startMinute - b.startMinute
    }

    return a.id.localeCompare(b.id)
  })

  const lanes: LaneState[] = []
  const laneByJobId: Record<string, number> = {}

  for (const job of sortedJobs) {
    const segments = splitWrappedJob(job)
    let assignedLane = -1

    for (let laneIndex = 0; laneIndex < lanes.length; laneIndex += 1) {
      const hasOverlap = segments.some((segment) =>
        lanes[laneIndex].segments.some((existing) => intersects(segment, existing)),
      )

      if (!hasOverlap) {
        assignedLane = laneIndex
        break
      }
    }

    if (assignedLane === -1) {
      lanes.push({ segments: [] })
      assignedLane = lanes.length - 1
    }

    lanes[assignedLane].segments.push(...segments)
    laneByJobId[job.id] = assignedLane
  }

  return {
    laneByJobId,
    laneCount: Math.max(lanes.length, 1),
  }
}
