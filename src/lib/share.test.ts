import { buildShareUrl, decodeSharedRoutine, encodeSharedRoutine } from './share'
import type { RoutineState } from '../types'

function createState(overrides?: Partial<RoutineState>): RoutineState {
  return {
    timezone: 'Asia/Seoul',
    jobs: [
      {
        id: 'job-1',
        title: 'Sleep',
        color: '#111111',
        startMinute: 1380,
        endMinute: 60,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
      {
        id: 'job-2',
        title: '아침 준비',
        color: '#ff8800',
        startMinute: 420,
        endMinute: 480,
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
    ],
    ui: {
      selectedJobId: 'job-1',
    },
    ...overrides,
  }
}

describe('share helpers', () => {
  it('roundtrips share payloads including wrapped jobs and unicode titles', () => {
    const encoded = encodeSharedRoutine(createState())
    const decoded = decodeSharedRoutine(encoded)

    expect(decoded).toEqual({
      version: 1,
      timezone: 'Asia/Seoul',
      jobs: [
        {
          title: 'Sleep',
          color: '#111111',
          startMinute: 1380,
          endMinute: 60,
        },
        {
          title: '아침 준비',
          color: '#ff8800',
          startMinute: 420,
          endMinute: 480,
        },
      ],
    })
  })

  it('returns null for invalid encoded payloads', () => {
    expect(decodeSharedRoutine('not-a-valid-share-payload')).toBeNull()
  })

  it('builds a share URL with the encoded hash payload', () => {
    const url = new URL('https://example.com/routine?view=day')
    const shareUrl = buildShareUrl(createState(), url as unknown as Location)

    expect(shareUrl).toMatch(/^https:\/\/example\.com\/routine\?view=day#r=/)
  })
})
