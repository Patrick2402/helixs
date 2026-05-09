'use client'

import { useEffect, useState, useRef } from 'react'

function scoreColor(s: number): string {
  if (s >= 80) return '#22c55e'
  if (s >= 60) return '#f59e0b'
  if (s >= 40) return '#f97316'
  return '#f43f5e'
}

function scoreLabel(s: number): string {
  if (s >= 80) return 'GOOD'
  if (s >= 60) return 'FAIR'
  if (s >= 40) return 'POOR'
  return 'CRITICAL'
}

export default function SecurityScore({ score }: { score: number }) {
  const [val, setVal] = useState(0)
  const frameRef = useRef<number>(0)

  useEffect(() => {
    const start = performance.now()
    const duration = 1000

    function tick(now: number) {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setVal(Math.round(eased * score))
      if (t < 1) frameRef.current = requestAnimationFrame(tick)
    }

    frameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameRef.current)
  }, [score])

  const size = 148
  const strokeWidth = 8
  const r = (size - strokeWidth * 2) / 2
  const cx = size / 2
  const cy = size / 2
  const circ = 2 * Math.PI * r
  const offset = circ - (val / 100) * circ
  const color = scoreColor(score)
  const label = scoreLabel(score)

  return (
    <div className="card" style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 20px 20px',
      gap: '2px',
    }}>
      <p style={{
        fontSize: '10px',
        fontWeight: 600,
        color: 'var(--text-3)',
        letterSpacing: '0.12em',
        marginBottom: '10px',
        textTransform: 'uppercase',
      }}>
        Security Score
      </p>

      <div style={{ position: 'relative', width: `${size}px`, height: `${size}px` }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          style={{ transform: 'rotate(-90deg)' }}
        >
          <defs>
            <filter id="score-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur"/>
              <feMerge>
                <feMergeNode in="blur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
          </defs>

          {/* Track */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={strokeWidth}
          />

          {/* Fill arc */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            filter="url(#score-glow)"
            style={{ transition: 'stroke-dashoffset 0.05s linear, stroke 0.4s ease' }}
          />
        </svg>

        {/* Center */}
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <span style={{
            fontFamily: 'var(--font-outfit)',
            fontSize: '44px',
            fontWeight: 700,
            color,
            lineHeight: 1,
            letterSpacing: '-0.02em',
            transition: 'color 0.4s ease',
          }}>
            {val}
          </span>
          <span style={{
            fontSize: '9px',
            fontWeight: 700,
            color,
            letterSpacing: '0.12em',
            marginTop: '4px',
            opacity: 0.8,
            transition: 'color 0.4s ease',
          }}>
            {label}
          </span>
        </div>
      </div>

      <p style={{
        fontSize: '11px',
        color: 'var(--text-3)',
        textAlign: 'center',
        marginTop: '6px',
      }}>
        Based on open findings
      </p>
    </div>
  )
}
