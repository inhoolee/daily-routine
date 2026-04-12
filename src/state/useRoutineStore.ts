import { useEffect, useMemo, useReducer } from 'react'
import {
  MINUTES_PER_DAY,
  type JobId,
  type PersistedRoutineV1,
  type RoutineJob,
  type RoutineState,
  type SharedRoutineV1,
} from '../types'
import { decodeSharedRoutine } from '../lib/share'
import { normalizeMinute, shiftWindow } from '../lib/timeMath'

const STORAGE_KEY = 'daily-routine.v1'

const JOB_COLORS = [
  '#D1495B',
  '#EDA049',
  '#F4E285',
  '#4E8098',
  '#4CAF50',
  '#7A5195',
  '#2E8BC0',
  '#EF6F6C',
]

function getDefaultTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

function createDefaultState(): RoutineState {
  return {
    timezone: getDefaultTimezone(),
    jobs: [],
    ui: {
      selectedJobId: null,
    },
  }
}

export interface InitialRoutineSnapshot {
  state: RoutineState
  source: 'share' | 'local' | 'default'
  shareError?: boolean
}

export type RoutineAction =
  | {
      type: 'ADD_JOB'
      payload: {
        startMinute: number
        endMinute: number
        title?: string
        color?: string
        id?: string
        timestamp?: string
      }
    }
  | {
      type: 'UPDATE_JOB_TIME'
      payload: {
        id: JobId
        startMinute: number
        endMinute: number
        timestamp?: string
      }
    }
  | {
      type: 'UPDATE_JOB_META'
      payload: {
        id: JobId
        title?: string
        color?: string
        timestamp?: string
      }
    }
  | {
      type: 'MOVE_JOB'
      payload: {
        id: JobId
        deltaMinutes: number
        timestamp?: string
      }
    }
  | {
      type: 'DELETE_JOB'
      payload: {
        id: JobId
      }
    }
  | {
      type: 'SET_TIMEZONE'
      payload: {
        timezone: string
      }
    }
  | {
      type: 'SET_SELECTED_JOB'
      payload: {
        id: JobId | null
      }
    }
  | {
      type: 'HYDRATE_STATE'
      payload: {
        state: RoutineState
      }
    }

function nextColor(currentJobs: RoutineJob[]): string {
  return JOB_COLORS[currentJobs.length % JOB_COLORS.length]
}

function createJobId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `job-${Math.random().toString(36).slice(2, 10)}`
}

function createHydratedSharedState(sharedState: SharedRoutineV1): RoutineState {
  const timestamp = new Date().toISOString()
  const jobs = sharedState.jobs.map((job) => ({
    id: createJobId(),
    title: job.title,
    color: job.color,
    startMinute: normalizeMinute(job.startMinute),
    endMinute: normalizeMinute(job.endMinute),
    createdAt: timestamp,
    updatedAt: timestamp,
  }))

  return {
    timezone: sharedState.timezone || getDefaultTimezone(),
    jobs,
    ui: {
      selectedJobId: jobs[0]?.id ?? null,
    },
  }
}

export function routineReducer(state: RoutineState, action: RoutineAction): RoutineState {
  switch (action.type) {
    case 'ADD_JOB': {
      const timestamp = action.payload.timestamp ?? new Date().toISOString()
      const newJob: RoutineJob = {
        id: action.payload.id ?? createJobId(),
        title: action.payload.title?.trim() || 'New Job',
        color: action.payload.color ?? nextColor(state.jobs),
        startMinute: normalizeMinute(action.payload.startMinute),
        endMinute: normalizeMinute(action.payload.endMinute),
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      return {
        ...state,
        jobs: [...state.jobs, newJob],
        ui: {
          ...state.ui,
          selectedJobId: newJob.id,
        },
      }
    }

    case 'UPDATE_JOB_TIME': {
      return {
        ...state,
        jobs: state.jobs.map((job) =>
          job.id === action.payload.id
            ? {
                ...job,
                startMinute: normalizeMinute(action.payload.startMinute),
                endMinute: normalizeMinute(action.payload.endMinute),
                updatedAt: action.payload.timestamp ?? new Date().toISOString(),
              }
            : job,
        ),
      }
    }

    case 'UPDATE_JOB_META': {
      return {
        ...state,
        jobs: state.jobs.map((job) => {
          if (job.id !== action.payload.id) {
            return job
          }

          return {
            ...job,
            title: action.payload.title === undefined ? job.title : action.payload.title,
            color: action.payload.color === undefined ? job.color : action.payload.color,
            updatedAt: action.payload.timestamp ?? new Date().toISOString(),
          }
        }),
      }
    }

    case 'MOVE_JOB': {
      return {
        ...state,
        jobs: state.jobs.map((job) => {
          if (job.id !== action.payload.id) {
            return job
          }

          const shifted = shiftWindow(job.startMinute, job.endMinute, action.payload.deltaMinutes)
          return {
            ...job,
            ...shifted,
            updatedAt: action.payload.timestamp ?? new Date().toISOString(),
          }
        }),
      }
    }

    case 'DELETE_JOB': {
      const remainingJobs = state.jobs.filter((job) => job.id !== action.payload.id)
      return {
        ...state,
        jobs: remainingJobs,
        ui: {
          ...state.ui,
          selectedJobId:
            state.ui.selectedJobId === action.payload.id ? null : state.ui.selectedJobId,
        },
      }
    }

    case 'SET_TIMEZONE': {
      return {
        ...state,
        timezone: action.payload.timezone,
      }
    }

    case 'SET_SELECTED_JOB': {
      return {
        ...state,
        ui: {
          ...state.ui,
          selectedJobId: action.payload.id,
        },
      }
    }

    case 'HYDRATE_STATE': {
      return {
        ...action.payload.state,
        jobs: action.payload.state.jobs.map((job) => ({
          ...job,
          startMinute: normalizeMinute(job.startMinute),
          endMinute: normalizeMinute(job.endMinute),
        })),
      }
    }

    default:
      return state
  }
}

function parsePersistedState(raw: string | null): RoutineState | null {
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw) as PersistedRoutineV1

    if (parsed.version !== 1 || !parsed.state || !Array.isArray(parsed.state.jobs)) {
      return null
    }

    return {
      timezone: parsed.state.timezone || getDefaultTimezone(),
      jobs: parsed.state.jobs
        .filter((job) => job && typeof job.id === 'string')
        .map((job) => ({
          id: job.id,
          title: typeof job.title === 'string' ? job.title : 'New Job',
          color: typeof job.color === 'string' ? job.color : JOB_COLORS[0],
          startMinute:
            typeof job.startMinute === 'number' ? normalizeMinute(job.startMinute) : 0,
          endMinute:
            typeof job.endMinute === 'number'
              ? normalizeMinute(job.endMinute)
              : normalizeMinute(15),
          createdAt:
            typeof job.createdAt === 'string' ? job.createdAt : new Date().toISOString(),
          updatedAt:
            typeof job.updatedAt === 'string' ? job.updatedAt : new Date().toISOString(),
        })),
      ui: {
        selectedJobId:
          typeof parsed.state.ui?.selectedJobId === 'string'
            ? parsed.state.ui.selectedJobId
            : null,
      },
    }
  } catch {
    return null
  }
}

