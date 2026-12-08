import { useEffect, useState } from 'react'

function formatClockTime(date: Date): string {
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function formatClockDate(date: Date): string {
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date)
}

export function SidebarClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="sidebar-clock" aria-label="Canlı saat ve tarih">
      <span className="sidebar-clock-time tabular">{formatClockTime(now)}</span>
      <span className="sidebar-clock-date">{formatClockDate(now)}</span>
    </div>
  )
}
