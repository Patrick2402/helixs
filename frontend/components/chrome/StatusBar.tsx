'use client'

import { useEffect, useState } from 'react'

type Props = {
  openCount:  number
  critCount:  number
  highCount:  number
  acctTotal:  number
  acctScan:   number
  userEmail:  string
}

export default function StatusBar({ openCount, critCount, highCount, acctTotal, acctScan, userEmail }: Props) {
  const [utc, setUtc] = useState('')

  useEffect(() => {
    function tick() {
      setUtc(new Date().toUTCString().split(' ').slice(4, 5)[0] ?? '')
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="tx-status">
      <div className="tx-status-cell">
        <span className="ok">●</span>
        <span>HELIXS-SCANNER · CONNECTED</span>
      </div>
      <div className="tx-status-cell">
        <span style={{ color: 'var(--c-fg-4)' }}>ACCT</span>
        <strong>{acctScan}/{acctTotal}</strong>
        <span style={{ color: 'var(--c-fg-4)' }}>SCANNED</span>
      </div>
      <div className="tx-status-cell">
        <span style={{ color: 'var(--c-fg-4)' }}>OPEN</span>
        <strong>{openCount}</strong>
        {critCount > 0 && <span className="warn">· {critCount}C</span>}
        {highCount > 0 && <span style={{ color: 'var(--c-high)' }}>· {highCount}H</span>}
      </div>
      <div className="tx-status-cell right">
        <span style={{ color: 'var(--c-fg-4)' }}>OP</span>
        <strong>{userEmail}</strong>
      </div>
      <div className="tx-status-cell">
        <span style={{ color: 'var(--c-fg-4)' }}>BUILD</span>
        <strong>v0.4.2-alpha</strong>
      </div>
      {utc && (
        <div className="tx-status-cell">
          <span style={{ color: 'var(--c-fg-4)' }}>UTC</span>
          <strong>{utc}</strong>
        </div>
      )}
    </div>
  )
}
