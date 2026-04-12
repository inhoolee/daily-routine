import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { assignLanes } from '../lib/lanes'
import {
  enforceMinimumDuration,
  getCurrentMinuteInTimezone,
  minuteToAngle,
  normalizeMinute,
  shiftWindow,
  signedMinuteDelta,
  snapMinute,
  splitWrappedJob,
} from '../lib/timeMath'
import { type RoutineJob, type TimeSegment } from '../types'

interface RadialClockProps {
  jobs: RoutineJob[]
  selectedJobId: string | null
  timezone: string
  onSelectJob: (id: string | null) => void
  onAddJob: (startMinute: number, endMinute: number) => void
  onUpdateJobTime: (id: string, startMinute: number, endMinute: number) => void
  onMoveJob: (id: string, deltaMinutes: number) => void
}

type DragState =
  | {
      mode: 'creating'
      pointerId: number
      startMinute: number
      currentMinute: number
      originPoint: {
        x: number
        y: number
      }
      hasDragged: boolean
    }
  | {
      mode: 'resize-start'
      pointerId: number
      jobId: string
      anchorEnd: number
      currentMinute: number
    }
  | {
      mode: 'resize-end'
      pointerId: number
      jobId: string
      anchorStart: number
      currentMinute: number
    }
  | {
      mode: 'move'
      pointerId: number
      jobId: string
      originMinute: number
      currentMinute: number
    }

interface HoverTooltip {
  jobId: string
  x: number
  y: number
}

const VIEWBOX_SIZE = 420
const CENTER = VIEWBOX_SIZE / 2
const OUTER_RADIUS = 168
const LANE_THICKNESS = 16
const LANE_GAP = 6
const MINIMUM_DURATION = 15
const CREATE_DRAG_THRESHOLD = 5

function polarPoint(radius: number, minute: number) {
  const angle = minuteToAngle(minute) - 90
  const radians = (angle * Math.PI) / 180
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  }
}

