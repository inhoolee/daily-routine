import './App.css'
import { useEffect, useState } from 'react'
import { JobList } from './components/JobList'
import { RadialClock } from './components/RadialClock'
import { TimezonePicker } from './components/TimezonePicker'
import { buildShareUrl } from './lib/share'
import { useRoutineStore } from './state/useRoutineStore'

async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', 'true')
  textarea.style.position = 'absolute'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()

  const copied = document.execCommand('copy')
  document.body.removeChild(textarea)

  if (!copied) {
    throw new Error('Clipboard copy failed')
  }
}

function App() {
  const {
    state,
    shareError,
    addJob,
    updateJobTime,
    updateJobMeta,
    moveJob,
    deleteJob,
    setTimezone,
    setSelectedJob,
  } = useRoutineStore()
  const [shareMessage, setShareMessage] = useState<string | null>(null)
  const [shareErrorMessage, setShareErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!shareMessage) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setShareMessage(null)
    }, 2500)

    return () => window.clearTimeout(timeoutId)
  }, [shareMessage])

  async function handleShare() {
    const url = buildShareUrl(state, window.location)

    setShareMessage(null)
    setShareErrorMessage(null)

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Daily Routine',
          url,
        })
        setShareMessage('Share link ready.')
        return
      }

      await copyToClipboard(url)
      setShareMessage('Share link copied.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }

      setShareErrorMessage('Could not share this routine right now.')
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar__title">
          <h1>Daily Routine Visualizer</h1>
          <p>Build your ideal day with draggable radial time blocks.</p>
          {shareError && (
            <p className="topbar__warning" role="status">
              Shared link data could not be loaded. Showing your saved routine instead.
            </p>
          )}
          {shareErrorMessage && (
            <p className="topbar__warning" role="status">
              {shareErrorMessage}
            </p>
          )}
          {shareMessage && (
            <p className="topbar__status" role="status">
              {shareMessage}
            </p>
          )}
        </div>
        <div className="topbar__actions">
          <button
            type="button"
            className="topbar__share"
            onClick={handleShare}
            disabled={state.jobs.length === 0}
          >
            Share Link
          </button>
          <TimezonePicker timezone={state.timezone} onChange={setTimezone} />
        </div>
      </header>

      <section className="layout-grid">
        <RadialClock
          jobs={state.jobs}
          selectedJobId={state.ui.selectedJobId}
          timezone={state.timezone}
          onSelectJob={setSelectedJob}
          onAddJob={addJob}
          onUpdateJobTime={updateJobTime}
          onMoveJob={moveJob}
        />

        <JobList
          jobs={state.jobs}
          selectedJobId={state.ui.selectedJobId}
          timezone={state.timezone}
          onSelectJob={setSelectedJob}
          onUpdateTime={updateJobTime}
          onUpdateMeta={updateJobMeta}
          onDelete={deleteJob}
        />
      </section>
    </main>
  )
}

export default App
