import './App.css'
import { JobList } from './components/JobList'
import { RadialClock } from './components/RadialClock'
import { TimezonePicker } from './components/TimezonePicker'
import { useRoutineStore } from './state/useRoutineStore'

function App() {
  const {
    state,
    addJob,
    updateJobTime,
    updateJobMeta,
    moveJob,
    deleteJob,
    setTimezone,
    setSelectedJob,
  } = useRoutineStore()

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <h1>Daily Routine Visualizer</h1>
          <p>Build your ideal day with draggable radial time blocks.</p>
        </div>
        <TimezonePicker timezone={state.timezone} onChange={setTimezone} />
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