function arcPath(radius: number, segment: TimeSegment): string {
  const start = polarPoint(radius, segment.startMinute)
  const end = polarPoint(radius, segment.endMinute)
  const sweepMinutes = segment.endMinute - segment.startMinute
  const largeArcFlag = sweepMinutes > 720 ? 1 : 0

  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`
}

function segmentCenterPoint(radius: number, segment: TimeSegment) {
  const midpointMinute = segment.startMinute + (segment.endMinute - segment.startMinute) / 2
  return polarPoint(radius, midpointMinute)
}

function renderPointFromViewBox(
  svg: SVGSVGElement,
  point: { x: number; y: number },
): { x: number; y: number } | null {
  const rect = svg.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) {
    return null
  }

  const scale = Math.min(rect.width / VIEWBOX_SIZE, rect.height / VIEWBOX_SIZE)
  const renderedWidth = VIEWBOX_SIZE * scale
  const renderedHeight = VIEWBOX_SIZE * scale
  const offsetX = (rect.width - renderedWidth) / 2
  const offsetY = (rect.height - renderedHeight) / 2

  return {
    x: offsetX + (point.x / VIEWBOX_SIZE) * renderedWidth,
    y: offsetY + (point.y / VIEWBOX_SIZE) * renderedHeight,
  }
}

function viewBoxPointFromPointer(
  event: ReactPointerEvent<SVGSVGElement | SVGElement>,
): { x: number; y: number } | null {
  const svg =
    event.currentTarget instanceof SVGSVGElement
      ? event.currentTarget
      : event.currentTarget.ownerSVGElement

  if (!svg) {
    return null
  }

  const rect = svg.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) {
    return null
  }

  const scale = Math.min(rect.width / VIEWBOX_SIZE, rect.height / VIEWBOX_SIZE)
  const renderedWidth = VIEWBOX_SIZE * scale
  const renderedHeight = VIEWBOX_SIZE * scale
  const offsetX = rect.left + (rect.width - renderedWidth) / 2
  const offsetY = rect.top + (rect.height - renderedHeight) / 2

  const localX = event.clientX - offsetX
  const localY = event.clientY - offsetY

  if (localX < 0 || localY < 0 || localX > renderedWidth || localY > renderedHeight) {
    return null
  }

  return {
    x: (localX / renderedWidth) * VIEWBOX_SIZE,
    y: (localY / renderedHeight) * VIEWBOX_SIZE,
  }
}

function minuteFromPoint(point: { x: number; y: number }): number {
  const angle = (Math.atan2(point.y - CENTER, point.x - CENTER) * 180) / Math.PI + 90
  const normalizedAngle = angle < 0 ? angle + 360 : angle
  const minute = (normalizedAngle / 360) * 1440

  return snapMinute(minute)
}

function minuteFromPointer(event: ReactPointerEvent<SVGSVGElement | SVGElement>): number | null {
  const point = viewBoxPointFromPointer(event)
  if (!point) {
    return null
  }

  return minuteFromPoint(point)
}

function isOnRing(event: ReactPointerEvent<SVGSVGElement | SVGElement>): boolean {
  const point = viewBoxPointFromPointer(event)
  if (!point) {
    return false
  }

  const dx = point.x - CENTER
  const dy = point.y - CENTER
  const distance = Math.sqrt(dx * dx + dy * dy)

  return distance <= OUTER_RADIUS + 22 && distance >= OUTER_RADIUS - 88
}

function enforceStartWithAnchorEnd(startMinute: number, endMinute: number): TimeSegment {
  const normalizedStart = normalizeMinute(startMinute)
  const normalizedEnd = normalizeMinute(endMinute)

  const duration =
    normalizedEnd >= normalizedStart
      ? normalizedEnd - normalizedStart
      : 1440 - normalizedStart + normalizedEnd

  if (duration >= MINIMUM_DURATION) {
    return {
      startMinute: normalizedStart,
      endMinute: normalizedEnd,
    }
  }

  return {
    startMinute: normalizeMinute(normalizedEnd - MINIMUM_DURATION),
    endMinute: normalizedEnd,
  }
}

function enforceEndWithAnchorStart(startMinute: number, endMinute: number): TimeSegment {
  const normalizedStart = normalizeMinute(startMinute)
  const normalizedEnd = normalizeMinute(endMinute)

  const duration =
    normalizedEnd >= normalizedStart
      ? normalizedEnd - normalizedStart
      : 1440 - normalizedStart + normalizedEnd

  if (duration >= MINIMUM_DURATION) {
    return {
      startMinute: normalizedStart,
      endMinute: normalizedEnd,
    }
  }

  return {
    startMinute: normalizedStart,
    endMinute: normalizeMinute(normalizedStart + MINIMUM_DURATION),
  }
}

function enforceCreateWindow(startMinute: number, endMinute: number): TimeSegment {
  const normalizedStart = normalizeMinute(startMinute)
  const normalizedEnd = normalizeMinute(endMinute)

  if (normalizedStart === normalizedEnd) {
    return {
      startMinute: normalizedStart,
      endMinute: normalizeMinute(normalizedStart + MINIMUM_DURATION),
    }
  }

  return enforceMinimumDuration(normalizedStart, normalizedEnd, MINIMUM_DURATION)
}

function previewJobs(jobs: RoutineJob[], dragState: DragState | null): RoutineJob[] {
  if (!dragState) {
    return jobs
  }

  if (dragState.mode === 'creating') {
    if (!dragState.hasDragged) {
      return jobs
    }

    const window = enforceCreateWindow(dragState.startMinute, dragState.currentMinute)

    return [
      ...jobs,
      {
        id: '__draft__',
        title: 'New Job',
        color: '#5B7C8D',
        startMinute: window.startMinute,
        endMinute: window.endMinute,
        createdAt: '',
        updatedAt: '',
      },
    ]
  }

  if (dragState.mode === 'resize-start') {
    return jobs.map((job) => {
      if (job.id !== dragState.jobId) {
        return job
      }

      const window = enforceStartWithAnchorEnd(dragState.currentMinute, dragState.anchorEnd)
      return {
        ...job,
        startMinute: window.startMinute,
        endMinute: window.endMinute,
      }
    })
  }

  if (dragState.mode === 'resize-end') {
    return jobs.map((job) => {
      if (job.id !== dragState.jobId) {
        return job
      }

      const window = enforceEndWithAnchorStart(dragState.anchorStart, dragState.currentMinute)
      return {
        ...job,
        startMinute: window.startMinute,
        endMinute: window.endMinute,
      }
    })
  }

  const delta = signedMinuteDelta(dragState.originMinute, dragState.currentMinute)
  return jobs.map((job) => {
    if (job.id !== dragState.jobId) {
      return job
    }

    const window = shiftWindow(job.startMinute, job.endMinute, delta)
    return {
      ...job,
      startMinute: window.startMinute,
      endMinute: window.endMinute,
    }
  })
}

export function RadialClock({
  jobs,
  selectedJobId,
  timezone,
  onSelectJob,
  onAddJob,
  onUpdateJobTime,
  onMoveJob,
}: RadialClockProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltip | null>(null)
  const [, setClockTick] = useState(0)
  const currentMinute = getCurrentMinuteInTimezone(timezone)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockTick((value) => value + 1)
    }, 30_000)

    return () => {
      window.clearInterval(timer)
    }
  }, [])

  const jobsToRender = useMemo(() => previewJobs(jobs, dragState), [jobs, dragState])
  const lanes = useMemo(() => assignLanes(jobsToRender), [jobsToRender])
  const hoveredTooltipJob = hoverTooltip
    ? jobsToRender.find((job) => job.id === hoverTooltip.jobId) ?? null
    : null

  function hideTooltip() {
    setHoverTooltip(null)
  }

  function showTooltip(jobId: string, title: string, radius: number, segment: TimeSegment) {
    if (!svgRef.current) {
      return
    }

    const point = renderPointFromViewBox(svgRef.current, segmentCenterPoint(radius, segment))
    if (!point) {
      return
    }

    setHoverTooltip({
      jobId,
      x: point.x,
      y: point.y,
    })
  }

  function beginDrag(nextState: DragState) {
    hideTooltip()
    setDragState(nextState)
    if (svgRef.current && !svgRef.current.hasPointerCapture(nextState.pointerId)) {
      svgRef.current.setPointerCapture(nextState.pointerId)
    }
  }

  function onBackgroundPointerDown(event: ReactPointerEvent<SVGCircleElement>) {
    if (event.button !== 0) {
      return
    }

    const point = viewBoxPointFromPointer(event)
    if (!point || !isOnRing(event)) {
      return
    }

    const minute = minuteFromPoint(point)
    onSelectJob(null)
    beginDrag({
      mode: 'creating',
      pointerId: event.pointerId,
      startMinute: minute,
      currentMinute: minute,
      originPoint: point,
      hasDragged: false,
    })
  }

  function onArcPointerDown(event: ReactPointerEvent<SVGPathElement>, jobId: string) {
    if (event.button !== 0) {
      return
    }

    const minute = minuteFromPointer(event)
    if (minute === null) {
      return
    }

    onSelectJob(jobId)
    beginDrag({
      mode: 'move',
      pointerId: event.pointerId,
      jobId,
      originMinute: minute,
      currentMinute: minute,
    })
  }

  function onArcPointerEnter(
    _event: ReactPointerEvent<SVGPathElement>,
    jobId: string,
    title: string,
    radius: number,
    segment: TimeSegment,
  ) {
    showTooltip(jobId, title, radius, segment)
  }

  function onArcPointerMove(
    _event: ReactPointerEvent<SVGPathElement>,
    jobId: string,
    title: string,
    radius: number,
    segment: TimeSegment,
  ) {
    showTooltip(jobId, title, radius, segment)
  }

  function onArcPointerLeave() {
    hideTooltip()
  }

  function onHandlePointerDown(
    event: ReactPointerEvent<SVGCircleElement>,
    jobId: string,
    mode: 'resize-start' | 'resize-end',
    anchorMinute: number,
  ) {
    if (event.button !== 0) {
      return
    }

    const minute = minuteFromPointer(event)
    if (minute === null) {
      return
    }

    event.stopPropagation()
    onSelectJob(jobId)

    if (mode === 'resize-start') {
      beginDrag({
        mode,
        pointerId: event.pointerId,
        jobId,
        anchorEnd: anchorMinute,
        currentMinute: minute,
      })
      return
    }

    beginDrag({
      mode,
      pointerId: event.pointerId,
      jobId,
      anchorStart: anchorMinute,
      currentMinute: minute,
    })
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return
    }

    const point = viewBoxPointFromPointer(event)
    if (!point) {
      return
    }

    if (dragState.mode === 'creating') {
      const distance = Math.hypot(
        point.x - dragState.originPoint.x,
        point.y - dragState.originPoint.y,
      )
      const hasDragged = dragState.hasDragged || distance >= CREATE_DRAG_THRESHOLD

      setDragState({
        ...dragState,
        currentMinute: minuteFromPoint(point),
        hasDragged,
      })
      return
    }

    const minute = minuteFromPoint(point)

    if (dragState.mode === 'resize-start') {
      setDragState({ ...dragState, currentMinute: minute })
      return
    }

    if (dragState.mode === 'resize-end') {
      setDragState({ ...dragState, currentMinute: minute })
      return
    }

    setDragState({ ...dragState, currentMinute: minute })
  }

  function finishDrag() {
    if (!dragState) {
      return
    }

    if (dragState.mode === 'creating') {
      if (dragState.hasDragged) {
        const window = enforceCreateWindow(dragState.startMinute, dragState.currentMinute)
        onAddJob(window.startMinute, window.endMinute)
      }
    } else if (dragState.mode === 'resize-start') {
      const window = enforceStartWithAnchorEnd(dragState.currentMinute, dragState.anchorEnd)
      onUpdateJobTime(dragState.jobId, window.startMinute, window.endMinute)
    } else if (dragState.mode === 'resize-end') {
      const window = enforceEndWithAnchorStart(dragState.anchorStart, dragState.currentMinute)
      onUpdateJobTime(dragState.jobId, window.startMinute, window.endMinute)
    } else {
      const delta = signedMinuteDelta(dragState.originMinute, dragState.currentMinute)
      onMoveJob(dragState.jobId, delta)
    }

    if (svgRef.current && svgRef.current.hasPointerCapture(dragState.pointerId)) {
      svgRef.current.releasePointerCapture(dragState.pointerId)
    }

    hideTooltip()
    setDragState(null)
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return
    }

    finishDrag()
  }

  function onPointerCancel(event: ReactPointerEvent<SVGSVGElement>) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return
    }

    if (svgRef.current && svgRef.current.hasPointerCapture(dragState.pointerId)) {
      svgRef.current.releasePointerCapture(dragState.pointerId)
    }
    hideTooltip()
    setDragState(null)
  }

  const markerOuter = OUTER_RADIUS + 28
  const markerInner = OUTER_RADIUS - 86
  const markerStart = polarPoint(markerInner, currentMinute)
  const markerEnd = polarPoint(markerOuter, currentMinute)

  return (
    <section className="radial-clock">
      <header className="radial-clock__header">
        <h2>Daily Radial Clock</h2>
        <p>Drag on the ring to add jobs. Drag arc handles to resize. Drag arc body to move.</p>
      </header>
      <div className="radial-clock__canvas">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
          className="radial-clock__svg"
          data-testid="radial-clock-svg"
          role="img"
          aria-label="24 hour radial planner"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <defs>
            <linearGradient id="clockBackground" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff9f2" />
              <stop offset="100%" stopColor="#fde8d8" />
            </linearGradient>
          </defs>

          <circle cx={CENTER} cy={CENTER} r={OUTER_RADIUS + 34} fill="url(#clockBackground)" />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={OUTER_RADIUS + 8}
            fill="none"
            stroke="#e8d5c4"
            strokeWidth={2}
          />

          {Array.from({ length: 24 }).map((_, hour) => {
            const tickStart = polarPoint(OUTER_RADIUS + 10, hour * 60)
            const tickEnd = polarPoint(OUTER_RADIUS + (hour % 6 === 0 ? 20 : 16), hour * 60)
            return (
              <line
                key={`tick-${hour}`}
                x1={tickStart.x}
                y1={tickStart.y}
                x2={tickEnd.x}
                y2={tickEnd.y}
                className={
                  hour % 6 === 0 ? 'radial-clock__tick radial-clock__tick--major' : 'radial-clock__tick'
                }
              />
            )
          })}

          {Array.from({ length: 8 }).map((_, index) => {
            const hour = index * 3
            const point = polarPoint(OUTER_RADIUS + 32, hour * 60)
            return (
              <text
                key={`label-${hour}`}
                x={point.x}
                y={point.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="radial-clock__label"
              >
                {hour.toString().padStart(2, '0')}
              </text>
            )
          })}

          <circle
            data-testid="clock-create-ring"
            cx={CENTER}
            cy={CENTER}
            r={OUTER_RADIUS - 34}
            fill="none"
            stroke="transparent"
            strokeWidth={88}
            onPointerDown={onBackgroundPointerDown}
            style={{ cursor: 'crosshair' }}
          />

          {jobsToRender.flatMap((job) => {
            const lane = lanes.laneByJobId[job.id] ?? 0
            const radius = OUTER_RADIUS - lane * (LANE_THICKNESS + LANE_GAP)
            const isSelected = selectedJobId === job.id
            const segments = splitWrappedJob(job)

            return segments.map((segment, segmentIndex) => (
              <g key={`${job.id}-${segmentIndex}`}>
                <path
                  d={arcPath(radius, segment)}
                  className={isSelected ? 'radial-clock__arc radial-clock__arc--selected' : 'radial-clock__arc'}
                  aria-label={`Job: ${job.title}`}
                  stroke={job.color}
                  strokeWidth={isSelected ? LANE_THICKNESS + 2 : LANE_THICKNESS}
                  onPointerDown={(event) => onArcPointerDown(event, job.id)}
                  onPointerEnter={(event) =>
                    onArcPointerEnter(event, job.id, job.title, radius, segment)
                  }
                  onPointerMove={(event) =>
                    onArcPointerMove(event, job.id, job.title, radius, segment)
                  }
                  onPointerLeave={onArcPointerLeave}
                />
              </g>
            ))
          })}

          <line
            x1={markerStart.x}
            y1={markerStart.y}
            x2={markerEnd.x}
            y2={markerEnd.y}
            className="radial-clock__marker"
          />

          {selectedJobId &&
            jobsToRender
              .filter((job) => job.id === selectedJobId)
              .map((job) => {
                const lane = lanes.laneByJobId[job.id] ?? 0
                const radius = OUTER_RADIUS - lane * (LANE_THICKNESS + LANE_GAP)
                const startPoint = polarPoint(radius, job.startMinute)
                const endPoint = polarPoint(radius, job.endMinute)

                return (
                  <g key={`handles-${job.id}`}>
                    <circle
                      data-testid="handle-start"
                      cx={startPoint.x}
                      cy={startPoint.y}
                      r={8}
                      className="radial-clock__handle"
                      onPointerDown={(event) =>
                        onHandlePointerDown(event, job.id, 'resize-start', job.endMinute)
                      }
                    />
                    <circle
                      data-testid="handle-end"
                      cx={endPoint.x}
                      cy={endPoint.y}
                      r={8}
                      className="radial-clock__handle"
                      onPointerDown={(event) =>
                        onHandlePointerDown(event, job.id, 'resize-end', job.startMinute)
                      }
                    />
                  </g>
                )
              })}

          <circle cx={CENTER} cy={CENTER} r={56} className="radial-clock__core" />
          <text x={CENTER} y={CENTER - 8} textAnchor="middle" className="radial-clock__core-label">
            24H
          </text>
          <text
            x={CENTER}
            y={CENTER + 14}
            textAnchor="middle"
            className="radial-clock__core-timezone"
          >
            {timezone}
          </text>
        </svg>

        {hoverTooltip && hoveredTooltipJob && (
          <div
            data-testid="radial-clock-tooltip"
            className="radial-clock__tooltip"
            style={{
              left: `${hoverTooltip.x}px`,
              top: `${hoverTooltip.y}px`,
            }}
          >
            {hoveredTooltipJob.title}
          </div>
        )}
      </div>
    </section>
  )
}
