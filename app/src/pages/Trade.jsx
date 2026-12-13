import React, { useEffect, useState } from 'react'
import { useStore, usePrices } from '../store.jsx'
import { FX_MAX_LEVERAGE, FX_PAIRS, STOCKS } from '../data.js'
import { Card, Button, Confirm, Disclaimer, Stat, Tabs } from '../components/ui.jsx'
import { fmtUSD, fmtNum, cls, pnlColor, pipValueUSD, fxPnl } from '../utils.js'

// simulate price ticks
function useTickSimulation() {
  const { dispatch } = useStore()
  useEffect(() => {
    const id = setInterval(() => {
      const prices = {}
      for (const s of STOCKS) prices[s.symbol] = +(s.price * (1 + (Math.random() - 0.5) * 0.004)).toFixed(2)
      for (const p of FX_PAIRS) prices[p.symbol] = +(p.price * (1 + (Math.random() - 0.5) * 0.0012)).toFixed(p.pip === 0.01 ? 3 : 5)
      dispatch({ type: 'TICK_PRICES', prices })
    }, 2000)
    return () => clearInterval(id)
  }, [dispatch])
}

function StockTicket({ symbol, price, cash }) {
  const { dispatch } = useStore()
  const [side, setSide] = useState('buy')
  const [shares, setShares] = useState('1')
  const [confirm, setConfirm] = useState(false)
  const n = Math.max(0, Math.floor(Number(shares) || 0))
  const notional = n * price
  const owned = undefined // positions shown separately

  const valid = n > 0 && (side === 'sell' ? true : notional <= cash)

  return (
    <div className="ticket">
      <div className="tabs">
        <button className={cls('tab', side === 'buy' && 'active buy')} onClick={() => setSide('buy')}>
          Buy
        </button>
        <button className={cls('tab', side === 'sell' && 'active sell')} onClick={() => setSide('sell')}>
          Sell
        </button>
      </div>
      <label className="field">
        <span>Shares</span>
        <input type="number" min="0" value={shares} onChange={(e) => setShares(e.target.value)} />
      </label>
      <div className="kv">
        <span>Est. price</span>
        <b>{fmtUSD(price)}</b>
        <span>Est. cost</span>
        <b>{fmtUSD(notional)}</b>
        <span>Cash available</span>
        <b>{fmtUSD(cash)}</b>
      </div>
      <Button disabled={!valid} onClick={() => setConfirm(true)}>
        Review order
      </Button>
      <Confirm
        open={confirm}
        title={`${side === 'buy' ? 'Buy' : 'Sell'} ${n} ${symbol}`}
        confirmLabel="Place order"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          dispatch({ type: 'TRADE_STOCK', symbol, side, shares: n, price })
          setConfirm(false)
          setShares('1')
        }}
      >
        <p>
          Market order: {side === 'buy' ? 'buy' : 'sell'} <b>{n}</b> share(s) of <b>{symbol}</b> for{' '}
          <b>{fmtUSD(notional)}</b>. Simulated execution.
        </p>
      </Confirm>
    </div>
  )
}

