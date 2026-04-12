import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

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

  fireEvent.pointerDown(ring, {
    button: 0,
    pointerId: 1,
    clientX: 210,
    clientY: 42,
  })
  fireEvent.pointerMove(svg, {
    pointerId: 1,
    clientX: 378,
    clientY: 210,
  })
  fireEvent.pointerUp(svg, {
    pointerId: 1,
    clientX: 378,
    clientY: 210,
  })
}

describe('Daily Routine App', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('creates a job by dragging on the clock ring', () => {
    render(<App />)
    mockClockRect()

    createJobByDrag()

    expect(screen.getByDisplayValue('New Job')).toBeInTheDocument()
    expect(screen.getByText('00:00 - 06:00')).toBeInTheDocument()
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

    const persisted = JSON.parse(window.localStorage.getItem('daily-routine.v1') || '{}')
    expect(persisted.state.jobs[0].title).toBe('Sleep')
    expect(persisted.state.jobs[0].color).toBe('#ff0000')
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
})
