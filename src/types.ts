export type JobId = string

export interface RoutineJob {
  id: JobId
  title: string
  color: string
  startMinute: number
  endMinute: number
  createdAt: string
  updatedAt: string
}

export interface RoutineState {
  timezone: string
  jobs: RoutineJob[]
  ui: {
    selectedJobId: JobId | null
  }
}

export interface PersistedRoutineV1 {
  version: 1
  state: RoutineState
}

export interface SharedRoutineJob {
  title: string
  color: string
  startMinute: number
  endMinute: number
}

export interface SharedRoutineV1 {
  version: 1
  timezone: string
  jobs: SharedRoutineJob[]
}

export interface TimeSegment {
  startMinute: number
  endMinute: number
}

export const MINUTES_PER_DAY = 24 * 60
