import { assignLanes } from './lanes'
import type { RoutineJob } from '../types'

function createJob(id: string, startMinute: number, endMinute: number): RoutineJob {
  const timestamp = '2026-03-01T00:00:00.000Z'
  return {
    id,
    title: id,
    color: '#000000',
    startMinute,
    endMinute,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

describe('assignLanes', () => {
  it('uses one lane for non-overlapping jobs', () => {
    const jobs = [
      createJob('a', 60, 120),
      createJob('b', 180, 240),
      createJob('c', 300, 360),
    ]

    const result = assignLanes(jobs)

    expect(result.laneCount).toBe(1)
    expect(result.laneByJobId.a).toBe(0)
    expect(result.laneByJobId.b).toBe(0)
    expect(result.laneByJobId.c).toBe(0)
  })

  it('creates separate lanes for overlaps', () => {
    const jobs = [createJob('a', 60, 240), createJob('b', 120, 180)]

    const result = assignLanes(jobs)

    expect(result.laneCount).toBe(2)
    expect(result.laneByJobId.a).toBe(0)
    expect(result.laneByJobId.b).toBe(1)
  })

  it('handles wrapped jobs overlapping midnight', () => {
    const jobs = [createJob('a', 1380, 60), createJob('b', 30, 90), createJob('c', 420, 480)]

    const result = assignLanes(jobs)

    expect(result.laneByJobId.a).not.toBe(result.laneByJobId.b)
    expect(result.laneByJobId.b).toBe(result.laneByJobId.c)
    expect(result.laneCount).toBe(2)
  })
})
