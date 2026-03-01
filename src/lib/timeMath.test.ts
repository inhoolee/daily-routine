import {
  angleToMinute,
  minuteToAngle,
  snapMinute,
  splitWrappedJob,
  durationMinutes,
  signedMinuteDelta,
} from './timeMath'

describe('timeMath', () => {
  it('converts minute to angle and back at key points', () => {
    const checkpoints = [0, 360, 720, 1080, 1439]

    for (const minute of checkpoints) {
      const angle = minuteToAngle(minute)
      const roundTrip = angleToMinute(angle)
      expect(Math.abs(roundTrip - minute)).toBeLessThanOrEqual(1)
    }
  })

  it('snaps minutes at boundaries', () => {
    expect(snapMinute(0)).toBe(0)
    expect(snapMinute(7)).toBe(0)
    expect(snapMinute(8)).toBe(15)
    expect(snapMinute(1439)).toBe(0)
  })

  it('splits midnight wrapping windows', () => {
    const segments = splitWrappedJob({ startMinute: 1380, endMinute: 60 })

    expect(segments).toEqual([
      { startMinute: 1380, endMinute: 1440 },
      { startMinute: 0, endMinute: 60 },
    ])
  })

  it('computes wrapped duration accurately', () => {
    expect(durationMinutes(1380, 60)).toBe(120)
    expect(durationMinutes(60, 180)).toBe(120)
  })

  it('returns shortest signed minute delta', () => {
    expect(signedMinuteDelta(1410, 15)).toBe(45)
    expect(signedMinuteDelta(15, 1410)).toBe(-45)
  })
})
