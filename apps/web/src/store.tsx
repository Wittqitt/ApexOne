import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ApexEngine, type ApexState, createDemoEngine } from '@apex/financial-core'

const STORAGE_KEY = 'apex-web-state-v1'

interface StoreValue {
  engine: ApexEngine
  customerId: string
  version: number
  bump: () => void
  reset: () => void
}

const StoreCtx = createContext<StoreValue | null>(null)

function restore(): { engine: ApexEngine; customerId: string } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as ApexState & { customerId: string }
      const engine = ApexEngine.fromState(parsed)
      if (engine.customer(parsed.customerId)) return { engine, customerId: parsed.customerId }
    }
  } catch {
    window.localStorage.removeItem(STORAGE_KEY)
  }
  return createDemoEngine()
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [instance, setInstance] = useState(restore)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...instance.engine.exportState(), customerId: instance.customerId }))
    } catch {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  }, [instance, version])

  const value = useMemo(
    () => ({
      engine: instance.engine,
      customerId: instance.customerId,
      version,
      bump: () => setVersion((v) => v + 1),
      reset: () => {
        window.localStorage.removeItem(STORAGE_KEY)
        setInstance(createDemoEngine())
        setVersion((v) => v + 1)
      },
    }),
    [instance, version],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
