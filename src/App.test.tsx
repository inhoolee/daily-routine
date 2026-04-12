import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { encodeSharedRoutine } from './lib/share'

const rect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  bottom: 420,
  right: 420,
  width: 420,
  height: 420,
  toJSON: () => ({}),
}

function pointForMinute(minute: number, radius = 168) {
  const angle = (minute / 1440) * Math.PI * 2 - Math.PI / 2

  return {
    clientX: 210 + radius * Math.cos(angle),
    clientY: 210 + radius * Math.sin(angle),
  }
}

function mockClockRect() {
  const svg = screen.getByTestId('radial-clock-svg') as unknown as SVGSVGElement
  Object.defineProperty(svg, 'getBoundingClientRect', {
    value: () => rect,
    configurable: true,
  })
}

function createJobByDrag() {
  const ring = screen.getByTestId('clock-create-ring')
  const svg = screen.getByTestId('radial-clock-svg')
  const start = pointForMinute(0)
  const end = pointForMinute(360)

  fireEvent.pointerDown(ring, {
    button: 0,
    pointerId: 1,
    ...start,
  })
  fireEvent.pointerMove(svg, {
    pointerId: 1,
    ...end,
  })
  fireEvent.pointerUp(svg, {
    pointerId: 1,
    ...end,
  })
}

function persistJobs(
  jobs: Array<{
    id: string
    title: string
    color: string
    startMinute: number
    endMinute: number
  }>,
) {
  const timestamp = '2026-04-12T00:00:00.000Z'

  window.localStorage.setItem(
    'daily-routine.v1',
    JSON.stringify({
      version: 1,
      state: {
        timezone: 'Asia/Seoul',
        jobs: jobs.map((job) => ({
          ...job,
          createdAt: timestamp,
          updatedAt: timestamp,
        })),
        ui: {
          selectedJobId: null,
        },
      },
    }),
  )
}

