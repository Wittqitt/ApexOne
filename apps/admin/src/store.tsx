import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ApexEngine, type ApexState, createDemoEngine } from '@apex/financial-core'

const STORAGE_KEY = 'apex-shared-state-v1'

interface StoreValue {
  engine: ApexEngine
  version: number
  ready: boolean
  syncStatus: 'connecting' | 'connected' | 'offline'
  bump: () => void
  reset: () => void
}

function restore(): { engine: ApexEngine } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as ApexState
      return { engine: ApexEngine.fromState(parsed) }
    }
  } catch {
    window.localStorage.removeItem(STORAGE_KEY)
  }
  return { engine: createDemoEngine().engine }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [instance, setInstance] = useState(restore)
  const [version, setVersion] = useState(0)
  const [ready, setReady] = useState(false)
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting')
  const remoteSnapshot = useRef<string | null>(null)

  useEffect(() => {
    try {
      const snapshot = JSON.stringify(instance.engine.exportState())
      window.localStorage.setItem(STORAGE_KEY, snapshot)
      if (!ready || !remoteSnapshot.current || snapshot === remoteSnapshot.current) return
      void fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: JSON.parse(snapshot) as ApexState }),
      }).then(async (response) => {
        if (!response.ok) { setSyncStatus('offline'); return }
        const result = await response.json()
        if (result.state) remoteSnapshot.current = JSON.stringify(result.state)
        setSyncStatus('connected')
      }).catch(() => setSyncStatus('offline'))
    } catch {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  }, [instance, version, ready])

  useEffect(() => {
    let active = true
    const applyRemoteState = (state: ApexState) => {
      const engine = ApexEngine.fromState(state)
      remoteSnapshot.current = JSON.stringify(engine.exportState())
      setInstance({ engine })
    }

    const bootstrap = async () => {
      try {
        const response = await fetch('/api/state')
        if (!response.ok) throw new Error('Shared state API unavailable')
        setSyncStatus('connected')
        const payload = await response.json()
        if (payload.state) applyRemoteState(payload.state as ApexState)
        if (!active) return
        const stream = new EventSource('/api/state/events')
        stream.addEventListener('state', (event) => {
          try {
            const update = JSON.parse((event as MessageEvent).data)
            if (active && update.state) {
              applyRemoteState(update.state as ApexState)
              setSyncStatus('connected')
            }
          } catch { /* ignore malformed state event */ }
        })
        stream.onopen = () => { if (active) setSyncStatus('connected') }
        stream.onerror = () => { if (active) setSyncStatus('offline') }
        const closeStream = () => stream.close()
        window.addEventListener('beforeunload', closeStream, { once: true })
      } catch {
        // Keep the local demo state when the shared development API is unavailable.
        if (active) setSyncStatus('offline')
      } finally {
        if (active) setReady(true)
      }
    }
    void bootstrap()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const syncSharedState = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || event.key !== STORAGE_KEY) return
      try {
        const engine = event.newValue
          ? ApexEngine.fromState(JSON.parse(event.newValue) as ApexState)
          : createDemoEngine().engine
        setInstance({ engine })
        setVersion((value) => value + 1)
      } catch {
        return
      }
    }
    window.addEventListener('storage', syncSharedState)
    return () => window.removeEventListener('storage', syncSharedState)
  }, [])

  const value = useMemo(
    () => ({
      engine: instance.engine,
      version,
      ready,
      syncStatus,
      bump: () => setVersion((v) => v + 1),
      reset: () => {
        window.localStorage.removeItem(STORAGE_KEY)
        setInstance(createDemoEngine())
        setVersion((v) => v + 1)
      },
    }),
    [instance, version, ready, syncStatus],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

const StoreCtx = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
