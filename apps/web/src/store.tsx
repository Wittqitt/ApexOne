import React, { createContext, useContext, useMemo, useState } from 'react'
import { ApexEngine, createDemoEngine } from '@apex/financial-core'

interface StoreValue {
  engine: ApexEngine
  customerId: string
  version: number
  bump: () => void
  reset: () => void
}

const StoreCtx = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [instance, setInstance] = useState(() => createDemoEngine())
  const [version, setVersion] = useState(0)
  const value = useMemo(
    () => ({
      engine: instance.engine,
      customerId: instance.customerId,
      version,
      bump: () => setVersion((v) => v + 1),
      reset: () => {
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
