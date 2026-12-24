import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  ClipboardCheck,
  FileSignature,
  FileText,
  GitBranch,
  Info,
} from 'lucide-react'
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../api/workflow'
import { useAuth } from '../context/useAuth'
import { formatDateTime } from '../utils/documentBadges'

const TYPE_ICONS = {
  Approval: { icon: GitBranch, style: 'bg-amber-100 text-amber-700' },
  Signature: { icon: FileSignature, style: 'bg-emerald-100 text-emerald-700' },
  Task: { icon: ClipboardCheck, style: 'bg-sky-100 text-sky-700' },
  Document: { icon: FileText, style: 'bg-indigo-100 text-indigo-700' },
  System: { icon: Info, style: 'bg-slate-100 text-slate-600' },
}

export default function NotificationBell() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const panelRef = useRef(null)

  const [open, setOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)

  // Fetch unread count per active user + 15s polling + instant event sync
  useEffect(() => {
    if (!user?.id) return
    let active = true

    const fetchUnread = () => {
      getUnreadNotificationCount()
        .then((count) => {
          if (active) setUnreadCount(count)
        })
        .catch(() => {
          // ignore transient polling errors
        })
    }

    fetchUnread()
    const intervalId = window.setInterval(fetchUnread, 15000)
    window.addEventListener('dgk:notifications-updated', fetchUnread)

    return () => {
      active = false
      window.clearInterval(intervalId)
      window.removeEventListener('dgk:notifications-updated', fetchUnread)
    }
  }, [user?.id])

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const handleToggle = () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (nextOpen) {
      setLoading(true)
      getNotifications(25)
        .then((data) => {
          setItems(data.items || [])
          setUnreadCount(data.unreadCount ?? 0)
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    }
  }

  const handleNotificationClick = async (item) => {
    if (!item.isRead) {
      try {
        await markNotificationAsRead(item.id)
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
        )
        setUnreadCount((c) => Math.max(0, c - 1))
        window.dispatchEvent(new Event('dgk:notifications-updated'))
      } catch {
        // continue navigation anyway
      }
    }
    setOpen(false)
    if (item.actionUrl) {
      navigate(item.actionUrl)
    }
  }

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead()
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })))
      setUnreadCount(0)
      window.dispatchEvent(new Event('dgk:notifications-updated'))
    } catch {
      // ignore
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={handleToggle}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-dgk-accent/50 hover:bg-slate-50 hover:text-dgk-navy"
        aria-label="Bildirişlər"
        title="Bildirişlər"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-dgk-navy">Bildirişlər</h3>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} oxunmamış bildiriş` : 'Bütün bildirişlər oxunub'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-dgk-accent hover:bg-sky-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Hamısını oxu
              </button>
            )}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">Bildirişlər yüklənir...</div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Hazırda bildiriş yoxdur.
              </div>
            ) : (
              items.map((item) => {
                const meta = TYPE_ICONS[item.type] || TYPE_ICONS.System
                const Icon = meta.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      item.isRead ? 'bg-white' : 'bg-sky-50/50'
                    }`}
                  >
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.style}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-xs font-bold ${item.isRead ? 'text-slate-700' : 'text-dgk-navy'}`}>
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-dgk-accent" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{item.message}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