function StockTab() {
  const { state } = useStore()
  const prices = usePrices()
  const [selected, setSelected] = useState('VOO')
  const stock = STOCKS.find((s) => s.symbol === selected)
  const price = prices[selected] ?? stock.price

  return (
    <div className="grid-2-1">
      <Card title="Watchlist" subtitle="Simulated quotes, refresh every 2s">
        <table className="tbl">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Name</th>
              <th className="right">Last</th>
              <th className="right">Your shares</th>
            </tr>
          </thead>
          <tbody>
            {STOCKS.map((s) => {
              const p = state.positions.find((p) => p.symbol === s.symbol)
              const live = prices[s.symbol] ?? s.price
              return (
                <tr key={s.symbol} className={cls(selected === s.symbol && 'selected')} onClick={() => setSelected(s.symbol)}>
                  <td>
                    <b>{s.symbol}</b>
                  </td>
                  <td className="muted">{s.name}</td>
                  <td className="right">{fmtUSD(live)}</td>
                  <td className="right">{p ? p.shares : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <h4 className="sub-head">Positions</h4>
        {state.positions.length === 0 && <p className="muted">No open positions.</p>}
        {state.positions.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Symbol</th>
                <th className="right">Shares</th>
                <th className="right">Avg cost</th>
                <th className="right">Last</th>
                <th className="right">Mkt value</th>
                <th className="right">P/L</th>
              </tr>
            </thead>
            <tbody>
              {state.positions.map((p) => {
                const live = prices[p.symbol] ?? 0
                const val = p.shares * live
                const pl = val - p.shares * p.cost
                return (
                  <tr key={p.symbol}>
                    <td>
                      <b>{p.symbol}</b>
                    </td>
                    <td className="right">{p.shares}</td>
                    <td className="right">{fmtUSD(p.cost)}</td>
                    <td className="right">{fmtUSD(live)}</td>
                    <td className="right">{fmtUSD(val)}</td>
                    <td className={cls('right', pnlColor(pl))}>
                      {fmtUSD(pl)}
                      <span className="muted small"> ({((pl / (p.shares * p.cost)) * 100).toFixed(1)}%)</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
      <Card title={`Order ticket — ${selected}`}>
        <StockTicket symbol={selected} price={price} cash={state.cash} />
      </Card>
    </div>
  )
}

function FxTicket({ pair, price, cash }) {
  const { dispatch } = useStore()
  const [side, setSide] = useState('buy')
  const [units, setUnits] = useState('10000')
  const [leverage, setLeverage] = useState(10)
  const [confirm, setConfirm] = useState(false)
  const u = Math.max(0, Math.floor(Number(units) || 0))
  const notional = u * price
  const margin = notional / leverage
  const valid = u > 0 && margin <= cash

  return (
    <div className="ticket">
      <div className="tabs">
        <button className={cls('tab', side === 'buy' && 'active buy')} onClick={() => setSide('buy')}>
          Buy / Long
        </button>
        <button className={cls('tab', side === 'sell' && 'active sell')} onClick={() => setSide('sell')}>
          Sell / Short
        </button>
      </div>
      <label className="field">
        <span>Units (base currency)</span>
        <input type="number" min="0" step="1000" value={units} onChange={(e) => setUnits(e.target.value)} />
      </label>
      <label className="field">
        <span>Leverage (max {FX_MAX_LEVERAGE}:1)</span>
        <input
          type="range"
          min="1"
          max={FX_MAX_LEVERAGE}
          value={leverage}
          onChange={(e) => setLeverage(+e.target.value)}
        />
        <b>{leverage}:1</b>
      </label>
      <div className="kv">
        <span>Notional</span>
        <b>{fmtUSD(notional)}</b>
        <span>Margin required</span>
        <b>{fmtUSD(margin)}</b>
        <span>Pip value</span>
        <b>{fmtUSD(pipValueUSD(pair, u) || 0, { cents: true })}/pip</b>
        <span>Cash available</span>
        <b>{fmtUSD(cash)}</b>
      </div>
      <Button disabled={!valid} onClick={() => setConfirm(true)}>
        Review trade
      </Button>
      <Confirm
        open={confirm}
        title={`${side === 'buy' ? 'Buy' : 'Sell'} ${pair.symbol}`}
        confirmLabel="Place trade"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          dispatch({ type: 'OPEN_FX', pair: { ...pair, price }, side, units: u, leverage })
          setConfirm(false)
        }}
      >
        <p>
          {side === 'buy' ? 'Long' : 'Short'} <b>{u.toLocaleString()}</b> units of <b>{pair.symbol}</b> at{' '}
          <b>{price.toFixed(4)}</b> with {leverage}:1 leverage. Margin {fmtUSD(margin)}.
        </p>
        <p className="muted small">
          Risk warning: leveraged FX can magnify losses. This prototype caps leverage at 30:1.
        </p>
      </Confirm>
    </div>
  )
}

function FxTab() {
  const { state, dispatch } = useStore()
  const prices = usePrices()
  const [selected, setSelected] = useState('EUR/USD')
  const pair = FX_PAIRS.find((p) => p.symbol === selected)
  const price = prices[selected] ?? pair.price

  return (
    <div className="grid-2-1">
      <Card title="Currency pairs" subtitle="Spot FX · simulated streaming prices">
        <table className="tbl">
          <thead>
            <tr>
              <th>Pair</th>
              <th className="right">Bid (last)</th>
              <th className="right">Your positions</th>
            </tr>
          </thead>
          <tbody>
            {FX_PAIRS.map((p) => {
              const live = prices[p.symbol] ?? p.price
              const open = state.fxPositions.filter((f) => f.symbol === p.symbol)
              return (
                <tr key={p.symbol} className={cls(selected === p.symbol && 'selected')} onClick={() => setSelected(p.symbol)}>
                  <td>
                    <b>{p.symbol}</b> {p.major && <span className="chip chip-major">major</span>}
                  </td>
                  <td className="right">{live.toFixed(p.pip === 0.01 ? 3 : 5)}</td>
                  <td className="right">{open.length ? `${open.length} open` : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <h4 className="sub-head">Open FX positions</h4>
        {state.fxPositions.length === 0 && <p className="muted">No open FX positions. Try the demo ticket.</p>}
        {state.fxPositions.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Pair</th>
                <th>Side</th>
                <th className="right">Units</th>
                <th className="right">Open</th>
                <th className="right">Now</th>
                <th className="right">P/L (pips)</th>
                <th className="right">P/L ($)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.fxPositions.map((pos) => {
                const p = FX_PAIRS.find((p) => p.symbol === pos.symbol)
                const live = prices[pos.symbol] ?? pos.open
                const { pips, usd } = fxPnl(p, pos, live)
                return (
                  <tr key={pos.id}>
                    <td>
                      <b>{pos.symbol}</b>
                    </td>
                    <td>
                      <span className={cls('chip', pos.side === 'buy' ? 'chip-buy' : 'chip-sell')}>
                        {pos.side === 'buy' ? 'long' : 'short'}
                      </span>
                    </td>
                    <td className="right">{pos.units.toLocaleString()}</td>
                    <td className="right">{pos.open.toFixed(4)}</td>
                    <td className="right">{live.toFixed(4)}</td>
                    <td className={cls('right', pnlColor(pips))}>{pips.toFixed(1)}</td>
                    <td className={cls('right', pnlColor(usd))}>{fmtUSD(usd)}</td>
                    <td className="right">
                      <Button
                        variant="ghost"
                        onClick={() => dispatch({ type: 'CLOSE_FX', id: pos.id, price: live })}
                      >
                        Close
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
      <Card title={`FX ticket — ${selected}`}>
        <FxTicket pair={pair} price={price} cash={state.cash} />
      </Card>
    </div>
  )
}

export default function Trade({ tab: initialTab }) {
  useTickSimulation()
  const [tab, setTab] = useState(initialTab || 'stocks')
  const { state } = useStore()
  const prices = usePrices()
  const fxMargin = state.fxPositions.reduce((s, p) => s + p.margin, 0)

  return (
    <div className="page">
      <Tabs
        tabs={[
          { id: 'stocks', label: 'Stocks & ETFs' },
          { id: 'fx', label: 'Forex' },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="stat-grid">
        <Stat label="Cash available" value={fmtUSD(state.cash)} />
        <Stat label="FX margin in use" value={fmtUSD(fxMargin)} />
        <Stat
          label="Open FX positions"
          value={String(state.fxPositions.length)}
          sub="simulated demo trading"
        />
        <Stat label="Max FX leverage" value={`${FX_MAX_LEVERAGE}:1`} sub="capped below US retail limit" />
      </div>
      {tab === 'stocks' ? <StockTab /> : <FxTab />}
      <Disclaimer />
    </div>
  )
}
