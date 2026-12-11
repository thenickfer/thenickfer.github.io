import { StarMark } from './StarMark'
import { useEffect, useState } from 'react'
import { useLenis } from 'lenis/react'
import { Link } from 'react-router-dom'

type NavItem =
  | { label: string; href: string; target: string; to?: undefined }
  | { label: string; to: string; href?: undefined; target?: undefined }

const navigation: readonly NavItem[] = [
  { label: 'Home', href: '#/', target: 'home' },
  { label: 'About', href: '#profile', target: 'profile' },
  { label: 'Research', href: '#research', target: 'research' },
  { label: 'Education', href: '#education', target: 'education' },
  { label: 'Experience', href: '#work', target: 'work' },
  { label: 'Current Work', to: '/current-work' },
  { label: 'Contact', href: '#contact', target: 'contact' },
]

export function SiteNav() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('home')
  const lenis = useLenis()

  useEffect(() => {
    if (!lenis) return
    if (menuOpen) lenis.stop()
    else lenis.start()
    return () => lenis.start()
  }, [lenis, menuOpen])

  useEffect(() => {
    const sections = navigation
      .map((item) => (item.target ? document.getElementById(item.target) : null))
      .filter((section): section is HTMLElement => section !== null)

    if (sections.length === 0) return

    const updateActiveSection = () => {
      const current = sections
        .filter((section) => section.getBoundingClientRect().top <= window.innerHeight * 0.4 && section.getBoundingClientRect().bottom > 0)
        .at(-1)
      setActiveSection(current?.id ?? 'home')
    }

    const observer = new IntersectionObserver(updateActiveSection, {
      rootMargin: '-68px 0px -55% 0px',
      threshold: [0, 0.1, 0.5],
    })

    sections.forEach((section) => observer.observe(section))
    updateActiveSection()

    return () => observer.disconnect()
  }, [])

  const handleNavigation = (event: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    event.preventDefault()
    const target = document.getElementById(targetId)
    if (!target) return

    if (lenis) {
      lenis.scrollTo(target)
    } else {
      target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }

    setMenuOpen(false)
  }

  const navigationLink = (item: NavItem) => {
    if (item.to !== undefined) {
      return (
        <Link
          key={item.label}
          className="site-nav-link font-mono text-xs uppercase tracking-[0.14em]"
          to={item.to}
          onClick={() => setMenuOpen(false)}
        >
          {item.label}
        </Link>
      )
    }

    const targetId = item.target
    return (
      <a
        key={item.label}
        className={`site-nav-link font-mono text-xs uppercase tracking-[0.14em] ${activeSection === targetId ? 'site-nav-link-active' : ''}`}
        href={item.href}
        aria-current={activeSection === targetId ? 'location' : undefined}
        onClick={(event) => handleNavigation(event, targetId)}
      >
        {item.label}
      </a>
    )
  }

  return (
    <nav aria-label="Primary navigation" className="site-nav content-wrap">
      <a className="flex items-center gap-3 text-sm font-semibold tracking-wide text-text-primary" href="#/" aria-label="Home">
        <StarMark className="h-4 w-4 text-accent" />
        <span>NCF / main page</span>
      </a>
      <div className="site-nav-links">
        {navigation.map(navigationLink)}
      </div>
      <button
        className="site-nav-menu-button"
        type="button"
        aria-expanded={menuOpen}
        aria-controls="mobile-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
        <span aria-hidden="true">{menuOpen ? '×' : 'Menu'}</span>
      </button>
      {menuOpen ? (
        <div id="mobile-navigation" className="site-nav-sheet" data-lenis-prevent>
          {navigation.map(navigationLink)}
        </div>
      ) : null}
    </nav>
  )
}
