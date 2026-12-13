import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ApexEngine, type ApexState, createDemoEngine } from '@apex/financial-core'

const STORAGE_KEY = 'apex-shared-state-v1'

interface StoreValue {
  engine: ApexEngine
  version: number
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

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(instance.engine.exportState()))
    } catch {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  }, [instance, version])

  const value = useMemo(
    () => ({
      engine: instance.engine,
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

const StoreCtx = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
