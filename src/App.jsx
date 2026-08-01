import { useRef, useEffect, useState } from 'react'
import ExerciseGuide3D from './ExerciseGuide3D'
import './App.css'

const SKELETON_CONNECTIONS = [
  [5, 6],
  [5, 7], [7, 9],
  [6, 8], [8, 10],
  [5, 11], [6, 12],
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
]

const EXERCISES = [
  { id: 'squat', label: 'Squat' },
  { id: 'bicep_curl', label: 'Bicep curl' },
  { id: 'arm_raise', label: 'Arm raise' },
]

// Points at your deployed backend. Falls back to localhost for local development.
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

// Reference guidance for correct starting/ending position per exercise.
// Keeps things simple and text-based rather than needing real reference photos.
const FORM_GUIDES = {
  squat: {
    title: 'Correct squat position',
    points: [
      'Feet shoulder-width apart, toes slightly out',
      'Lower until thighs are roughly parallel to the floor',
      'Keep knees tracking over your toes, not past them',
      'Chest up, back straight throughout',
    ],
  },
  bicep_curl: {
    title: 'Correct bicep curl position',
    points: [
      'Stand tall, elbow tucked close to your side',
      'Curl the weight up without swinging your shoulder',
      'Keep the elbow fixed in place — it should not drift forward or back',
      'Lower with control back to a full extension',
    ],
  },
  arm_raise: {
    title: 'Correct arm raise position',
    points: [
      'Start with arm relaxed at your side',
      'Raise straight up overhead, controlled',
      'Avoid shrugging your shoulder up toward your ear',
      'Lower slowly back to the starting position',
    ],
  },
}

const DEFAULT_REP_GOAL = 10