describe('Daily Routine App', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('creates a job by dragging on the clock ring', () => {
    render(<App />)
    mockClockRect()

    createJobByDrag()

    expect(screen.getByDisplayValue('New Job')).toBeInTheDocument()
    expect(screen.getByText('00:00 - 06:00')).toBeInTheDocument()

    const arc = document.querySelector('path.radial-clock__arc') as SVGPathElement
    expect(arc.getAttribute('aria-label')).toBe('Job: New Job')

    fireEvent.pointerEnter(arc)

    expect(screen.getByTestId('radial-clock-tooltip')).toHaveTextContent('New Job')

    fireEvent.pointerLeave(arc)

    expect(screen.queryByTestId('radial-clock-tooltip')).not.toBeInTheDocument()
  })

  it('does not create a job on a single click of the clock ring', () => {
    render(<App />)
    mockClockRect()

    const ring = screen.getByTestId('clock-create-ring')
    const svg = screen.getByTestId('radial-clock-svg')
    const point = pointForMinute(240)

    fireEvent.pointerDown(ring, {
      button: 0,
      pointerId: 7,
      ...point,
    })
    fireEvent.pointerUp(svg, {
      pointerId: 7,
      ...point,
    })

    expect(screen.queryByDisplayValue('New Job')).not.toBeInTheDocument()
    expect(screen.getByText('Drag on the clock ring to create your first job.')).toBeInTheDocument()
  })

  it('creates a minimum-duration job for a short drag in the same snapped bucket', () => {
    render(<App />)
    mockClockRect()

    const ring = screen.getByTestId('clock-create-ring')
    const svg = screen.getByTestId('radial-clock-svg')
    const start = pointForMinute(240, 168)
    const end = pointForMinute(240, 176)

    fireEvent.pointerDown(ring, {
      button: 0,
      pointerId: 8,
      ...start,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 8,
      ...end,
    })
    fireEvent.pointerUp(svg, {
      pointerId: 8,
      ...end,
    })

    expect(screen.getByDisplayValue('New Job')).toBeInTheDocument()
    expect(screen.getByText('04:00 - 04:15')).toBeInTheDocument()
    expect(screen.getByText('15 min')).toBeInTheDocument()
  })

  it('resizes a job by dragging an arc handle', () => {
    render(<App />)
    mockClockRect()

    createJobByDrag()

    const svg = screen.getByTestId('radial-clock-svg')
    const endHandle = screen.getByTestId('handle-end')

    fireEvent.pointerDown(endHandle, {
      button: 0,
      pointerId: 2,
      clientX: 378,
      clientY: 210,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 2,
      clientX: 210,
      clientY: 378,
    })
    fireEvent.pointerUp(svg, {
      pointerId: 2,
      clientX: 210,
      clientY: 378,
    })

    expect(screen.getByText('00:00 - 12:00')).toBeInTheDocument()
  })

  it('deletes a job from list', async () => {
    const user = userEvent.setup()

    render(<App />)
    mockClockRect()

    createJobByDrag()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.queryByDisplayValue('New Job')).not.toBeInTheDocument()
  })

  it('updates title and color, then persists to localStorage', async () => {
    const user = userEvent.setup()

    render(<App />)
    mockClockRect()

    createJobByDrag()

    const titleInput = screen.getByLabelText('Job title')
    const colorInput = screen.getByLabelText('Job color')

    await user.clear(titleInput)
    await user.type(titleInput, 'Sleep')
    fireEvent.change(colorInput, { target: { value: '#ff0000' } })

    expect(screen.getByDisplayValue('Sleep')).toBeInTheDocument()

    const arc = document.querySelector('path.radial-clock__arc') as SVGPathElement
    expect(arc.getAttribute('stroke')).toBe('#ff0000')
    expect(arc.getAttribute('aria-label')).toBe('Job: Sleep')

    fireEvent.pointerEnter(arc)

    expect(screen.getByTestId('radial-clock-tooltip')).toHaveTextContent('Sleep')

    const persisted = JSON.parse(window.localStorage.getItem('daily-routine.v1') || '{}')
    expect(persisted.state.jobs[0].title).toBe('Sleep')
    expect(persisted.state.jobs[0].color).toBe('#ff0000')
  })

  it('applies the same tooltip title to wrapped job segments across midnight', () => {
    persistJobs([
      {
        id: 'job-1',
        title: 'Night Shift',
        color: '#ff0000',
        startMinute: 1380,
        endMinute: 60,
      },
    ])

    render(<App />)
    mockClockRect()

    const arcs = Array.from(document.querySelectorAll('path.radial-clock__arc')) as SVGPathElement[]

    expect(arcs).toHaveLength(2)
    expect(arcs.every((arc) => arc.getAttribute('aria-label') === 'Job: Night Shift')).toBe(true)

    fireEvent.pointerEnter(arcs[0])
    expect(screen.getByTestId('radial-clock-tooltip')).toHaveTextContent('Night Shift')

    fireEvent.pointerLeave(arcs[0])
    fireEvent.pointerEnter(arcs[1])
    expect(screen.getByTestId('radial-clock-tooltip')).toHaveTextContent('Night Shift')
  })

  it('hides the tooltip when dragging starts on an arc', () => {
    render(<App />)
    mockClockRect()

    createJobByDrag()

    const arc = document.querySelector('path.radial-clock__arc') as SVGPathElement

    fireEvent.pointerEnter(arc)
    expect(screen.getByTestId('radial-clock-tooltip')).toHaveTextContent('New Job')

    fireEvent.pointerDown(arc, {
      button: 0,
      pointerId: 9,
      ...pointForMinute(180),
    })

    expect(screen.queryByTestId('radial-clock-tooltip')).not.toBeInTheDocument()
  })

  it('updates job time from the list and persists to localStorage', () => {
    render(<App />)
    mockClockRect()

    createJobByDrag()

    const startInput = screen.getByLabelText('Job start time')
    const endInput = screen.getByLabelText('Job end time')

    fireEvent.change(startInput, { target: { value: '09:00' } })
    fireEvent.change(endInput, { target: { value: '11:30' } })
    fireEvent.blur(endInput)

    expect(screen.getByText('09:00 - 11:30')).toBeInTheDocument()
    expect(screen.getByText('150 min')).toBeInTheDocument()

    const persisted = JSON.parse(window.localStorage.getItem('daily-routine.v1') || '{}')
    expect(persisted.state.jobs[0].startMinute).toBe(540)
    expect(persisted.state.jobs[0].endMinute).toBe(690)
  })

  it('updates timezone through selector', async () => {
    const user = userEvent.setup()

    render(<App />)

    await user.selectOptions(screen.getByLabelText('Timezone'), 'America/New_York')

    expect(screen.getAllByText('America/New_York').length).toBeGreaterThan(0)

    const persisted = JSON.parse(window.localStorage.getItem('daily-routine.v1') || '{}')
    expect(persisted.state.timezone).toBe('America/New_York')
  })

  it('hydrates the app from a shared URL and clears the hash after mount', async () => {
    const encoded = encodeSharedRoutine({
      timezone: 'Asia/Seoul',
      jobs: [
        {
          id: 'shared-1',
          title: 'Shared Sleep',
          color: '#ff0000',
          startMinute: 1320,
          endMinute: 360,
          createdAt: '2026-04-12T00:00:00.000Z',
          updatedAt: '2026-04-12T00:00:00.000Z',
        },
      ],
      ui: {
        selectedJobId: null,
      },
    })

    window.history.replaceState(null, '', `/#r=${encoded}`)
    render(<App />)
    mockClockRect()

    expect(screen.getByDisplayValue('Shared Sleep')).toBeInTheDocument()
    expect(screen.getByText('22:00 - 06:00')).toBeInTheDocument()

    await waitFor(() => {
      expect(window.location.hash).toBe('')
    })
  })

  it('disables the share button when there are no jobs', () => {
    render(<App />)

    expect(screen.getByRole('button', { name: 'Share Link' })).toBeDisabled()
  })

  it('shows a warning when shared URL data is invalid', () => {
    window.history.replaceState(null, '', '/#r=invalid')

    render(<App />)

    expect(
      screen.getByText('Shared link data could not be loaded. Showing your saved routine instead.'),
    ).toBeInTheDocument()
  })
})
