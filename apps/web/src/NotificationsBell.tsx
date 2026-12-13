import React, { useEffect, useRef, useState } from 'react'
import { useStore } from './store.js'

export default function NotificationsBell() {
  const { engine, customerId, bump } = useStore()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const items = engine.listNotifications(customerId)
  const unread = engine.unreadNotifications(customerId)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  return (
    <div className="bell" ref={ref}>
      <button
        type="button"
        className="btn ghost small"
        onClick={() => {
          if (unread > 0) {
            engine.markNotificationsRead(customerId)
            bump()
          }
          setOpen((o) => !o)
        }}
      >
        {unread > 0 ? `\u{1F514} ${unread}` : '\u{1F514}'}
      </button>
      {open && (
        <div className="bell-menu card">
          <h3>Notifications</h3>
          {items.length === 0 && <p className="muted small">No notifications yet.</p>}
          {items.slice(0, 12).map((n) => (
            <div key={n.id} className="bell-item">
              <b className="small">{n.title}</b>
              <span className="muted small">{n.body}</span>
              <span className="muted small">
                {new Date(n.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
