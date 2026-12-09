import { useEffect } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '../../stores/themeStore'
import { cn } from '../../lib/utils'

interface Props {
  className?: string
}

export function ThemeToggle({ className }: Props) {
  const theme = useThemeStore((s) => s.theme)
  const toggle = useThemeStore((s) => s.toggleTheme)
  const dark = theme === 'dark'

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  }, [dark])

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        'inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors',
        'border-navy-200 bg-white text-navy-700 hover:border-royal-500 hover:text-royal-600',
        'dark:border-slate-600 dark:bg-slate-800 dark:text-amber-300 dark:hover:border-amber-400 dark:hover:text-amber-200',
        className,
      )}
      aria-label={dark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      title={dark ? 'Mode terang' : 'Mode gelap'}
    >
      {dark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
    </button>
  )
}

export default ThemeToggle