function App() {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const trailRef = useRef([]) // stores recent joint positions for the glow trail

  const [selectedExercise, setSelectedExercise] = useState('squat')
  const [result, setResult] = useState({ reps: 0, feedback: '', angle: 0, alert: false, keypoints: [] })
  const [displayedReps, setDisplayedReps] = useState(0)   // animated/tweened rep count shown on screen
  const [popKey, setPopKey] = useState(0)                  // bumps every rep to retrigger the pop animation
  const [summary, setSummary] = useState({ correct: 0, flagged: 0 })
  const [flaggedReps, setFlaggedReps] = useState([])
  const [personDetected, setPersonDetected] = useState(true)
  const [repGoal, setRepGoal] = useState(DEFAULT_REP_GOAL)
  const [lightboxImage, setLightboxImage] = useState(null)
  const [isRunning, setIsRunning] = useState(false)

  const SESSION_ID = 'react_session_1'
  const prevRepsRef = useRef(0)
  const isSendingRef = useRef(false) // guards against overlapping analyze-frame requests
  const prevFeedbackRef = useRef('')

  useEffect(() => {
    navigator.mediaDevices.getUserMedia({ video: true })
      .then((stream) => {
        if (videoRef.current) videoRef.current.srcObject = stream
      })
      .catch((err) => console.error("Webcam access denied or failed:", err))
  }, [])

  useEffect(() => {
    if (!isRunning) return
    const interval = setInterval(() => sendFrameToAPI(), 3500)
    return () => clearInterval(interval)
  }, [selectedExercise, isRunning])

  useEffect(() => {
    drawSkeleton(result.keypoints)
    setPersonDetected(result.keypoints && result.keypoints.length >= 17)
  }, [result.keypoints])

  // Animate the rep number counting up smoothly instead of snapping
  useEffect(() => {
    if (result.reps === prevRepsRef.current) return
    const from = displayedReps
    const to = result.reps
    const duration = 400
    const start = performance.now()

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1)
      setDisplayedReps(Math.round(from + (to - from) * progress))
      if (progress < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)

    setPopKey((k) => k + 1) // retrigger the pop scale animation
    prevRepsRef.current = result.reps
  }, [result.reps])

  // Track correct vs flagged rep counts whenever new feedback arrives, and refresh the gallery
  useEffect(() => {
    if (!result.feedback || result.feedback === prevFeedbackRef.current) return
    prevFeedbackRef.current = result.feedback

    if (result.feedback.startsWith('Incorrect')) {
      setSummary((s) => ({ ...s, flagged: s.flagged + 1 }))
      fetchFlaggedReps()
    } else if (result.feedback === 'Correct form!') {
      setSummary((s) => ({ ...s, correct: s.correct + 1 }))
    }
  }, [result.feedback])

  const fetchFlaggedReps = () => {
    fetch(`${API_BASE_URL}/flagged-reps/${SESSION_ID}`)
      .then((res) => res.json())
      .then((data) => setFlaggedReps(data.slice(0, 6)))
      .catch((err) => console.error('Could not load flagged reps:', err))
  }

  useEffect(() => {
    fetchFlaggedReps()
  }, [])

  const sendFrameToAPI = () => {
    if (isSendingRef.current) return // skip if a previous request hasn't finished yet
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    canvas.toBlob((blob) => {
      if (!blob) return
      const formData = new FormData()
      formData.append('file', blob, 'frame.jpg')
      formData.append('exercise', selectedExercise)
      formData.append('session_id', SESSION_ID)

      isSendingRef.current = true

      fetch(`${API_BASE_URL}/analyze-frame`, { method: 'POST', body: formData })
        .then((res) => res.json())
        .then((data) => {
          if (data.feedback) {
            console.log(`[REP ${data.reps}] exercise=${data.exercise} angle=${data.angle} feedback="${data.feedback}"`)
          }
          setResult((prevResult) => ({
            ...data,
            feedback: data.feedback || prevResult.feedback,
            alert: data.feedback ? data.alert : prevResult.alert,
          }))
        })
        .catch((err) => console.error('API request failed:', err))
        .finally(() => {
          isSendingRef.current = false
        })
    }, 'image/jpeg')
  }

  const handleToggleRun = () => {
    setIsRunning((prev) => !prev)
  }

  const handleReset = () => {
    const formData = new FormData()
    formData.append('session_id', SESSION_ID)
  

    fetch(`${API_BASE_URL}/reset-session`, { method: 'POST', body: formData })
      .then(() => {
        setResult({ reps: 0, feedback: '', angle: 0, alert: false, keypoints: [] })
        setDisplayedReps(0)
        setSummary({ correct: 0, flagged: 0 })
        prevRepsRef.current = 0
        prevFeedbackRef.current = ''
        trailRef.current = []
      })
      .catch((err) => console.error('Reset failed:', err))
  }

  const drawSkeleton = (keypoints) => {
    const video = videoRef.current
    const overlay = overlayCanvasRef.current
    if (!video || !overlay) return

    overlay.width = video.clientWidth
    overlay.height = video.clientHeight
    const ctx = overlay.getContext('2d')
    ctx.clearRect(0, 0, overlay.width, overlay.height)

    if (!keypoints || keypoints.length < 17) return

    const scaleX = video.clientWidth / video.videoWidth
    const scaleY = video.clientHeight / video.videoHeight

    // Keep a short trail of recent frames for a soft glow-trail effect
    trailRef.current.push(keypoints)
    if (trailRef.current.length > 4) trailRef.current.shift()

    trailRef.current.forEach((frameKeypoints, i) => {
      const fade = (i + 1) / trailRef.current.length // older frames = more faded
      ctx.fillStyle = `rgba(215, 245, 234, ${fade * 0.5})`
      frameKeypoints.forEach(([x, y]) => {
        if (x === 0 && y === 0) return
        ctx.beginPath()
        ctx.arc(x * scaleX, y * scaleY, 4, 0, 2 * Math.PI)
        ctx.fill()
      })
    })

    // Draw the crisp current-frame skeleton on top of the trail
    ctx.fillStyle = '#D7F5EA'
    keypoints.forEach(([x, y]) => {
      if (x === 0 && y === 0) return
      ctx.beginPath()
      ctx.arc(x * scaleX, y * scaleY, 5, 0, 2 * Math.PI)
      ctx.fill()
    })

    ctx.strokeStyle = '#FF6B4A'
    ctx.lineWidth = 3
    SKELETON_CONNECTIONS.forEach(([a, b]) => {
      const [xa, ya] = keypoints[a]
      const [xb, yb] = keypoints[b]
      if ((xa === 0 && ya === 0) || (xb === 0 && yb === 0)) return
      ctx.beginPath()
      ctx.moveTo(xa * scaleX, ya * scaleY)
      ctx.lineTo(xb * scaleX, yb * scaleY)
      ctx.stroke()
    })
  }

  const guide = FORM_GUIDES[selectedExercise]
  const progressPct = Math.min((result.reps / repGoal) * 100, 100)
  // Circumference for the progress ring (r=46)
  const ringCircumference = 2 * Math.PI * 46
  const ringOffset = ringCircumference - (progressPct / 100) * ringCircumference

  return (
    <div className="page">
      <div className="bg-shape bg-shape-1" aria-hidden="true" />
      <div className="bg-shape bg-shape-2" aria-hidden="true" />
      <div className="bg-shape bg-shape-3" aria-hidden="true" />

      <div className="brand">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="brand-icon">
          <path d="M12 21C12 21 4 15.5 4 9.5C4 6.5 6.5 4 9.5 4C11 4 12 5 12 5C12 5 13 4 14.5 4C17.5 4 20 6.5 20 9.5C20 15.5 12 21 12 21Z" fill="#FF6B4A" opacity="0.9"/>
        </svg>
        <span className="brand-name">Physio AI</span>
      </div>

      <p className="eyebrow">Your session</p>

      <nav className="tabs">
        {EXERCISES.map((ex) => (
          <button
            key={ex.id}
            className={`tab ${selectedExercise === ex.id ? 'tab-active' : ''}`}
            onClick={() => setSelectedExercise(ex.id)}
          >
            {ex.label}
          </button>
        ))}
      </nav>

      <div className="main-row">
        {/* Correct form reference card */}
        <aside className="guide-card">
          <p className="guide-title">{guide.title}</p>
          <ExerciseGuide3D exercise={selectedExercise} />
          <ul className="guide-list">
            {guide.points.map((point, i) => (
              <li key={i}>{point}</li>
            ))}
          </ul>
        </aside>

        <div className="camera-column">
          <div className={`camera-frame ${result.alert ? 'camera-frame-alert' : 'camera-frame-ok'}`}>
            <div className="camera-inner">
              <video ref={videoRef} autoPlay playsInline className="video" />
              <canvas ref={overlayCanvasRef} className="overlay" />

              {/* Breathing guide dot */}
              <div className="breathing-dot" title="Breathe with the pulse" />

              {!personDetected && (
                <div className="empty-state">
                  <p>Step into frame so we can see your full body</p>
                </div>
              )}
            </div>

            {/* Progress ring, top-right corner of the camera */}
            <svg className="progress-ring" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="46" className="progress-ring-bg" />
              <circle
                cx="50" cy="50" r="46"
                className="progress-ring-fill"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
          </div>

          <canvas ref={canvasRef} style={{ display: 'none' }} />

          <div className="hero-stat">
            <span key={popKey} className="hero-number hero-pop">{displayedReps}</span>
            <span className="hero-label">
              / <input
                  type="number"
                  min="1"
                  max="999"
                  className="goal-input"
                  value={repGoal}
                  onChange={(e) => setRepGoal(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Rep goal"
                /> reps
            </span>
            <button className="reset-btn" onClick={handleToggleRun} aria-label={isRunning ? 'Stop session' : 'Start session'}>
              {isRunning ? 'Stop' : 'Start'}
            </button>
            <button className="reset-btn" onClick={handleReset} aria-label="Reset reps">
              Reset
            </button>
          </div>

          <p className="angle-line">Angle {result.angle}°</p>

          <p className={`feedback ${result.alert ? 'feedback-alert' : 'feedback-ok'}`}>
            {result.feedback || 'Get into position and begin your first rep.'}
          </p>

          {/* Session summary */}
          <div className="summary-row">
            <span className="summary-pill summary-good">{summary.correct} correct</span>
            <span className="summary-pill summary-bad">{summary.flagged} flagged</span>
          </div>
        </div>

        {result.alert && (
          <div className="side-alert" role="alert">
            <span className="side-alert-icon">!</span>
            <div>
              <p className="side-alert-title">Form alert</p>
              <p className="side-alert-text">{result.feedback}</p>
            </div>
          </div>
        )}
      </div>

      {/* Flagged reps gallery */}
      {flaggedReps.length > 0 && (
        <section className="gallery">
          <p className="gallery-title">Recent flagged reps</p>
          <div className="gallery-strip">
            {flaggedReps.map((rep) => (
              <figure
                key={rep.id}
                className="gallery-item"
                onClick={() => setLightboxImage(rep)}
                role="button"
                tabIndex={0}
              >
                <img src={rep.image_url} alt={`Rep ${rep.rep_number} - ${rep.issue}`} />
                <figcaption>{rep.issue}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Lightbox for viewing a flagged rep image full-size */}
      {lightboxImage && (
        <div className="lightbox" onClick={() => setLightboxImage(null)}>
          <button className="lightbox-close" onClick={() => setLightboxImage(null)} aria-label="Close">
            ×
          </button>
          <img
            src={lightboxImage.image_url}
            alt={lightboxImage.issue}
            className="lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="lightbox-caption">
            {lightboxImage.exercise} · rep {lightboxImage.rep_number} — {lightboxImage.issue}
          </p>
        </div>
      )}
    </div>
  )
}

export default App
