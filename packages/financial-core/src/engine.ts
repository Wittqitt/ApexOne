import { FUNDS, PACKAGES, fundById, packageById, securityById, type PackageDefinition } from '@apex/config'
import type { DepositStatus, Minor, OpKind, PackageCode, WithdrawalStatus } from '@apex/types'
import { Ledger, LedgerError } from './ledger.js'
import { MarketSimulator } from './market.js'
import { assertInt, scaledValue } from './money.js'
import { syntheticHistory } from './valuation.js'

export class ApexError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export interface Customer {
  id: string
  name: string
  email: string
  jurisdiction: string
  createdAt: number
}

export interface DepositOp {
  id: string
  kind: 'deposit'
  customerId: string
  amountMinor: Minor
  method: string
  status: DepositStatus
  entryId?: string
  idempotencyKey?: string
  createdAt: number
}

export interface WithdrawalOp {
  id: string
  kind: 'withdrawal'
  customerId: string
  amountMinor: Minor
  destination: string
  status: WithdrawalStatus
  reservationEntryId?: string
  idempotencyKey?: string
  createdAt: number
}

export interface AllocationOp {
  id: string
  kind: 'allocation'
  customerId: string
  packageId: PackageCode
  managedAccountId: string
  amountMinor: Minor
  status: 'settled'
  idempotencyKey?: string
  createdAt: number
}

export interface RedemptionOp {
  id: string
  kind: 'redemption'
  customerId: string
  managedAccountId: string
  amountMinor: Minor
  proceedsMinor: Minor
  status: 'settled'
  idempotencyKey?: string
  createdAt: number
}

export interface FundOp {
  id: string
  kind: 'fund-subscription' | 'fund-redemption'
  customerId: string
  fundId: string
  amountMinor: Minor
  status: 'settled'
  idempotencyKey?: string
  createdAt: number
}

export type Op = DepositOp | WithdrawalOp | AllocationOp | RedemptionOp | FundOp

export interface Lot {
  securityId: string
  unitsMicro: number
  costMinor: Minor
}

export interface ManagedAccount {
  id: string
  ownerId: string
  packageId: PackageCode
  lots: Lot[]
  createdAt: number
}

export interface FundInvestment {
  fundId: string
  customerId: string
  unitsMicro: number
  costMinor: Minor
  createdAt: number
}

export interface CashBalances {
  availableMinor: Minor
  pendingInMinor: Minor
  reservedMinor: Minor
}

export interface PortfolioValuation {
  cashMinor: Minor
  positionsValueMinor: Minor
  costMinor: Minor
  unrealizedMinor: Minor
  totalMinor: Minor
  liquidValueMinor: Minor
}

export interface Overview {
  cash: CashBalances
  managed: {
    managedAccountId: string
    packageId: PackageCode
    valueMinor: Minor
    costMinor: Minor
    unrealizedMinor: Minor
  }[]
  funds: {
    fundId: string
    unitsMicro: number
    valueMinor: Minor
    costMinor: Minor
  }[]
  totalMinor: Minor
}

export interface ActivityRow {
  id: string
  ts: number
  description: string
  kind: OpKind | 'reversal' | 'trade' | 'other'
  cashDeltaMinor: Minor
}

export interface DepositOptions {
  method?: string
  simulateFailure?: boolean
  idempotencyKey?: string
}

export interface WithdrawalOptions {
  destination?: string
  simulateFailure?: boolean
  idempotencyKey?: string
}

export interface IdempotencyOptions {
  idempotencyKey?: string
}

