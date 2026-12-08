import { useEffect, useMemo, useState } from 'react'

const WEEKDAYS_TR = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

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

function formatMonthTitle(year: number, month: number): string {
  return new Intl.DateTimeFormat('tr-TR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month, 1))
}

interface CalendarCell {
  key: string
  day: number | null
  isWeekend: boolean
}

export function SidebarClock() {
  const [now, setNow] = useState(() => new Date())
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  const todayYear = now.getFullYear()
  const todayMonth = now.getMonth()
  const todayDay = now.getDate()

  const cells = useMemo<CalendarCell[]>(() => {
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay()
    // Pazartesi = 0 ... Pazar = 6
    const leadingBlanks = (firstDayJs + 6) % 7
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

    const list: CalendarCell[] = []
    for (let i = 0; i < leadingBlanks; i += 1) {
      list.push({ key: `blank-${i}`, day: null, isWeekend: false })
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const colIndex = (leadingBlanks + day - 1) % 7
      list.push({
        key: `${viewYear}-${viewMonth}-${day}`,
        day,
        isWeekend: colIndex >= 5,
      })
    }
    return list
  }, [viewYear, viewMonth])

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function handleJumpToday() {
    setViewYear(todayYear)
    setViewMonth(todayMonth)
  }

  return (
    <div className="sidebar-clock" aria-label="Canlı saat ve mini takvim">
      <div className="sidebar-clock-head">
        <span className="sidebar-clock-time tabular">{formatClockTime(now)}</span>
        <span className="sidebar-clock-date">{formatClockDate(now)}</span>
      </div>

      <div className="mini-cal">
        <div className="mini-cal-header">
          <button
            type="button"
            className="mini-cal-title"
            title="Bugünün ayına dön"
            onClick={handleJumpToday}
          >
            {formatMonthTitle(viewYear, viewMonth)}
          </button>
          <div className="mini-cal-nav">
            <button
              type="button"
              className="mini-cal-btn"
              aria-label="Önceki ay"
              onClick={handlePrevMonth}
            >
              ‹
            </button>
            <button
              type="button"
              className="mini-cal-btn"
              aria-label="Sonraki ay"
              onClick={handleNextMonth}
            >
              ›
            </button>
          </div>
        </div>

        <div className="mini-cal-grid mini-cal-weekdays">
          {WEEKDAYS_TR.map((wd) => (
            <span key={wd} className="mini-cal-wd">
              {wd}
            </span>
          ))}
        </div>

        <div className="mini-cal-grid tabular">
          {cells.map((cell) => {
            const isToday =
              cell.day !== null &&
              viewYear === todayYear &&
              viewMonth === todayMonth &&
              cell.day === todayDay

            return (
              <span
                key={cell.key}
                className={`mini-cal-day ${
                  cell.day === null ? 'mini-cal-day--empty' : ''
                } ${cell.isWeekend ? 'mini-cal-day--weekend' : ''} ${
                  isToday ? 'mini-cal-day--today' : ''
                }`}
              >
                {cell.day ?? ''}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}
