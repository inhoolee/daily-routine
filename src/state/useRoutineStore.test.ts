import { routineReducer } from './useRoutineStore'
import type { RoutineState } from '../types'

function createBaseState(): RoutineState {
  return {
    timezone: 'UTC',
    jobs: [
      {
        id: 'job-1',
        title: 'Focus',
        color: '#111111',
        startMinute: 60,
        endMinute: 120,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    ui: {
      selectedJobId: 'job-1',
    },
  }
}

describe('routineReducer', () => {
  it('adds a job and selects it', () => {
    const state = createBaseState()

    const next = routineReducer(state, {
      type: 'ADD_JOB',
      payload: {
        id: 'job-2',
        startMinute: 180,
        endMinute: 240,
        timestamp: '2026-03-01T01:00:00.000Z',
      },
    })

    expect(next.jobs).toHaveLength(2)
    expect(next.jobs[1].id).toBe('job-2')
    expect(next.jobs[1].title).toBe('New Job')
    expect(next.ui.selectedJobId).toBe('job-2')
    expect(state.jobs).toHaveLength(1)
  })

  it('updates job time immutably', () => {
    const state = createBaseState()

    const next = routineReducer(state, {
      type: 'UPDATE_JOB_TIME',
      payload: {
        id: 'job-1',
        startMinute: 90,
        endMinute: 150,
        timestamp: '2026-03-01T01:00:00.000Z',
      },
    })

    expect(next.jobs[0].startMinute).toBe(90)
    expect(next.jobs[0].endMinute).toBe(150)
    expect(state.jobs[0].startMinute).toBe(60)
  })

  it('moves a job by delta', () => {
    const state = createBaseState()

    const next = routineReducer(state, {
      type: 'MOVE_JOB',
      payload: {
        id: 'job-1',
        deltaMinutes: 30,
        timestamp: '2026-03-01T01:00:00.000Z',
      },
    })

    expect(next.jobs[0].startMinute).toBe(90)
    expect(next.jobs[0].endMinute).toBe(150)
  })

  it('deletes selected job and clears selection', () => {
    const state = createBaseState()

    const next = routineReducer(state, {
      type: 'DELETE_JOB',
      payload: {
        id: 'job-1',
      },
    })

    expect(next.jobs).toEqual([])
    expect(next.ui.selectedJobId).toBeNull()
  })

  it('sets timezone', () => {
    const state = createBaseState()

    const next = routineReducer(state, {
      type: 'SET_TIMEZONE',
      payload: { timezone: 'Asia/Seoul' },
    })

    expect(next.timezone).toBe('Asia/Seoul')
    expect(state.timezone).toBe('UTC')
  })
})