function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export class ApexEngine {
  readonly ledger = new Ledger()
  readonly market: MarketSimulator

  constructor(marketSeed = 7) {
    this.market = new MarketSimulator(marketSeed)
  }

  private customers = new Map<string, Customer>()
  private cashByCustomer = new Map<string, string>()
  private managed = new Map<string, ManagedAccount>()
  private managedByKey = new Map<string, string>()
  private ops = new Map<string, Op>()
  private opByKey = new Map<string, Op>()
  private fundPositions = new Map<string, FundInvestment>()
  private seq = 1

  private id(prefix: string): string {
    return `${prefix}_${this.seq++}`
  }

  private acc = {
    cashAvailable: (cashId: string) => `cash:available:${cashId}`,
    cashPendingIn: (cashId: string) => `cash:pending-in:${cashId}`,
    cashReserved: (cashId: string) => `cash:reserved:${cashId}`,
    managedCash: (mId: string) => `managed:cash:${mId}`,
    managedPositions: (mId: string) => `managed:positions:${mId}`,
    managedRealized: (mId: string) => `managed:realized:${mId}`,
    fundCapital: (fundId: string) => `fund:capital:${fundId}`,
    fundRealized: (fundId: string) => `fund:realized:${fundId}`,
  }

  registerCustomer(name: string, email: string): Customer {
    const customer: Customer = {
      id: this.id('cus'),
      name,
      email,
      jurisdiction: 'US',
      createdAt: Date.now(),
    }
    this.customers.set(customer.id, customer)
    this.cashByCustomer.set(customer.id, this.id('cash'))
    return customer
  }

  customer(customerId: string): Customer {
    const c = this.customers.get(customerId)
    if (!c) throw new ApexError('NOT_FOUND', `customer ${customerId} not found`)
    return c
  }

  private assertCustomer(customerId: string): void {
    this.customer(customerId)
  }

  cashAccountId(customerId: string): string {
    const cashId = this.cashByCustomer.get(customerId)
    if (!cashId) throw new ApexError('NOT_FOUND', `customer ${customerId} has no cash account`)
    return cashId
  }

  balances(customerId: string): CashBalances {
    this.assertCustomer(customerId)
    const cashId = this.cashAccountId(customerId)
    return {
      availableMinor: this.ledger.balance(this.acc.cashAvailable(cashId)),
      pendingInMinor: this.ledger.balance(this.acc.cashPendingIn(cashId)),
      reservedMinor: this.ledger.balance(this.acc.cashReserved(cashId)),
    }
  }

  deposit(customerId: string, amountMinor: Minor, opts: DepositOptions = {}): DepositOp {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'deposit amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'deposit must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as DepositOp
    }
    const cashId = this.cashAccountId(customerId)
    const method = opts.method ?? 'ach'
    const op: DepositOp = {
      id: this.id('dep'),
      kind: 'deposit',
      customerId,
      amountMinor,
      method,
      status: 'pending',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    const { entry } = this.ledger.post({
      description: `Deposit via ${method} initiated`,
      lines: [
        { accountId: this.acc.cashPendingIn(cashId), amountMinor },
        { accountId: `external:funding:${method}`, amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:init` : undefined,
    })
    op.entryId = entry.id
    if (opts.simulateFailure) {
      this.ledger.reverse(entry.id, 'deposit failed at provider')
      op.status = 'failed'
    }
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  confirmDeposit(opId: string): DepositOp {
    const op = this.ops.get(opId)
    if (!op || op.kind !== 'deposit') throw new ApexError('NOT_FOUND', `deposit ${opId} not found`)
    if (op.status !== 'pending') throw new ApexError('INVALID_STATE', `deposit ${opId} is ${op.status}`)
    const cashId = this.cashAccountId(op.customerId)
    this.ledger.post({
      description: `Deposit settled to Apex Cash (${op.method})`,
      lines: [
        { accountId: this.acc.cashAvailable(cashId), amountMinor: op.amountMinor },
        { accountId: this.acc.cashPendingIn(cashId), amountMinor: -op.amountMinor },
      ],
      idempotencyKey: `${op.id}:confirm`,
    })
    op.status = 'completed'
    return op
  }

  requestWithdrawal(customerId: string, amountMinor: Minor, opts: WithdrawalOptions = {}): WithdrawalOp {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'withdrawal amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'withdrawal must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as WithdrawalOp
    }
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    const destination = opts.destination ?? 'Bank ••1234'
    const op: WithdrawalOp = {
      id: this.id('wdr'),
      kind: 'withdrawal',
      customerId,
      amountMinor,
      destination,
      status: 'processing',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    const { entry } = this.ledger.post({
      description: `Withdrawal to ${destination} reserved`,
      lines: [
        { accountId: this.acc.cashReserved(cashId), amountMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:reserve` : undefined,
    })
    op.reservationEntryId = entry.id
    if (opts.simulateFailure) {
      this.ledger.reverse(entry.id, 'withdrawal failed at provider')
      op.status = 'failed'
    }
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  confirmWithdrawal(opId: string): WithdrawalOp {
    const op = this.ops.get(opId)
    if (!op || op.kind !== 'withdrawal') {
      throw new ApexError('NOT_FOUND', `withdrawal ${opId} not found`)
    }
    if (op.status !== 'processing') {
      throw new ApexError('INVALID_STATE', `withdrawal ${opId} is ${op.status}`)
    }
    const cashId = this.cashAccountId(op.customerId)
    this.ledger.post({
      description: `Withdrawal to ${op.destination} completed`,
      lines: [
        { accountId: 'external:payout', amountMinor: op.amountMinor },
        { accountId: this.acc.cashReserved(cashId), amountMinor: -op.amountMinor },
      ],
      idempotencyKey: `${op.id}:complete`,
    })
    op.status = 'completed'
    return op
  }

  packages(): PackageDefinition[] {
    return PACKAGES
  }

  priceCents(securityId: string): number {
    return this.market.priceCents(securityId)
  }

  package(id: PackageCode): PackageDefinition {
    return packageById(id)
  }

  managedAccounts(customerId: string): ManagedAccount[] {
    this.assertCustomer(customerId)
    return [...this.managed.values()].filter((a) => a.ownerId === customerId)
  }

  managedAccount(managedAccountId: string, requesterId: string): ManagedAccount {
    const acct = this.managed.get(managedAccountId)
    if (!acct) throw new ApexError('NOT_FOUND', `managed account ${managedAccountId} not found`)
    if (acct.ownerId !== requesterId) {
      throw new ApexError('NOT_OWNER', 'managed account belongs to a different customer')
    }
    return acct
  }

  private getOrCreateManaged(customerId: string, packageId: PackageCode): ManagedAccount {
    const key = `${customerId}:${packageId}`
    const existingId = this.managedByKey.get(key)
    if (existingId) return this.managed.get(existingId)!
    const acct: ManagedAccount = {
      id: this.id('mac'),
      ownerId: customerId,
      packageId,
      lots: [],
      createdAt: Date.now(),
    }
    this.managed.set(acct.id, acct)
    this.managedByKey.set(key, acct.id)
    return acct
  }

  allocateToPackage(
    customerId: string,
    packageId: PackageCode,
    amountMinor: Minor,
    opts: IdempotencyOptions = {},
  ): AllocationOp {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'allocation amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'allocation must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as AllocationOp
    }
    const pkg = packageById(packageId)
    if (amountMinor < pkg.minimumMinor) {
      throw new ApexError('BELOW_MINIMUM', `${pkg.name} minimum is ${pkg.minimumMinor}`)
    }
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    const acct = this.getOrCreateManaged(customerId, packageId)
    const op: AllocationOp = {
      id: this.id('alc'),
      kind: 'allocation',
      customerId,
      packageId,
      managedAccountId: acct.id,
      amountMinor,
      status: 'settled',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.ledger.post({
      description: `Allocated to ${pkg.name}`,
      lines: [
        { accountId: this.acc.managedCash(acct.id), amountMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:transfer` : undefined,
    })
    this.executeMandate(acct, amountMinor, opts.idempotencyKey)
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  private executeMandate(acct: ManagedAccount, amountMinor: Minor, idempotencyKey?: string): void {
    const pkg = packageById(acct.packageId)
    for (const target of pkg.targetAlloc) {
      const budgetMinor = Math.round((amountMinor * target.weightPct) / 100)
      if (budgetMinor <= 0) continue
      const priceCents = this.market.priceCents(target.securityId)
      const unitsMicro = Math.floor((budgetMinor * 1_000_000) / priceCents)
      if (unitsMicro <= 0) continue
      const costMinor = scaledValue(unitsMicro, priceCents)
      this.ledger.post({
        description: `Purchased ${securityById(target.securityId).name} (${pkg.name})`,
        lines: [
          { accountId: this.acc.managedPositions(acct.id), amountMinor: costMinor },
          { accountId: this.acc.managedCash(acct.id), amountMinor: -costMinor },
        ],
        idempotencyKey: idempotencyKey ? `${idempotencyKey}:buy:${target.securityId}` : undefined,
      })
      const lot = acct.lots.find((l) => l.securityId === target.securityId)
      if (lot) {
        lot.unitsMicro += unitsMicro
        lot.costMinor += costMinor
      } else {
        acct.lots.push({ securityId: target.securityId, unitsMicro, costMinor })
      }
    }
  }

  private lotValue(lot: Lot): Minor {
    return scaledValue(lot.unitsMicro, this.market.priceCents(lot.securityId))
  }

  private isLiquid(securityId: string): boolean {
    return securityById(securityId).liquid
  }

  portfolioValue(managedAccountId: string, requesterId: string): PortfolioValuation {
    const acct = this.managedAccount(managedAccountId, requesterId)
    const cashMinor = this.ledger.balance(this.acc.managedCash(acct.id))
    let positionsValueMinor = 0
    let costMinor = 0
    let liquidValueMinor = cashMinor
    for (const lot of acct.lots) {
      const value = this.lotValue(lot)
      positionsValueMinor += value
      costMinor += lot.costMinor
      if (this.isLiquid(lot.securityId)) liquidValueMinor += value
    }
    return {
      cashMinor,
      positionsValueMinor,
      costMinor,
      unrealizedMinor: positionsValueMinor - costMinor,
      totalMinor: cashMinor + positionsValueMinor,
      liquidValueMinor,
    }
  }

  redeemFromManaged(
    customerId: string,
    managedAccountId: string,
    amountMinor: Minor,
    opts: IdempotencyOptions = {},
  ): RedemptionOp {
    const acct = this.managedAccount(managedAccountId, customerId)
    assertInt(amountMinor, 'redemption amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'redemption must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as RedemptionOp
    }
    const valuation = this.portfolioValue(managedAccountId, customerId)
    if (amountMinor > valuation.liquidValueMinor) {
      throw new ApexError(
        'INSUFFICIENT_LIQUIDITY',
        `requested ${amountMinor} exceeds instantly liquid value ${valuation.liquidValueMinor}`,
      )
    }
    const cashId = this.cashAccountId(customerId)
    const liquidLots = acct.lots.filter((l) => this.isLiquid(l.securityId))
    const liquidHoldingsValue = valuation.liquidValueMinor - valuation.cashMinor
    const fraction = liquidHoldingsValue > 0 ? amountMinor / liquidHoldingsValue : 0
    let totalProceeds = 0
    for (const lot of liquidLots) {
      const sellUnits = Math.min(lot.unitsMicro, Math.round(lot.unitsMicro * fraction))
      if (sellUnits <= 0) continue
      const priceCents = this.market.priceCents(lot.securityId)
      const proceeds = scaledValue(sellUnits, priceCents)
      const costSold = Math.round((lot.costMinor * sellUnits) / lot.unitsMicro)
      const realized = proceeds - costSold
      this.ledger.post({
        description: `Liquidated ${securityById(lot.securityId).name} (${packageById(acct.packageId).name})`,
        lines: [
          { accountId: this.acc.managedCash(acct.id), amountMinor: proceeds },
          { accountId: this.acc.managedPositions(acct.id), amountMinor: -costSold },
          { accountId: this.acc.managedRealized(acct.id), amountMinor: -realized },
        ],
        idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:sell:${lot.securityId}` : undefined,
      })
      lot.unitsMicro -= sellUnits
      lot.costMinor -= costSold
      totalProceeds += proceeds
    }
    acct.lots = acct.lots.filter((l) => l.unitsMicro > 0)
    this.ledger.post({
      description: 'Redemption proceeds to Apex Cash',
      lines: [
        { accountId: this.acc.cashAvailable(cashId), amountMinor: totalProceeds },
        { accountId: this.acc.managedCash(acct.id), amountMinor: -totalProceeds },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:settle` : undefined,
    })
    const op: RedemptionOp = {
      id: this.id('red'),
      kind: 'redemption',
      customerId,
      managedAccountId,
      amountMinor,
      proceedsMinor: totalProceeds,
      status: 'settled',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  subscribeToFund(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): FundOp {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'subscription amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'subscription must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as FundOp
    }
    const fund = fundById('aef')
    if (amountMinor < fund.minimumMinor) {
      throw new ApexError('BELOW_MINIMUM', `${fund.name} minimum is ${fund.minimumMinor}`)
    }
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    const navCents = Math.round(fund.nav * 100)
    const unitsMicro = Math.floor((amountMinor * 1_000_000) / navCents)
    const costMinor = scaledValue(unitsMicro, navCents)
    this.ledger.post({
      description: `Subscribed to ${fund.name}`,
      lines: [
        { accountId: this.acc.fundCapital(fund.id), amountMinor: costMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -costMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:sub` : undefined,
    })
    const key = `${customerId}:${fund.id}`
    const existing = this.fundPositions.get(key)
    if (existing) {
      existing.unitsMicro += unitsMicro
      existing.costMinor += costMinor
    } else {
      this.fundPositions.set(key, {
        fundId: fund.id,
        customerId,
        unitsMicro,
        costMinor,
        createdAt: Date.now(),
      })
    }
    const op: FundOp = {
      id: this.id('fsub'),
      kind: 'fund-subscription',
      customerId,
      fundId: fund.id,
      amountMinor: costMinor,
      status: 'settled',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  redeemFromFund(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): FundOp {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'redemption amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'redemption must be positive')
    if (opts.idempotencyKey) {
      const existing = this.opByKey.get(opts.idempotencyKey)
      if (existing) return existing as FundOp
    }
    const fund = fundById('aef')
    const position = this.fundPositions.get(`${customerId}:${fund.id}`)
    if (!position || position.unitsMicro <= 0) {
      throw new ApexError('NOT_FOUND', 'no investment in this fund')
    }
    const navCents = Math.round(fund.nav * 100)
    const valueMinor = scaledValue(position.unitsMicro, navCents)
    if (amountMinor > valueMinor) {
      throw new ApexError('INSUFFICIENT_FUNDS', `fund position value ${valueMinor} is less than ${amountMinor}`)
    }
    const sellUnits = Math.min(position.unitsMicro, Math.round((position.unitsMicro * amountMinor) / valueMinor))
    const proceeds = scaledValue(sellUnits, navCents)
    const costSold = Math.round((position.costMinor * sellUnits) / position.unitsMicro)
    const realized = proceeds - costSold
    const cashId = this.cashAccountId(customerId)
    this.ledger.post({
      description: `${fund.name} redemption proceeds to Apex Cash`,
      lines: [
        { accountId: this.acc.cashAvailable(cashId), amountMinor: proceeds },
        { accountId: this.acc.fundCapital(fund.id), amountMinor: -costSold },
        { accountId: this.acc.fundRealized(fund.id), amountMinor: -realized },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:red` : undefined,
    })
    position.unitsMicro -= sellUnits
    position.costMinor -= costSold
    const op: FundOp = {
      id: this.id('fred'),
      kind: 'fund-redemption',
      customerId,
      fundId: fund.id,
      amountMinor: proceeds,
      status: 'settled',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.ops.set(op.id, op)
    if (opts.idempotencyKey) this.opByKey.set(opts.idempotencyKey, op)
    return op
  }

  fundPosition(customerId: string, fundId = 'aef'): FundInvestment | undefined {
    return this.fundPositions.get(`${customerId}:${fundId}`)
  }

  fundValue(customerId: string, fundId = 'aef'): Minor {
    const position = this.fundPosition(customerId, fundId)
    if (!position) return 0
    const navCents = Math.round(fundById(fundId).nav * 100)
    return scaledValue(position.unitsMicro, navCents)
  }

  overview(customerId: string): Overview {
    const cash = this.balances(customerId)
    const managed = this.managedAccounts(customerId).map((acct) => {
      const v = this.portfolioValue(acct.id, customerId)
      return {
        managedAccountId: acct.id,
        packageId: acct.packageId,
        valueMinor: v.totalMinor,
        costMinor: v.costMinor,
        unrealizedMinor: v.unrealizedMinor,
      }
    })
    const funds = [...this.fundPositions.values()]
      .filter((p) => p.customerId === customerId && p.unitsMicro > 0)
      .map((p) => ({
        fundId: p.fundId,
        unitsMicro: p.unitsMicro,
        valueMinor: this.fundValue(customerId, p.fundId),
        costMinor: p.costMinor,
      }))
    const totalMinor =
      cash.availableMinor +
      cash.pendingInMinor +
      cash.reservedMinor +
      managed.reduce((s, m) => s + m.valueMinor, 0) +
      funds.reduce((s, f) => s + f.valueMinor, 0)
    return { cash, managed, funds, totalMinor }
  }

  customerOps(customerId: string): Op[] {
    this.assertCustomer(customerId)
    return [...this.ops.values()]
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  activity(customerId: string): ActivityRow[] {
    this.assertCustomer(customerId)
    const cashId = this.cashAccountId(customerId)
    const accounts = new Set<string>([
      this.acc.cashAvailable(cashId),
      this.acc.cashPendingIn(cashId),
      this.acc.cashReserved(cashId),
      this.acc.fundCapital('aef'),
    ])
    for (const acct of this.managedAccounts(customerId)) {
      accounts.add(this.acc.managedCash(acct.id))
      accounts.add(this.acc.managedPositions(acct.id))
      accounts.add(this.acc.managedRealized(acct.id))
    }
    return this.ledger
      .allEntries()
      .filter((e) => e.lines.some((l) => accounts.has(l.accountId)))
      .sort((a, b) => b.ts - a.ts)
      .map((e) => {
        const cashLine = e.lines.find((l) => l.accountId === this.acc.cashAvailable(cashId))
        return {
          id: e.id,
          ts: e.ts,
          description: e.description,
          kind: classifyActivity(e.description),
          cashDeltaMinor: cashLine ? cashLine.amountMinor : 0,
        }
      })
  }

  performance(managedAccountId: string, requesterId: string): { t: string; v: Minor }[] {
    const acct = this.managedAccount(managedAccountId, requesterId)
    const value = this.portfolioValue(managedAccountId, requesterId).totalMinor
    return syntheticHistory(hashSeed(acct.id), value)
  }
}

function classifyActivity(description: string): ActivityRow['kind'] {
  if (description.startsWith('Deposit')) return 'deposit'
  if (description.startsWith('Withdrawal')) return 'withdrawal'
  if (description.startsWith('Allocated')) return 'allocation'
  if (description.startsWith('Liquidated')) return 'redemption'
  if (description.startsWith('Redemption')) return 'redemption'
  if (description.startsWith('Subscribed')) return 'fund-subscription'
  if (description.includes('AEF redemption')) return 'fund-redemption'
  if (description.startsWith('Purchased')) return 'trade'
  if (description.startsWith('Reversal')) return 'reversal'
  return 'other'
}

export function createDemoEngine(seed = 7): { engine: ApexEngine; customerId: string } {
  const engine = new ApexEngine(seed)
  const customer = engine.registerCustomer('Avery Chen', 'avery@example.com')
  const deposit = engine.deposit(customer.id, 1_000_000, { method: 'ach', idempotencyKey: 'seed-deposit' })
  engine.confirmDeposit(deposit.id)
  engine.allocateToPackage(customer.id, 'preserve', 100_000, { idempotencyKey: 'seed-alloc-preserve' })
  engine.allocateToPackage(customer.id, 'balanced', 200_000, { idempotencyKey: 'seed-alloc-balanced' })
  engine.allocateToPackage(customer.id, 'growth', 250_000, { idempotencyKey: 'seed-alloc-growth' })
  engine.allocateToPackage(customer.id, 'income', 150_000, { idempotencyKey: 'seed-alloc-income' })
  for (let i = 0; i < 3; i++) engine.market.advance()
  return { engine, customerId: customer.id }
}
