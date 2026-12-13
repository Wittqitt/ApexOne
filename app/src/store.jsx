import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import {
  FX_PAIRS,
  FUND,
  RETIREMENT_ACCOUNTS,
  SEED_STOCK_POSITIONS,
  STOCKS,
  seedHistory,
} from './data.js'

const STORAGE_KEY = 'apex-one-state-v1'

function initialState() {
  return {
    cash: 25000,
    fund: { shares: 402.1, invested: 10000, navHistory: seedHistory(24.0, 12) },
    positions: SEED_STOCK_POSITIONS,
    fxPositions: [],
    retirement: RETIREMENT_ACCOUNTS,
    activity: [
      { id: 'a1', ts: Date.now() - 86400000 * 3, text: 'Invested $10,000 in Apex Endowment Fund', kind: 'fund' },
      { id: 'a2', ts: Date.now() - 86400000 * 9, text: 'Bought 12 shares of VOO', kind: 'brokerage' },
      { id: 'a3', ts: Date.now() - 86400000 * 21, text: '401(k) rollover of $9,210 to Traditional IRA completed', kind: 'retirement' },
    ],
    history: seedHistory(64000, 60),
  }
}

let seq = 1
function log(state, text, kind) {
  return [{ id: 'e' + seq++, ts: Date.now(), text, kind }, ...state.activity].slice(0, 50)
}

function reducer(state, action) {
  switch (action.type) {
    case 'FUND_INVEST': {
      const { amount } = action
      if (amount < FUND.minimum || amount > state.cash) return state
      const shares = amount / FUND.nav
      return {
        ...state,
        cash: state.cash - amount,
        fund: { ...state.fund, shares: state.fund.shares + shares, invested: state.fund.invested + amount },
        activity: log(state, `Invested $${amount.toLocaleString()} in ${FUND.name}`, 'fund'),
      }
    }
    case 'FUND_REDEEM': {
      const { amount } = action
      const value = state.fund.shares * FUND.nav
      if (amount <= 0 || amount > value) return state
      const shares = amount / FUND.nav
      return {
        ...state,
        cash: state.cash + amount,
        fund: { ...state.fund, shares: Math.max(0, state.fund.shares - shares), invested: Math.max(0, state.fund.invested - amount) },
        activity: log(state, `Redeemed $${amount.toLocaleString()} from ${FUND.name}`, 'fund'),
      }
    }
    case 'TRADE_STOCK': {
      const { symbol, side, shares, price } = action
      const notional = shares * price
      if (side === 'buy' && notional > state.cash) return state
      let positions = [...state.positions]
      if (side === 'buy') {
        const existing = positions.find((p) => p.symbol === symbol)
        if (existing) {
          const merged = {
            ...existing,
            shares: existing.shares + shares,
            cost: (existing.cost * existing.shares + price * shares) / (existing.shares + shares),
          }
          positions = positions.map((q) => (q.symbol === symbol ? merged : q))
        } else {
          positions.push({ symbol, shares, cost: price })
        }
      } else {
        const p = positions.find((p) => p.symbol === symbol)
        if (!p || p.shares < shares) return state
        if (p.shares === shares) positions = positions.filter((q) => q.symbol !== symbol)
        else positions = positions.map((q) => (q.symbol === symbol ? { ...q, shares: q.shares - shares } : q))
      }
      return {
        ...state,
        cash: side === 'buy' ? state.cash - notional : state.cash + notional,
        positions,
        activity: log(state, `${side === 'buy' ? 'Bought' : 'Sold'} ${shares} share${shares > 1 ? 's' : ''} of ${symbol} @ $${price.toFixed(2)}`, 'brokerage'),
      }
    }
    case 'OPEN_FX': {
      const { pair, side, units, leverage } = action
      const notional = units * pair.price
      const margin = notional / leverage
      if (margin > state.cash) return state
      return {
        ...state,
        cash: state.cash - margin,
        fxPositions: [
          ...state.fxPositions,
          {
            id: 'fx' + seq++,
            symbol: pair.symbol,
            side,
            units,
            open: pair.price,
            pip: pair.pip,
            margin,
            leverage,
          },
        ],
        activity: log(state, `Opened ${side === 'buy' ? 'long' : 'short'} ${units.toLocaleString()} ${pair.symbol} at ${pair.price.toFixed(4)} (${leverage}:1)`, 'fx'),
      }
    }
    case 'CLOSE_FX': {
      const { id, price } = action
      const p = state.fxPositions.find((p) => p.id === id)
      if (!p) return state
      const dir = p.side === 'buy' ? 1 : -1
      const pnl = ((price - p.open) / p.pip) * p.pip * p.units * dir
      return {
        ...state,
        cash: state.cash + p.margin + pnl,
        fxPositions: state.fxPositions.filter((q) => q.id !== id),
        activity: log(state, `Closed ${p.symbol} at ${price.toFixed(4)} — P/L ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`, 'fx'),
      }
    }
    case 'DEPOSIT':
      return {
        ...state,
        cash: state.cash + action.amount,
        activity: log(state, `Deposited $${action.amount.toLocaleString()} from linked bank`, 'cash'),
      }
    case 'WITHDRAW': {
      if (action.amount > state.cash) return state
      return {
        ...state,
        cash: state.cash - action.amount,
        activity: log(state, `Withdrew $${action.amount.toLocaleString()} to linked bank`, 'cash'),
      }
    }
    case 'TICK_PRICES': {
      const prices = action.prices // { symbol: price }
      return { ...state, prices: { ...(state.prices || {}), ...prices } }
    }
    case 'OPEN_RETIREMENT': {
      const acct = { id: 'r' + seq++, kind: action.kind, provider: 'Apex One', value: action.value || 0, note: 'New account' }
      return {
        ...state,
        retirement: [...state.retirement, acct],
        activity: log(state, `Opened ${action.kind}`, 'retirement'),
      }
    }
    default:
      return state
  }
}

const StoreCtx = createContext(null)

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch (e) {
      /* ignore */
    }
    return initialState()
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (e) {
      /* ignore */
    }
  }, [state])

  const value = useMemo(() => ({ state, dispatch }), [state])
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  return useContext(StoreCtx)
}

// Price helper: live simulated price, falling back to seed price
export function usePrices() {
  const { state } = useStore()
  const live = state.prices || {}
  const map = {}
  for (const s of STOCKS) map[s.symbol] = live[s.symbol] ?? s.price
  for (const p of FX_PAIRS) map[p.symbol] = live[p.symbol] ?? p.price
  return map
}
