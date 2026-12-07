import { THEMES } from '../themes'
import type { ThemeId } from '../themes'

interface ThemeSwitcherProps {
  theme: ThemeId
  onChange: (theme: ThemeId) => void
  compact?: boolean
}

export function ThemeSwitcher({ theme, onChange, compact = false }: ThemeSwitcherProps) {
  return (
    <div
      className={`theme-switcher ${compact ? 'theme-switcher--compact' : ''}`}
      role="group"
      aria-label="Renk teması seçimi"
    >
      {!compact && <span className="theme-switcher-label">Tema</span>}
      <div className="theme-swatch-row">
        {THEMES.map((item) => {
          const isActive = item.id === theme
          return (
            <button
              key={item.id}
              type="button"
              className={`theme-swatch-btn ${isActive ? 'theme-swatch-btn--active' : ''}`}
              title={item.name}
              aria-label={`${item.name} teması`}
              aria-pressed={isActive}
              onClick={() => onChange(item.id)}
            >
              <span
                className="theme-swatch-dot"
                style={{
                  background: `linear-gradient(135deg, ${item.swatches[0]} 0%, ${item.swatches[1]} 100%)`,
                }}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
