import type { RoutineJob } from '../types'
import { durationMinutes, minutesToClockLabel } from '../lib/timeMath'

interface JobListProps {
  jobs: RoutineJob[]
  selectedJobId: string | null
  timezone: string
  onSelectJob: (id: string) => void
  onUpdateMeta: (id: string, payload: { title?: string; color?: string }) => void
  onDelete: (id: string) => void
}

export function JobList({
  jobs,
  selectedJobId,
  timezone,
  onSelectJob,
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
        {orderedJobs.map((job) => {
          const duration = durationMinutes(job.startMinute, job.endMinute)
          return (
            <li key={job.id}>
              <article
                className={
                  selectedJobId === job.id ? 'job-list__item job-list__item--selected' : 'job-list__item'
                }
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
        })}
      </ul>
    </section>
  )
}
