import { useState, type FocusEvent, type KeyboardEvent } from 'react'
import { durationMinutes, formatMinute, minutesToClockLabel, parseClockValue } from '../lib/timeMath'
import type { RoutineJob } from '../types'

interface JobListProps {
  jobs: RoutineJob[]
  selectedJobId: string | null
  timezone: string
  onSelectJob: (id: string) => void
  onUpdateTime: (id: string, startMinute: number, endMinute: number) => void
  onUpdateMeta: (id: string, payload: { title?: string; color?: string }) => void
  onDelete: (id: string) => void
}

interface JobListItemProps {
  job: RoutineJob
  isSelected: boolean
  onSelectJob: (id: string) => void
  onUpdateTime: (id: string, startMinute: number, endMinute: number) => void
  onUpdateMeta: (id: string, payload: { title?: string; color?: string }) => void
  onDelete: (id: string) => void
}

function JobListItem({
  job,
  isSelected,
  onSelectJob,
  onUpdateTime,
  onUpdateMeta,
  onDelete,
}: JobListItemProps) {
  const [timeDraft, setTimeDraft] = useState(() => ({
    start: formatMinute(job.startMinute),
    end: formatMinute(job.endMinute),
  }))

  const duration = durationMinutes(job.startMinute, job.endMinute)

  function commitTimeDraft() {
    const startMinute = parseClockValue(timeDraft.start)
    const endMinute = parseClockValue(timeDraft.end)

    if (startMinute === null || endMinute === null) {
      setTimeDraft({
        start: formatMinute(job.startMinute),
        end: formatMinute(job.endMinute),
      })
      return
    }

    if (startMinute === job.startMinute && endMinute === job.endMinute) {
      return
    }

    onUpdateTime(job.id, startMinute, endMinute)
  }

  function handleTimeGroupBlur(event: FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget

    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
      return
    }

    commitTimeDraft()
  }

  function handleTimeInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') {
      return
    }

    event.preventDefault()
    commitTimeDraft()
    event.currentTarget.blur()
  }

  return (
    <li>
      <article
        className={isSelected ? 'job-list__item job-list__item--selected' : 'job-list__item'}
        onClick={() => onSelectJob(job.id)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelectJob(job.id)
          }
        }}
        tabIndex={0}
        role="button"
        aria-label={`Select ${job.title}`}
      >
        <div className="job-list__meta">
          <label>
            <span className="sr-only">Title</span>
            <input
              aria-label="Job title"
              value={job.title}
              onChange={(event) =>
                onUpdateMeta(job.id, {
                  title: event.target.value,
                })
              }
            />
          </label>

          <label className="job-list__color-field">
            <span className="sr-only">Color</span>
            <input
              aria-label="Job color"
              type="color"
              value={job.color}
              onChange={(event) =>
                onUpdateMeta(job.id, {
                  color: event.target.value,
                })
              }
            />
          </label>
        </div>

        <div className="job-list__time-editor" onBlur={handleTimeGroupBlur}>
          <label>
            <span className="sr-only">Start time</span>
            <input
              aria-label="Job start time"
              type="time"
              step={900}
              value={timeDraft.start}
              onClick={(event) => event.stopPropagation()}
              onFocus={() => onSelectJob(job.id)}
              onChange={(event) =>
                setTimeDraft((current) => ({
                  ...current,
                  start: event.target.value,
                }))
              }
              onKeyDown={handleTimeInputKeyDown}
            />
          </label>
          <span className="job-list__time-separator" aria-hidden="true">
            -
          </span>
          <label>
            <span className="sr-only">End time</span>
            <input
              aria-label="Job end time"
              type="time"
              step={900}
              value={timeDraft.end}
              onClick={(event) => event.stopPropagation()}
              onFocus={() => onSelectJob(job.id)}
              onChange={(event) =>
                setTimeDraft((current) => ({
                  ...current,
                  end: event.target.value,
                }))
              }
              onKeyDown={handleTimeInputKeyDown}
            />
          </label>
        </div>

        <p className="job-list__time">{minutesToClockLabel(job.startMinute, job.endMinute)}</p>
        <p className="job-list__duration">{duration} min</p>

        <button
          type="button"
          className="job-list__delete"
          onClick={(event) => {
            event.stopPropagation()
            onDelete(job.id)
          }}
        >
          Delete
        </button>
      </article>
    </li>
  )
}

export function JobList({
  jobs,
  selectedJobId,
  timezone,
  onSelectJob,
  onUpdateTime,
  onUpdateMeta,
  onDelete,
}: JobListProps) {
  const orderedJobs = [...jobs].sort((a, b) => a.startMinute - b.startMinute)

  return (
    <section className="job-list" aria-label="Daily jobs">
      <header className="job-list__header">
        <h2>Jobs</h2>
        <p>{timezone}</p>
      </header>

      {orderedJobs.length === 0 && (
        <p className="job-list__empty">Drag on the clock ring to create your first job.</p>
      )}

      <ul>
        {orderedJobs.map((job) => (
          <JobListItem
            key={`${job.id}:${job.startMinute}:${job.endMinute}`}
            job={job}
            isSelected={selectedJobId === job.id}
            onSelectJob={onSelectJob}
            onUpdateTime={onUpdateTime}
            onUpdateMeta={onUpdateMeta}
            onDelete={onDelete}
          />
        ))}
      </ul>
    </section>
  )
}
