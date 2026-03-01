import { useMemo } from 'react'

interface TimezonePickerProps {
  timezone: string
  onChange: (timezone: string) => void
}

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Australia/Sydney',
]

function getTimezones(selectedTimezone: string): string[] {
  const values =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : COMMON_TIMEZONES

  const combined = Array.from(new Set([...COMMON_TIMEZONES, ...values, selectedTimezone]))
  return combined.sort((a, b) => a.localeCompare(b))
}

export function TimezonePicker({ timezone, onChange }: TimezonePickerProps) {
  const options = useMemo(() => getTimezones(timezone), [timezone])

  return (
    <label className="timezone-picker">
      <span>Timezone</span>
      <select
        aria-label="Timezone"
        value={timezone}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </select>
    </label>
  )
}
