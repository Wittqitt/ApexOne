import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ApexEngine, type ApexState, type OnboardingProfile, createDemoEngine } from '@apex/financial-core'

const STATE_KEY = 'apex-shared-state-v1'
const SESSION_KEY = 'apex-web-session-v1'

export type AuthStatus = 'home' | 'pending-review' | 'rejected' | 'active'

interface StoreValue {
  engine: ApexEngine
  customerId: string
  authUser: { id: string; email: string; status: string } | null
  status: AuthStatus
  ready: boolean
  syncStatus: 'connecting' | 'connected' | 'offline'
  version: number
  bump: () => void
  signIn: (email: string, password: string, totp?: string) => void
  signUp: (profile: OnboardingProfile, password: string, agreements: string[]) => void
  checkApplication: () => void
  signOut: () => void
  reset: () => void
}

function loadSharedState(): ApexEngine {
  try {
    const raw = window.localStorage.getItem(STATE_KEY)
    if (raw) {
      const engine = ApexEngine.fromState(JSON.parse(raw) as ApexState)
      for (const customer of engine.allCustomers()) {
        if (customer.dateOfBirth) customer.dateOfBirth = undefined
        if (customer.twoFactorEnabled) engine.setTwoFactor(customer.id, false)
      }
      return engine
    }
  } catch {
    window.localStorage.removeItem(STATE_KEY)
  }
  return createDemoEngine().engine
}

function statusFor(engine: ApexEngine, customerId: string | null): AuthStatus {
  if (!customerId) return 'home'
  try {
    const c = engine.customer(customerId)
    return c.status === 'active' ? 'active' : c.status === 'pending-review' ? 'pending-review' : 'rejected'
  } catch {
    return 'home'
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [instance, setInstance] = useState(() => ({ engine: loadSharedState() }))
  const [customerId, setCustomerId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_KEY) || null
    } catch {
      return null
    }
  })
  const [version, setVersion] = useState(0)
  const [authUser, setAuthUser] = useState<{ id: string; email: string; status: string } | null>(null)
  const [ready, setReady] = useState(false)
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting')
  const remoteSnapshot = useRef<string | null>(null)
  const provisionedFor = useRef<string | null>(null)
  const status = statusFor(instance.engine, customerId)

  useEffect(() => {
    if (!authUser) return
    const email = authUser.email.trim().toLowerCase()
    const existing = instance.engine.allCustomers().find((c) => c.email.toLowerCase() === email)
    if (existing) {
      provisionedFor.current = email
      setCustomerId(existing.id)
      return
    }
    if (provisionedFor.current === email) return
    provisionedFor.current = email
    const name = authUser.email
      .split('@')[0]
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') || 'Apex Customer'
    const created = instance.engine.registerCustomer(name, authUser.email)
    setCustomerId(created.id)
    setVersion((v) => v + 1)
  }, [authUser, instance])

  useEffect(() => {
    let active = true
    void fetch('/api/auth/session', { credentials: 'same-origin', signal: AbortSignal.timeout(8_000) })
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json()
        if (active && payload.authenticated && payload.user?.id && payload.user?.email) {
          setAuthUser(payload.user)
        }
      })
      .catch(() => { /* Auth is optional until the local identity provider and database are configured. */ })
    return () => { active = false }
  }, [])

  useEffect(() => {
    try {
      const snapshot = JSON.stringify(instance.engine.exportState())
      window.localStorage.setItem(STATE_KEY, snapshot)
      if (customerId) window.sessionStorage.setItem(SESSION_KEY, customerId)
      else window.sessionStorage.removeItem(SESSION_KEY)
      if (!ready || snapshot === remoteSnapshot.current) return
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
      window.localStorage.removeItem(STATE_KEY)
    }
  }, [instance, version, customerId, ready])

  useEffect(() => {
    let active = true
    const applyRemoteState = (state: ApexState) => {
      const engine = ApexEngine.fromState(state)
      for (const customer of engine.allCustomers()) {
        if (customer.twoFactorEnabled) engine.setTwoFactor(customer.id, false)
      }
      remoteSnapshot.current = JSON.stringify(engine.exportState())
      setInstance({ engine })
    }

    const bootstrap = async () => {
      try {
        const response = await fetch('/api/state', { signal: AbortSignal.timeout(8_000) })
        if (!response.ok) throw new Error('Shared state API unavailable')
        setSyncStatus('connected')
        let payload = await response.json()
        if (!payload.state) {
          const initialized = await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: instance.engine.exportState() }),
            signal: AbortSignal.timeout(8_000),
          })
          if (!initialized.ok) throw new Error('Unable to initialize shared state')
          payload = await initialized.json()
        }
        if (!active || !payload.state) return
        applyRemoteState(payload.state as ApexState)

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
        // Local storage remains the fallback when the shared development API is unavailable.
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
      if (event.storageArea !== window.localStorage || event.key !== STATE_KEY) return
      try {
        const engine = event.newValue
          ? ApexEngine.fromState(JSON.parse(event.newValue) as ApexState)
          : createDemoEngine().engine
        for (const customer of engine.allCustomers()) {
          if (customer.twoFactorEnabled) engine.setTwoFactor(customer.id, false)
        }
        setInstance({ engine })
        setVersion((value) => value + 1)
      } catch {
        return
      }
    }
    window.addEventListener('storage', syncSharedState)
    return () => window.removeEventListener('storage', syncSharedState)
  }, [])

  const value = useMemo<StoreValue>(
    () => ({
      engine: instance.engine,
      customerId: customerId as string,
      authUser,
      status,
      ready,
      syncStatus,
      version,
      bump: () => setVersion((v) => v + 1),
      signIn: (email, password, totp) => {
        const customer = instance.engine.authenticate(email.trim(), password, totp)
        setCustomerId(customer.id)
      },
      signUp: (profile, password, agreements) => {
        const customer = instance.engine.submitApplication(profile, password, agreements)
        setCustomerId(customer.id)
      },
      checkApplication: () => {
        try {
          const raw = window.localStorage.getItem(STATE_KEY)
          if (!raw) return
          const engine = ApexEngine.fromState(JSON.parse(raw) as ApexState)
          setInstance({ engine })
        } catch {
          return
        }
      },
      signOut: () => {
        if (authUser) {
          const csrfPair = document.cookie.split('; ').find((part) => /^(?:__Host-)?apex_csrf=/.test(part))
          const csrfToken = csrfPair?.slice(csrfPair.indexOf('=') + 1)
          if (csrfToken) {
            void fetch('/api/auth/logout', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'X-CSRF-Token': decodeURIComponent(csrfToken) },
            }).finally(() => {
              setAuthUser(null)
              setCustomerId(null)
              window.location.assign('/api/auth/logout')
            })
          } else {
            setAuthUser(null)
            setCustomerId(null)
            window.location.assign('/api/auth/logout')
          }
          return
        }
        setCustomerId(null)
      },
      reset: () => {
        window.localStorage.removeItem(STATE_KEY)
        window.sessionStorage.removeItem(SESSION_KEY)
        setInstance({ engine: createDemoEngine().engine })
        setCustomerId(null)
        setVersion((v) => v + 1)
      },
    }),
    [instance, version, customerId, authUser, status, ready, syncStatus],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

const StoreCtx = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