export function loadInitialRoutineState(): RoutineState {
  return loadInitialRoutineSnapshot().state
}

function getSharedStateFromLocation(location: Location): {
  sharedState: SharedRoutineV1 | null
  shareError: boolean
} {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash
  const params = new URLSearchParams(hash)
  const encoded = params.get('r')

  if (!encoded) {
    return {
      sharedState: null,
      shareError: false,
    }
  }

  const sharedState = decodeSharedRoutine(encoded)

  return {
    sharedState,
    shareError: sharedState === null,
  }
}

export function loadInitialRoutineSnapshot(): InitialRoutineSnapshot {
  if (typeof window === 'undefined') {
    return {
      state: createDefaultState(),
      source: 'default',
    }
  }

  const { sharedState, shareError } = getSharedStateFromLocation(window.location)

  if (sharedState) {
    return {
      state: createHydratedSharedState(sharedState),
      source: 'share',
    }
  }

  const persisted = parsePersistedState(window.localStorage.getItem(STORAGE_KEY))

  if (persisted) {
    return {
      state: persisted,
      source: 'local',
      ...(shareError ? { shareError: true } : {}),
    }
  }

  return {
    state: createDefaultState(),
    source: 'default',
    ...(shareError ? { shareError: true } : {}),
  }
}

function serializeState(state: RoutineState): PersistedRoutineV1 {
  return {
    version: 1,
    state,
  }
}

export function useRoutineStore() {
  const snapshot = useMemo(() => loadInitialRoutineSnapshot(), [])
  const [state, dispatch] = useReducer(routineReducer, snapshot.state)

  useEffect(() => {
    if (snapshot.source !== 'share') {
      return
    }

    const nextUrl = `${window.location.pathname}${window.location.search}`
    window.history.replaceState(window.history.state, '', nextUrl)
  }, [snapshot.source])

  useEffect(() => {
    const payload = serializeState(state)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  }, [state])

  const api = useMemo(
    () => ({
      addJob(startMinute: number, endMinute: number) {
        dispatch({
          type: 'ADD_JOB',
          payload: {
            startMinute,
            endMinute,
          },
        })
      },
      updateJobTime(id: JobId, startMinute: number, endMinute: number) {
        dispatch({
          type: 'UPDATE_JOB_TIME',
          payload: {
            id,
            startMinute,
            endMinute,
          },
        })
      },
      updateJobMeta(id: JobId, payload: { title?: string; color?: string }) {
        dispatch({
          type: 'UPDATE_JOB_META',
          payload: {
            id,
            ...payload,
          },
        })
      },
      moveJob(id: JobId, deltaMinutes: number) {
        const normalizedDelta = ((deltaMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
        const shortestDelta =
          normalizedDelta > MINUTES_PER_DAY / 2
            ? normalizedDelta - MINUTES_PER_DAY
            : normalizedDelta

        dispatch({
          type: 'MOVE_JOB',
          payload: {
            id,
            deltaMinutes: shortestDelta,
          },
        })
      },
      deleteJob(id: JobId) {
        dispatch({
          type: 'DELETE_JOB',
          payload: { id },
        })
      },
      setTimezone(timezone: string) {
        dispatch({
          type: 'SET_TIMEZONE',
          payload: {
            timezone,
          },
        })
      },
      setSelectedJob(id: JobId | null) {
        dispatch({
          type: 'SET_SELECTED_JOB',
          payload: {
            id,
          },
        })
      },
    }),
    [],
  )

  return {
    state,
    dispatch,
    initialSource: snapshot.source,
    shareError: snapshot.shareError ?? false,
    ...api,
  }
}

export const routineStorageKey = STORAGE_KEY
