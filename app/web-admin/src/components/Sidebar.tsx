import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { api } from '../api/client'
import Icon, { type IconName } from './Icon'
import Logo from './Logo'
import { useAuth } from '../auth/AuthContext'
import { initials } from '../lib/format'
import './Sidebar.css'
import { Avatar, AvatarFallback } from '@/components/shadcn/avatar'

interface NavItem {
  to: string
  label: string
  icon: IconName
  badge?: number
  /** Only these Part-Time roles see the item. */
  roles?: string[]
}

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: 'grid' },
      { to: '/tasks', label: 'Tasks', icon: 'tasks' },
      { to: '/applications', label: 'Applications', icon: 'file' },
      { to: '/timesheets', label: 'Timesheets', icon: 'clock' },
      { to: '/routes', label: 'Routes', icon: 'pin' },
      { to: '/payments', label: 'Payments', icon: 'card' },
      { to: '/withdrawals', label: 'Withdrawals', icon: 'lock' },
      { to: '/messages', label: 'Messages', icon: 'mail' },
      { to: '/disputes', label: 'Disputes', icon: 'alert' },
      { to: '/mart', label: 'Mart', icon: 'inbox' },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/workers', label: 'Partimers', icon: 'users' },
      { to: '/verification', label: 'Verification', icon: 'shield' },
      { to: '/identity', label: 'Identity checks', icon: 'lock' },
      // Part-Time's own staff: added and managed by a Part-Time admin.
      { to: '/staff-access', label: 'Staff access', icon: 'key', roles: ['SUPER_ADMIN'] },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/reports', label: 'Reports', icon: 'chart' },
      { to: '/settings?tab=categories', label: 'Categories & tiers', icon: 'tag' },
      { to: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
]

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  TASK_MANAGER: 'Task Manager',
  HR_ADMIN: 'Verification Admin',
  WORKER: 'Partimer',
}

/** Task chats waiting on a staff reply, for the Messages badge. Checked every 30 seconds. */
function useWaitingMessages(enabled: boolean): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let live = true
    const check = () =>
      api
        .taskChatSummary()
        .then((s) => live && setN(s.awaiting))
        .catch(() => undefined)
    void check()
    const t = setInterval(check, 30_000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [enabled])
  return n
}

export default function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { user } = useAuth()
  const waitingMessages = useWaitingMessages(!!user)

  return (
    <aside className={`side ${open ? 'open' : ''}`}>
      <div className="brand">
        <Logo size={22} ground="dark" />
      </div>

      <nav aria-label="Primary">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="navlabel">{g.label}</div>
            {g.items.filter((item) => (!item.roles || (user && item.roles.includes(user.role)))).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
                onClick={onNavigate}
              >
                <Icon name={item.icon} />
                {item.label}
                {(item.to === '/messages' ? waitingMessages : item.badge) ? (
                  <span className="badge">{item.to === '/messages' ? waitingMessages : item.badge}</span>
                ) : null}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="userbox">
        <Avatar className="avatar">
          <AvatarFallback>{user ? initials(user.name) : 'AZ'}</AvatarFallback>
        </Avatar>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.name ?? 'Admin'}</div>
          <div style={{ fontSize: 11, color: 'var(--rail-muted)' }}>
            {user ? ROLE_LABEL[user.role] ?? user.role : '—'}
            {user?.location ? ` · ${user.location}` : ''}
          </div>
        </div>
      </div>
    </aside>
  )
}
