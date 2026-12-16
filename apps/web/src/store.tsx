import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ApexEngine, type ApexState, type OnboardingProfile, createDemoEngine } from '@apex/financial-core'

const STATE_KEY = 'apex-shared-state-v1'
const SESSION_KEY = 'apex-web-session-v1'

export type AuthStatus = 'home' | 'pending-review' | 'rejected' | 'active'

interface StoreValue {
  engine: ApexEngine
  customerId: string
  status: AuthStatus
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
    if (raw) return ApexEngine.fromState(JSON.parse(raw) as ApexState)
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
      return window.localStorage.getItem(SESSION_KEY) || null
    } catch {
      return null
    }
  })
  const [version, setVersion] = useState(0)
  const status = statusFor(instance.engine, customerId)

  useEffect(() => {
    try {
      window.localStorage.setItem(STATE_KEY, JSON.stringify(instance.engine.exportState()))
      if (customerId) window.localStorage.setItem(SESSION_KEY, customerId)
      else window.localStorage.removeItem(SESSION_KEY)
    } catch {
      window.localStorage.removeItem(STATE_KEY)
    }
  }, [instance, version, customerId])

  const value = useMemo<StoreValue>(
    () => ({
      engine: instance.engine,
      customerId: customerId as string,
      status,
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
      signOut: () => setCustomerId(null),
      reset: () => {
        window.localStorage.removeItem(STATE_KEY)
        window.localStorage.removeItem(SESSION_KEY)
        setInstance({ engine: createDemoEngine().engine })
        setCustomerId(null)
        setVersion((v) => v + 1)
      },
    }),
    [instance, version, customerId, status],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

const StoreCtx = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
