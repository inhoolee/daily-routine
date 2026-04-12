import { encodeSharedRoutine } from '../lib/share'
import { loadInitialRoutineSnapshot, routineReducer } from './useRoutineStore'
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
  beforeEach(() => {
    window.localStorage.clear()
    window.history.replaceState(null, '', '/')
  })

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

  it('prefers a shared URL over local storage when loading the initial snapshot', () => {
    window.localStorage.setItem(
      'daily-routine.v1',
      JSON.stringify({
        version: 1,
        state: {
          timezone: 'UTC',
          jobs: [
            {
              id: 'local-job',
              title: 'Local Job',
              color: '#000000',
              startMinute: 60,
              endMinute: 120,
              createdAt: '2026-04-12T00:00:00.000Z',
              updatedAt: '2026-04-12T00:00:00.000Z',
            },
          ],
          ui: {
            selectedJobId: 'local-job',
          },
        },
      }),
    )

    const encoded = encodeSharedRoutine({
      timezone: 'Asia/Seoul',
      jobs: [
        {
          id: 'ignored-job-id',
          title: 'Shared Job',
          color: '#ff0000',
          startMinute: 180,
          endMinute: 240,
          createdAt: '2026-04-12T00:00:00.000Z',
          updatedAt: '2026-04-12T00:00:00.000Z',
        },
      ],
      ui: {
        selectedJobId: null,
      },
    })

    window.history.replaceState(null, '', `/#r=${encoded}`)

    const snapshot = loadInitialRoutineSnapshot()

    expect(snapshot.source).toBe('share')
    expect(snapshot.state.timezone).toBe('Asia/Seoul')
    expect(snapshot.state.jobs[0].title).toBe('Shared Job')
    expect(snapshot.state.jobs[0].id).not.toBe('ignored-job-id')
    expect(snapshot.state.ui.selectedJobId).toBe(snapshot.state.jobs[0].id)
  })

  it('falls back when a shared URL payload is invalid', () => {
    window.history.replaceState(null, '', '/#r=invalid')

    const snapshot = loadInitialRoutineSnapshot()

    expect(snapshot.source).toBe('default')
    expect(snapshot.shareError).toBe(true)
    expect(snapshot.state.jobs).toEqual([])
  })
})
