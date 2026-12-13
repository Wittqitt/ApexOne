import { CURRENCY_PAIRS, DEPOSIT_HOLD_DAYS, FUNDS, FX_RISK_LIMITS, JURISDICTIONS, MEMBERSHIP_PLANS, PACKAGES, RETIREMENT_RULES, SECURITIES, WITHDRAWAL_ARRIVAL_DAYS, fundById, packageById, pairById, securityById, type CurrencyPairDef, type PackageDefinition } from '@apex/config'
import type {
  ContributionFrequency,
  DepositStatus,
  DistributionMethod,
  MembershipPlanId,
  Minor,
  OpKind,
  PackageCode,
  WithdrawalStatus,
} from '@apex/types'
import { Ledger, LedgerError, type JournalEntry } from './ledger.js'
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
  holdDays: number
  availableStep?: number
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
  requestedStep: number
  expectedArrivalStep: number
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

export type RetirementAccountType = 'traditional' | 'roth' | 'sep'

export interface BrokerageOrder {
  id: string
  kind: 'brokerage-order'
  customerId: string
  side: 'buy' | 'sell'
  securityId: string
  amountMinor: Minor
  unitsMicro: number
  status: 'filled'
  idempotencyKey?: string
  createdAt: number
}

export interface BrokeragePosition {
  securityId: string
  name: string
  unitsMicro: number
  costMinor: Minor
  valueMinor: Minor
  unrealizedMinor: Minor
}

export interface BrokerageValuation {
  cashMinor: Minor
  unsettledMinor: Minor
  positionsValueMinor: Minor
  costMinor: Minor
  unrealizedMinor: Minor
  totalMinor: Minor
}

export interface BrokerageSettlement {
  id: string
  customerId: string
  amountMinor: Minor
  settleStep: number
}

export interface RetirementAccount {
  id: string
  customerId: string
  type: RetirementAccountType
  lots: Lot[]
  fundingSource: 'contribution' | 'rollover'
  createdAt: number
}

export interface RetirementContribution {
  id: string
  kind: 'retirement-contribution'
  accountId: string
  customerId: string
  amountMinor: Minor
  source: 'contribution' | 'rollover'
  step: number
  idempotencyKey?: string
  createdAt: number
}

export interface IndirectRolloverOp {
  id: string
  kind: 'indirect-rollover'
  customerId: string
  accountId: string
  amountMinor: Minor
  status: 'pending' | 'completed' | 'expired'
  requestedStep: number
  deadlineStep: number
  idempotencyKey?: string
  createdAt: number
}

export interface RetirementValuation {
  cashMinor: Minor
  positionsValueMinor: Minor
  costMinor: Minor
  unrealizedMinor: Minor
  totalMinor: Minor
}

export interface FxPosition {
  id: string
  customerId: string
  pairId: string
  side: 'long' | 'short'
  unitsMicro: number
  entryPriceMilli: number
  marginMinor: Minor
  stopLossMilli: number | null
  takeProfitMilli: number | null
  openedAtStep: number
  createdAt: number
}

export interface FxPositionView extends FxPosition {
  pairName: string
  currentPriceMilli: number
  unrealizedMinor: Minor
}

export interface FxTradeRecord {
  id: string
  kind: 'fx-open' | 'fx-close'
  customerId: string
  pairId: string
  side: 'long' | 'short'
  notionalMinor: Minor
  unitsMicro: number
  priceMilli: number
  realizedMinor: Minor
  forced?: boolean
  createdAt: number
}

export interface FxValuation {
  cashMinor: Minor
  marginUsedMinor: Minor
  unrealizedMinor: Minor
  equityMinor: Minor
  freeMarginMinor: Minor
  marginLevelPct: number | null
}

export interface FxRiskAlert {
  level: 'warn' | 'critical'
  message: string
}

export interface FxStopOptions {
  stopLossPrice?: number | null
  takeProfitPrice?: number | null
}

export interface DistributionRecord {
  id: string
  kind: 'distribution'
  customerId: string
  managedAccountId: string
  packageId: PackageCode
  periodDays: number
  grossMinor: Minor
  feeMinor: Minor
  withheldMinor: Minor
  netMinor: Minor
  method: DistributionMethod
  status: 'declared' | 'paid'
  declarationStep: number
  recordStep: number
  exDividendStep: number
  payableStep: number
  settledEntryId?: string
  createdAt: number
}

export interface FeeRecord {
  id: string
  customerId: string
  managedAccountId: string
  packageId: PackageCode
  valueMinor: Minor
  feeBpsAnnual: number
  amountMinor: Minor
  status: 'billed' | 'skipped-insufficient-funds'
  createdAt: number
}

export interface ContributionPlan {
  id: string
  customerId: string
  amountMinor: Minor
  frequency: ContributionFrequency
  method: string
  status: 'active' | 'paused' | 'cancelled'
  nextRunStep: number
  createdAt: number
}

export interface ContributionEvent {
  id: string
  kind: 'contribution'
  planId: string
  customerId: string
  amountMinor: Minor
  depositId: string
  status: 'completed'
  createdAt: number
}

export interface BillingEvent {
  id: string
  kind: 'membership-billing'
  customerId: string
  planId: MembershipPlanId
  amountMinor: Minor
  status: 'simulated'
  createdAt: number
}

export interface WealthGoal {
  id: string
  customerId: string
  name: string
  targetMinor: Minor
  targetMonths: number
  createdAt: number
}

export interface GoalView extends WealthGoal {
  currentMinor: Minor
  progressPct: number
  requiredMonthlyMinor: Minor
}

export interface FinancialProfile {
  monthlyIncomeMinor: Minor
  monthlyExpensesMinor: Minor
  riskTolerance: string
  horizon: string
  distributionPreference: DistributionMethod
}

export interface Insight {
  title: string
  detail: string
  tone: 'info' | 'warn' | 'pos'
}

export interface MonthSummary {
  step: number
  days: number
  incomeAccruedMinor: Minor
  feesBilledMinor: Minor
  feesSkipped: number
  contributionsMinor: Minor
  contributionsProcessed: number
  membershipBilledMinor: Minor
  fxStopsClosed: number
  fxStopOutsClosed: number
  distributionsPaid: number
  distributionsPaidMinor: Minor
  rolloversExpired: number
  brokerageSettledMinor: Minor
}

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
  distributionPreference: DistributionMethod
  incomeAccruedMinor: Minor
  lastAccrualStep: number
  feeBasisValueDaysMinor: number
  feeBasisDays: number
  feeBasisStep: number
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
  withdrawableMinor: Minor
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
  incomeAccruedMinor: Minor
  distributionsPendingMinor: Minor
  brokerageValueMinor: Minor
  retirementValueMinor: Minor
  fxEquityMinor: Minor
  managed: {
    managedAccountId: string
    packageId: PackageCode
    valueMinor: Minor
    costMinor: Minor
    unrealizedMinor: Minor
    incomeAccruedMinor: Minor
    distributionPreference: DistributionMethod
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
  kind: OpKind | 'reversal' | 'trade' | 'distribution' | 'fee' | 'contribution' | 'brokerage' | 'retirement' | 'fx' | 'other'
  cashDeltaMinor: Minor
}

export interface DepositOptions {
  method?: string
  holdDays?: number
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

export interface ApexState {
  version: 1
  market: { seed: number; step: number }
  ledger: { seq: number; entries: JournalEntry[] }
  seq: number
  customers: Customer[]
  cashByCustomer: [string, string][]
  managed: ManagedAccount[]
  managedByKey: [string, string][]
  ops: Op[]
  opByKey: [string, Op][]
  fundPositions: FundInvestment[]
  distributions: DistributionRecord[]
  fees: FeeRecord[]
  contributionPlans: ContributionPlan[]
  contributionEvents: ContributionEvent[]
  billingEvents: BillingEvent[]
  membership: [string, MembershipPlanId][]
  profiles: [string, FinancialProfile][]
  goals: WealthGoal[]
  brokerageLots: [string, Lot[]][]
  brokerageOrders: BrokerageOrder[]
  watchlists: [string, string[]][]
  brokerageSettlements: BrokerageSettlement[]
  retirementAccounts: RetirementAccount[]
  retirementByKey: [string, string][]
  retirementContributions: RetirementContribution[]
  indirectRollovers: IndirectRolloverOp[]
  fxPositions: FxPosition[]
  fxTrades: FxTradeRecord[]
}

export interface AnnualSummary {
  year: number
  depositsMinor: Minor
  withdrawalsMinor: Minor
  distributionsGrossMinor: Minor
  distributionsNetMinor: Minor
  feesMinor: Minor
  contributionsMinor: Minor
  membershipMinor: Minor
  retirementContributionsMinor: Minor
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
  private distributions: DistributionRecord[] = []
  private fees: FeeRecord[] = []
  private contributionPlans_ = new Map<string, ContributionPlan>()
  private contributionEvents_: ContributionEvent[] = []
  private billingEvents_: BillingEvent[] = []
  private membership = new Map<string, MembershipPlanId>()
  private profiles = new Map<string, FinancialProfile>()
  private goals_: WealthGoal[] = []
  private brokerageLotsByCustomer = new Map<string, Lot[]>()
  private brokerageOrders_: BrokerageOrder[] = []
  private brokerageSettlements_: BrokerageSettlement[] = []
  private orderByKey = new Map<string, BrokerageOrder>()
  private watchlists = new Map<string, string[]>()
  private retirementAccounts_ = new Map<string, RetirementAccount>()
  private retirementByKey = new Map<string, string>()
  private retirementContributions_: RetirementContribution[] = []
  private indirectRollovers: IndirectRolloverOp[] = []
  private fxPositions_: FxPosition[] = []
  private fxTrades_: FxTradeRecord[] = []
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
    feeRevenue: () => 'platform:fee-revenue',
    externalDistributions: () => 'external:distributions',
    brokerageCash: (cid: string) => `brokerage:cash:${cid}`,
    brokerageUnsettled: (cid: string) => `brokerage:unsettled:${cid}`,
    brokeragePositions: (cid: string) => `brokerage:positions:${cid}`,
    brokerageRealized: (cid: string) => `brokerage:realized:${cid}`,
    retirementCash: (rId: string) => `retirement:cash:${rId}`,
    retirementPositions: (rId: string) => `retirement:positions:${rId}`,
    retirementRealized: (rId: string) => `retirement:realized:${rId}`,
    fxCash: (cid: string) => `fx:cash:${cid}`,
    fxMargin: (cid: string) => `fx:margin:${cid}`,
    fxRealized: (cid: string) => `fx:realized:${cid}`,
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
    const step = this.market.currentStep()
    const availableMinor = this.ledger.balance(this.acc.cashAvailable(cashId))
    let heldMinor = 0
    for (const op of this.ops.values()) {
      if (op.kind !== 'deposit' || op.customerId !== customerId || op.status !== 'completed') continue
      if (op.availableStep != null && op.availableStep > step) heldMinor += op.amountMinor
    }
    return {
      availableMinor,
      withdrawableMinor: availableMinor - heldMinor,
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
    const holdDays = opts.holdDays ?? DEPOSIT_HOLD_DAYS[method] ?? 0
    const op: DepositOp = {
      id: this.id('dep'),
      kind: 'deposit',
      customerId,
      amountMinor,
      method,
      status: 'pending',
      holdDays,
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
    op.availableStep = this.market.currentStep() + op.holdDays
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
    const withdrawable = this.balances(customerId).withdrawableMinor
    if (amountMinor > withdrawable) {
      throw new ApexError(
        'INSUFFICIENT_FUNDS',
        `withdrawable cash ${withdrawable} is less than ${amountMinor} (deposits under collection hold are not withdrawable)`,
      )
    }
    const destination = opts.destination ?? 'Bank ••1234'
    const step = this.market.currentStep()
    const op: WithdrawalOp = {
      id: this.id('wdr'),
      kind: 'withdrawal',
      customerId,
      amountMinor,
      destination,
      status: 'processing',
      requestedStep: step,
      expectedArrivalStep: step + WITHDRAWAL_ARRIVAL_DAYS,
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
      distributionPreference: 'cash',
      incomeAccruedMinor: 0,
      lastAccrualStep: this.market.currentStep(),
      feeBasisValueDaysMinor: 0,
      feeBasisDays: 0,
      feeBasisStep: this.market.currentStep(),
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
    this.updateFeeBasis(acct)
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
    this.updateFeeBasis(acct)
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
        incomeAccruedMinor: acct.incomeAccruedMinor,
        distributionPreference: acct.distributionPreference,
      }
    })
    const incomeAccruedMinor = managed.reduce((s, m) => s + m.incomeAccruedMinor, 0)
    const funds = [...this.fundPositions.values()]
      .filter((p) => p.customerId === customerId && p.unitsMicro > 0)
      .map((p) => ({
        fundId: p.fundId,
        unitsMicro: p.unitsMicro,
        valueMinor: this.fundValue(customerId, p.fundId),
        costMinor: p.costMinor,
      }))
    const brokerageValueMinor = this.brokerageValue(customerId).totalMinor
    const retirementValueMinor = this.retirementAccounts(customerId).reduce(
      (s, a) => s + this.retirementValue(a.id, customerId).totalMinor,
      0,
    )
    const fxEquityMinor = this.fxValuation(customerId).equityMinor
    const distributionsPendingMinor = this.distributions
      .filter((d) => d.customerId === customerId && d.status === 'declared')
      .reduce((s, d) => s + d.netMinor, 0)
    const totalMinor =
      cash.availableMinor +
      cash.pendingInMinor +
      cash.reservedMinor +
      managed.reduce((s, m) => s + m.valueMinor, 0) +
      funds.reduce((s, f) => s + f.valueMinor, 0) +
      brokerageValueMinor +
      retirementValueMinor +
      fxEquityMinor
    return {
      cash,
      incomeAccruedMinor,
      distributionsPendingMinor,
      brokerageValueMinor,
      retirementValueMinor,
      fxEquityMinor,
      managed,
      funds,
      totalMinor,
    }
  }

  customerOps(customerId: string): Op[] {
    this.assertCustomer(customerId)
    return [...this.ops.values()]
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  allCustomers(): Customer[] {
    return [...this.customers.values()]
  }

  allOps(): Op[] {
    return [...this.ops.values()].sort((a, b) => b.createdAt - a.createdAt)
  }

  allManagedAccounts(): ManagedAccount[] {
    return [...this.managed.values()]
  }

  ledgerAccounts(): { accountId: string; balanceMinor: Minor }[] {
    return this.ledger.accountBalances()
  }

  journalEntries(limit = 200): JournalEntry[] {
    return this.ledger
      .allEntries()
      .sort((a, b) => b.ts - a.ts)
      .slice(0, limit)
  }

  exportState(): ApexState {
    return {
      version: 1,
      market: this.market.exportState(),
      ledger: this.ledger.exportState(),
      seq: this.seq,
      customers: [...this.customers.values()],
      cashByCustomer: [...this.cashByCustomer.entries()],
      managed: [...this.managed.values()],
      managedByKey: [...this.managedByKey.entries()],
      ops: [...this.ops.values()],
      opByKey: [...this.opByKey.entries()],
      fundPositions: [...this.fundPositions.values()],
      distributions: [...this.distributions],
      fees: [...this.fees],
      contributionPlans: [...this.contributionPlans_.values()],
      contributionEvents: [...this.contributionEvents_],
      billingEvents: [...this.billingEvents_],
      membership: [...this.membership.entries()],
      profiles: [...this.profiles.entries()],
      goals: [...this.goals_],
      brokerageLots: [...this.brokerageLotsByCustomer.entries()],
      brokerageOrders: [...this.brokerageOrders_],
      watchlists: [...this.watchlists.entries()],
      brokerageSettlements: [...this.brokerageSettlements_],
      retirementAccounts: [...this.retirementAccounts_.values()],
      retirementByKey: [...this.retirementByKey.entries()],
      retirementContributions: [...this.retirementContributions_],
      indirectRollovers: [...this.indirectRollovers],
      fxPositions: [...this.fxPositions_],
      fxTrades: [...this.fxTrades_],
    }
  }

  static fromState(state: ApexState): ApexEngine {
    if (state.version !== 1) {
      throw new ApexError('INVALID_STATE', `unsupported snapshot version ${state.version}`)
    }
    const engine = new ApexEngine(state.market.seed)
    engine.market.loadState(state.market)
    engine.ledger.loadState(state.ledger)
    engine.seq = state.seq
    for (const c of state.customers) engine.customers.set(c.id, c)
    for (const [k, v] of state.cashByCustomer) engine.cashByCustomer.set(k, v)
    for (const a of state.managed) engine.managed.set(a.id, a)
    for (const [k, v] of state.managedByKey) engine.managedByKey.set(k, v)
    for (const o of state.ops) engine.ops.set(o.id, o)
    for (const [k, v] of state.opByKey) engine.opByKey.set(k, v)
    for (const p of state.fundPositions) engine.fundPositions.set(`${p.customerId}:${p.fundId}`, p)
    engine.distributions = [...state.distributions]
    engine.fees = [...state.fees]
    for (const p of state.contributionPlans) engine.contributionPlans_.set(p.id, p)
    engine.contributionEvents_ = [...state.contributionEvents]
    engine.billingEvents_ = [...state.billingEvents]
    for (const [k, v] of state.membership) engine.membership.set(k, v)
    for (const [k, v] of state.profiles) engine.profiles.set(k, v)
    engine.goals_ = [...state.goals]
    for (const [k, v] of state.brokerageLots) engine.brokerageLotsByCustomer.set(k, v)
    engine.brokerageOrders_ = [...state.brokerageOrders]
    for (const o of state.brokerageOrders) {
      if (o.idempotencyKey) engine.orderByKey.set(o.idempotencyKey, o)
    }
    for (const [k, v] of state.watchlists) engine.watchlists.set(k, v)
    engine.brokerageSettlements_ = [...state.brokerageSettlements]
    for (const a of state.retirementAccounts) engine.retirementAccounts_.set(a.id, a)
    for (const [k, v] of state.retirementByKey) engine.retirementByKey.set(k, v)
    engine.retirementContributions_ = [...state.retirementContributions]
    engine.indirectRollovers = [...state.indirectRollovers]
    engine.fxPositions_ = [...state.fxPositions]
    engine.fxTrades_ = [...state.fxTrades]
    return engine
  }

  annualSummaries(customerId: string): AnnualSummary[] {
    this.assertCustomer(customerId)
    const byYear = new Map<number, AnnualSummary>()
    const rowFor = (ts: number): AnnualSummary => {
      const year = new Date(ts).getFullYear()
      let row = byYear.get(year)
      if (!row) {
        row = {
          year,
          depositsMinor: 0,
          withdrawalsMinor: 0,
          distributionsGrossMinor: 0,
          distributionsNetMinor: 0,
          feesMinor: 0,
          contributionsMinor: 0,
          membershipMinor: 0,
          retirementContributionsMinor: 0,
        }
        byYear.set(year, row)
      }
      return row
    }
    for (const op of this.ops.values()) {
      if (op.customerId !== customerId) continue
      if (op.kind === 'deposit' && op.status === 'completed') rowFor(op.createdAt).depositsMinor += op.amountMinor
      if (op.kind === 'withdrawal' && op.status === 'completed') rowFor(op.createdAt).withdrawalsMinor += op.amountMinor
    }
    for (const d of this.distributions) {
      if (d.customerId !== customerId || d.status !== 'paid') continue
      rowFor(d.createdAt).distributionsGrossMinor += d.grossMinor
      rowFor(d.createdAt).distributionsNetMinor += d.netMinor
    }
    for (const f of this.fees) {
      if (f.customerId === customerId && f.status === 'billed') rowFor(f.createdAt).feesMinor += f.amountMinor
    }
    for (const e of this.contributionEvents_) {
      if (e.customerId === customerId) rowFor(e.createdAt).contributionsMinor += e.amountMinor
    }
    for (const b of this.billingEvents_) {
      if (b.customerId === customerId) rowFor(b.createdAt).membershipMinor += b.amountMinor
    }
    for (const rc of this.retirementContributions_) {
      if (rc.customerId === customerId) rowFor(rc.createdAt).retirementContributionsMinor += rc.amountMinor
    }
    return [...byYear.values()].sort((a, b) => b.year - a.year)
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
    accounts.add(this.acc.brokerageCash(customerId))
    accounts.add(this.acc.brokeragePositions(customerId))
    accounts.add(this.acc.brokerageRealized(customerId))
    for (const ret of this.retirementAccounts(customerId)) {
      accounts.add(this.acc.retirementCash(ret.id))
      accounts.add(this.acc.retirementPositions(ret.id))
      accounts.add(this.acc.retirementRealized(ret.id))
    }
    accounts.add(this.acc.fxCash(customerId))
    accounts.add(this.acc.fxMargin(customerId))
    accounts.add(this.acc.fxRealized(customerId))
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

  private updateFeeBasis(acct: ManagedAccount): void {
    const step = this.market.currentStep()
    const days = step - acct.feeBasisStep
    if (days <= 0) return
    const value = this.portfolioValue(acct.id, acct.ownerId).totalMinor
    acct.feeBasisValueDaysMinor += value * days
    acct.feeBasisDays += days
    acct.feeBasisStep = step
  }

  private accrueIncomeFor(acct: ManagedAccount): Minor {
    const days = this.market.currentStep() - acct.lastAccrualStep
    if (days <= 0) return 0
    let income = 0
    for (const lot of acct.lots) {
      const value = this.lotValue(lot)
      if (value <= 0) continue
      income += Math.round((value * securityById(lot.securityId).yieldBps * days) / (10_000 * 365))
    }
    acct.incomeAccruedMinor += income
    acct.lastAccrualStep = this.market.currentStep()
    return income
  }

  advanceMarket(count = 1): void {
    this.market.advance(count)
    for (const acct of this.managed.values()) this.updateFeeBasis(acct)
  }

  runMonth(customerId: string): MonthSummary {
    this.assertCustomer(customerId)
    const days = 30
    this.market.advance(days)
    for (const acct of this.managed.values()) this.updateFeeBasis(acct)
    const step = this.market.currentStep()

    let incomeAccruedMinor = 0
    for (const acct of this.managedAccounts(customerId)) {
      incomeAccruedMinor += this.accrueIncomeFor(acct)
    }

    let feesBilledMinor = 0
    let feesSkipped = 0
    for (const acct of this.managedAccounts(customerId)) {
      const pkg = packageById(acct.packageId)
      if (pkg.feeBpsAnnual == null) continue
      const value = acct.feeBasisDays > 0 ? Math.round(acct.feeBasisValueDaysMinor / acct.feeBasisDays) : this.portfolioValue(acct.id, customerId).totalMinor
      const fee = Math.round((acct.feeBasisValueDaysMinor * pkg.feeBpsAnnual) / (10_000 * 365))
      if (fee <= 0) continue
      const cashId = this.cashAccountId(customerId)
      const available = this.ledger.balance(this.acc.cashAvailable(cashId))
      const record: FeeRecord = {
        id: this.id('fee'),
        customerId,
        managedAccountId: acct.id,
        packageId: acct.packageId,
        valueMinor: value,
        feeBpsAnnual: pkg.feeBpsAnnual,
        amountMinor: fee,
        status: 'billed',
        createdAt: Date.now(),
      }
      if (available >= fee) {
        this.ledger.post({
          description: `Management fee billed (${pkg.name})`,
          lines: [
            { accountId: this.acc.feeRevenue(), amountMinor: fee },
            { accountId: this.acc.cashAvailable(cashId), amountMinor: -fee },
          ],
          idempotencyKey: `${acct.id}:fee:${step}`,
        })
        feesBilledMinor += fee
      } else {
        record.status = 'skipped-insufficient-funds'
        feesSkipped += 1
      }
      this.fees.push(record)
      acct.feeBasisValueDaysMinor = 0
      acct.feeBasisDays = 0
    }

    let contributionsMinor = 0
    let contributionsProcessed = 0
    for (const plan of this.contributionPlans_.values()) {
      if (plan.customerId !== customerId || plan.status !== 'active') continue
      if (plan.nextRunStep > step) continue
      const runKey = `${plan.id}:${plan.nextRunStep}`
      const dep = this.deposit(customerId, plan.amountMinor, { method: `recurring ${plan.frequency}`, idempotencyKey: runKey })
      if (dep.status === 'pending') this.confirmDeposit(dep.id)
      this.contributionEvents_.push({
        id: this.id('cne'),
        kind: 'contribution',
        planId: plan.id,
        customerId,
        amountMinor: plan.amountMinor,
        depositId: dep.id,
        status: 'completed',
        createdAt: Date.now(),
      })
      plan.nextRunStep += FREQUENCY_DAYS[plan.frequency]
      contributionsMinor += plan.amountMinor
      contributionsProcessed += 1
    }

    const planId = this.membershipPlan(customerId)
    const membershipDef = MEMBERSHIP_PLANS.find((m) => m.id === planId)
    let membershipBilledMinor = 0
    if (membershipDef && membershipDef.priceMinor > 0) {
      this.billingEvents_.push({
        id: this.id('bil'),
        kind: 'membership-billing',
        customerId,
        planId,
        amountMinor: membershipDef.priceMinor,
        status: 'simulated',
        createdAt: Date.now(),
      })
      membershipBilledMinor = membershipDef.priceMinor
    }

    const fxStopsClosed = this.evaluateFxStops(customerId).length
    const fxStopOutsClosed = this.enforceFxStopOut(customerId).length
    const distributionsPaid = this.settleDistributions(customerId)
    const rolloversExpired = this.expireIndirectRollovers(customerId).length
    const brokerageSettledMinor = this.settleBrokerage(customerId)

    return {
      step,
      days,
      incomeAccruedMinor,
      feesBilledMinor,
      feesSkipped,
      contributionsMinor,
      contributionsProcessed,
      membershipBilledMinor,
      fxStopsClosed,
      fxStopOutsClosed,
      distributionsPaid: distributionsPaid.length,
      distributionsPaidMinor: distributionsPaid.reduce((s, d) => s + d.netMinor, 0),
      rolloversExpired,
      brokerageSettledMinor,
    }
  }

  advanceDay(): void {
    this.market.advance(1)
    for (const acct of this.managed.values()) this.updateFeeBasis(acct)
    for (const id of this.customers.keys()) {
      this.evaluateFxStops(id)
      this.enforceFxStopOut(id)
      this.settleDistributions(id)
      this.expireIndirectRollovers(id)
      this.settleBrokerage(id)
    }
  }

  runMonthForAll(): MonthSummary[] {
    return [...this.customers.keys()].map((id) => this.runMonth(id))
  }

  declareDistributions(customerId: string): DistributionRecord[] {
    this.assertCustomer(customerId)
    const declared: DistributionRecord[] = []
    for (const acct of this.managedAccounts(customerId)) {
      const periodDays = this.market.currentStep() - acct.lastAccrualStep
      this.accrueIncomeFor(acct)
      const gross = acct.incomeAccruedMinor
      if (gross <= 0) continue
      const withheld = 0
      const net = gross - withheld
      const step = this.market.currentStep()
      const record: DistributionRecord = {
        id: this.id('dis'),
        kind: 'distribution',
        customerId,
        managedAccountId: acct.id,
        packageId: acct.packageId,
        periodDays,
        grossMinor: gross,
        feeMinor: 0,
        withheldMinor: withheld,
        netMinor: net,
        method: acct.distributionPreference,
        status: 'declared',
        declarationStep: step,
        recordStep: step + 1,
        exDividendStep: step + 1,
        payableStep: step + 3,
        createdAt: Date.now(),
      }
      acct.incomeAccruedMinor = 0
      acct.lastAccrualStep = this.market.currentStep()
      this.distributions.push(record)
      declared.push(record)
    }
    return declared
  }

  settleDistributions(customerId: string): DistributionRecord[] {
    this.assertCustomer(customerId)
    const cashId = this.cashAccountId(customerId)
    const step = this.market.currentStep()
    const settled: DistributionRecord[] = []
    for (const record of this.distributions) {
      if (record.customerId !== customerId || record.status !== 'declared') continue
      if (record.payableStep > step) continue
      const pkg = packageById(record.packageId)
      const net = record.netMinor
      if (record.method === 'cash') {
        const { entry } = this.ledger.post({
          description: `Distribution paid to Apex Cash (${pkg.name})`,
          lines: [
            { accountId: this.acc.cashAvailable(cashId), amountMinor: net },
            { accountId: this.acc.externalDistributions(), amountMinor: -net },
          ],
          idempotencyKey: `${record.id}:pay`,
        })
        record.settledEntryId = entry.id
      } else {
        const { entry } = this.ledger.post({
          description: `Distribution reinvested (${pkg.name})`,
          lines: [
            { accountId: this.acc.managedCash(record.managedAccountId), amountMinor: net },
            { accountId: this.acc.externalDistributions(), amountMinor: -net },
          ],
          idempotencyKey: `${record.id}:reinv`,
        })
        record.settledEntryId = entry.id
        const acct = this.managed.get(record.managedAccountId)
        if (acct) {
          this.updateFeeBasis(acct)
          this.executeMandate(acct, net, record.id)
        }
      }
      record.status = 'paid'
      settled.push(record)
    }
    return settled
  }

  setDistributionPreference(customerId: string, managedAccountId: string, method: DistributionMethod): ManagedAccount {
    const acct = this.managedAccount(managedAccountId, customerId)
    acct.distributionPreference = method
    return acct
  }

  listDistributions(customerId: string): DistributionRecord[] {
    this.assertCustomer(customerId)
    return this.distributions
      .filter((d) => d.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  listFees(customerId: string): FeeRecord[] {
    this.assertCustomer(customerId)
    return this.fees
      .filter((f) => f.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  createContributionPlan(customerId: string, amountMinor: Minor, frequency: ContributionFrequency): ContributionPlan {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'contribution amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'contribution must be positive')
    if (!(frequency in FREQUENCY_DAYS)) throw new ApexError('INVALID_AMOUNT', `unsupported frequency ${frequency}`)
    const plan: ContributionPlan = {
      id: this.id('cnp'),
      customerId,
      amountMinor,
      frequency,
      method: 'ach',
      status: 'active',
      nextRunStep: this.market.currentStep() + FREQUENCY_DAYS[frequency],
      createdAt: Date.now(),
    }
    this.contributionPlans_.set(plan.id, plan)
    return plan
  }

  private contributionPlan(customerId: string, planId: string): ContributionPlan {
    const plan = this.contributionPlans_.get(planId)
    if (!plan || plan.customerId !== customerId) {
      throw new ApexError('NOT_FOUND', `contribution plan ${planId} not found`)
    }
    return plan
  }

  pauseContributionPlan(customerId: string, planId: string): ContributionPlan {
    const plan = this.contributionPlan(customerId, planId)
    if (plan.status !== 'active') throw new ApexError('INVALID_STATE', `plan is ${plan.status}`)
    plan.status = 'paused'
    return plan
  }

  resumeContributionPlan(customerId: string, planId: string): ContributionPlan {
    const plan = this.contributionPlan(customerId, planId)
    if (plan.status !== 'paused') throw new ApexError('INVALID_STATE', `plan is ${plan.status}`)
    plan.status = 'active'
    if (plan.nextRunStep <= this.market.currentStep()) {
      plan.nextRunStep = this.market.currentStep() + FREQUENCY_DAYS[plan.frequency]
    }
    return plan
  }

  cancelContributionPlan(customerId: string, planId: string): ContributionPlan {
    const plan = this.contributionPlan(customerId, planId)
    if (plan.status === 'cancelled') throw new ApexError('INVALID_STATE', 'plan is already cancelled')
    plan.status = 'cancelled'
    return plan
  }

  contributionPlans(customerId: string): ContributionPlan[] {
    this.assertCustomer(customerId)
    return [...this.contributionPlans_.values()]
      .filter((p) => p.customerId === customerId && p.status !== 'cancelled')
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  contributionEvents(customerId: string): ContributionEvent[] {
    this.assertCustomer(customerId)
    return this.contributionEvents_
      .filter((e) => e.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  membershipPlan(customerId: string): MembershipPlanId {
    return this.membership.get(customerId) ?? 'essential'
  }

  membershipPlans(): typeof MEMBERSHIP_PLANS {
    return MEMBERSHIP_PLANS
  }

  subscribeMembership(customerId: string, planId: MembershipPlanId): MembershipPlanId {
    this.assertCustomer(customerId)
    if (!MEMBERSHIP_PLANS.some((m) => m.id === planId)) {
      throw new ApexError('NOT_FOUND', `membership plan ${planId} not found`)
    }
    this.membership.set(customerId, planId)
    return planId
  }

  cancelMembership(customerId: string): MembershipPlanId {
    this.assertCustomer(customerId)
    this.membership.set(customerId, 'essential')
    return 'essential'
  }

  billingEvents(customerId: string): BillingEvent[] {
    this.assertCustomer(customerId)
    return this.billingEvents_
      .filter((b) => b.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  getProfile(customerId: string): FinancialProfile {
    this.assertCustomer(customerId)
    let profile = this.profiles.get(customerId)
    if (!profile) {
      profile = {
        monthlyIncomeMinor: 0,
        monthlyExpensesMinor: 0,
        riskTolerance: 'Moderate',
        horizon: '5–7 years',
        distributionPreference: 'cash',
      }
      this.profiles.set(customerId, profile)
    }
    return profile
  }

  updateProfile(customerId: string, patch: Partial<FinancialProfile>): FinancialProfile {
    const profile = this.getProfile(customerId)
    Object.assign(profile, patch)
    return profile
  }

  createGoal(customerId: string, name: string, targetMinor: Minor, targetMonths: number): WealthGoal {
    this.assertCustomer(customerId)
    assertInt(targetMinor, 'goal target')
    if (targetMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'goal target must be positive')
    if (!Number.isInteger(targetMonths) || targetMonths < 1) {
      throw new ApexError('INVALID_AMOUNT', 'goal horizon must be at least 1 month')
    }
    const goal: WealthGoal = {
      id: this.id('goal'),
      customerId,
      name,
      targetMinor,
      targetMonths,
      createdAt: Date.now(),
    }
    this.goals_.push(goal)
    return goal
  }

  updateGoal(customerId: string, goalId: string, patch: Partial<Pick<WealthGoal, 'name' | 'targetMinor' | 'targetMonths'>>): WealthGoal {
    const goal = this.goals_.find((g) => g.id === goalId && g.customerId === customerId)
    if (!goal) throw new ApexError('NOT_FOUND', `goal ${goalId} not found`)
    Object.assign(goal, patch)
    return goal
  }

  deleteGoal(customerId: string, goalId: string): void {
    const before = this.goals_.length
    this.goals_ = this.goals_.filter((g) => !(g.id === goalId && g.customerId === customerId))
    if (this.goals_.length === before) throw new ApexError('NOT_FOUND', `goal ${goalId} not found`)
  }

  goals(customerId: string): GoalView[] {
    this.assertCustomer(customerId)
    return this.goals_
      .filter((g) => g.customerId === customerId)
      .map((g) => {
        const managed = this.managedAccounts(customerId).reduce((s, a) => {
          return s + this.portfolioValue(a.id, customerId).totalMinor
        }, 0)
        const funds = [...this.fundPositions.values()]
          .filter((p) => p.customerId === customerId)
          .reduce((s, p) => s + this.fundValue(customerId, p.fundId), 0)
        const currentMinor = managed + funds
        const progressPct = Math.min(100, Math.round((currentMinor / g.targetMinor) * 100))
        return { ...g, currentMinor, progressPct, requiredMonthlyMinor: requiredMonthly(currentMinor, g.targetMinor, g.targetMonths) }
      })
  }

  insights(customerId: string): Insight[] {
    this.assertCustomer(customerId)
    const out: Insight[] = []
    const accounts = this.managedAccounts(customerId)
    const accrued = accounts.reduce((s, a) => s + a.incomeAccruedMinor, 0)
    if (accrued > 0) {
      const oldest = Math.min(...accounts.map((a) => a.lastAccrualStep))
      const elapsed = Math.max(1, this.market.currentStep() - oldest)
      const annualized = Math.round((accrued * 365) / elapsed)
      out.push({
        title: 'Income run-rate',
        detail: `Your portfolios have accrued ${fmtUsd(accrued)} of income. At the current pace that is roughly ${fmtUsd(annualized)} per year before fees.`,
        tone: 'pos',
      })
    }
    const feesBilled = this.fees
      .filter((f) => f.customerId === customerId && f.status === 'billed')
      .reduce((s, f) => s + f.amountMinor, 0)
    if (feesBilled > 0) {
      out.push({
        title: 'Management fees',
        detail: `You have been billed ${fmtUsd(feesBilled)} in management fees so far. Fees are calculated monthly on managed portfolio value, never on Apex Cash.`,
        tone: 'info',
      })
    }
    const values = accounts.map((a) => ({ pkg: a.packageId, value: this.portfolioValue(a.id, customerId).totalMinor }))
    const managedTotal = values.reduce((s, v) => s + v.value, 0)
    if (managedTotal > 0) {
      const largest = values.reduce((a, b) => (b.value > a.value ? b : a))
      const share = Math.round((largest.value / managedTotal) * 100)
      out.push({
        title: 'Allocation concentration',
        detail:
          share > 60
            ? `${packageById(largest.pkg).name} holds ${share}% of your managed investments. Consider whether a broader allocation fits your goals.`
            : `Your largest allocation is ${packageById(largest.pkg).name} at ${share}% of managed investments.`,
        tone: share > 60 ? 'warn' : 'info',
      })
    }
    const cash = this.balances(customerId)
    const ov = this.overview(customerId)
    if (ov.totalMinor > 0) {
      const cashShare = Math.round((cash.availableMinor / ov.totalMinor) * 100)
      out.push({
        title: 'Cash position',
        detail: `${fmtUsd(cash.availableMinor)} (${cashShare}%) of your wealth is available cash, ready to allocate or withdraw at any time.`,
        tone: 'info',
      })
    }
    return out
  }

  tradableSecurities(): typeof SECURITIES {
    return SECURITIES.filter((s) => s.liquid)
  }

  private brokerageLotList(customerId: string): Lot[] {
    let lots = this.brokerageLotsByCustomer.get(customerId)
    if (!lots) {
      lots = []
      this.brokerageLotsByCustomer.set(customerId, lots)
    }
    return lots
  }

  brokerageBalance(customerId: string): Minor {
    this.assertCustomer(customerId)
    return this.ledger.balance(this.acc.brokerageCash(customerId))
  }

  brokeragePositions(customerId: string): BrokeragePosition[] {
    this.assertCustomer(customerId)
    return (this.brokerageLotsByCustomer.get(customerId) ?? [])
      .filter((l) => l.unitsMicro > 0)
      .map((l) => {
        const value = scaledValue(l.unitsMicro, this.market.priceCents(l.securityId))
        return {
          securityId: l.securityId,
          name: securityById(l.securityId).name,
          unitsMicro: l.unitsMicro,
          costMinor: l.costMinor,
          valueMinor: value,
          unrealizedMinor: value - l.costMinor,
        }
      })
  }

  brokerageValue(customerId: string): BrokerageValuation {
    this.assertCustomer(customerId)
    const cashMinor = this.brokerageBalance(customerId)
    const unsettledMinor = this.brokerageUnsettledMinor(customerId)
    const positions = this.brokeragePositions(customerId)
    const positionsValueMinor = positions.reduce((s, p) => s + p.valueMinor, 0)
    const costMinor = positions.reduce((s, p) => s + p.costMinor, 0)
    return {
      cashMinor,
      unsettledMinor,
      positionsValueMinor,
      costMinor,
      unrealizedMinor: positionsValueMinor - costMinor,
      totalMinor: cashMinor + unsettledMinor + positionsValueMinor,
    }
  }

  brokerageUnsettledMinor(customerId: string): Minor {
    this.assertCustomer(customerId)
    return this.ledger.balance(this.acc.brokerageUnsettled(customerId))
  }

  settleBrokerage(customerId: string): Minor {
    this.assertCustomer(customerId)
    const step = this.market.currentStep()
    let settledMinor = 0
    for (const s of [...this.brokerageSettlements_]) {
      if (s.customerId !== customerId || s.settleStep > step) continue
      this.ledger.post({
        description: 'Brokerage sale proceeds settled (T+1)',
        lines: [
          { accountId: this.acc.brokerageCash(customerId), amountMinor: s.amountMinor },
          { accountId: this.acc.brokerageUnsettled(customerId), amountMinor: -s.amountMinor },
        ],
        idempotencyKey: `${s.id}:settle`,
      })
      this.brokerageSettlements_ = this.brokerageSettlements_.filter((x) => x.id !== s.id)
      settledMinor += s.amountMinor
    }
    return settledMinor
  }

  fundBrokerage(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): void {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'brokerage funding amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'brokerage funding must be positive')
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    this.ledger.post({
      description: 'Brokerage funding from Apex Cash',
      lines: [
        { accountId: this.acc.brokerageCash(customerId), amountMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:bfund` : undefined,
    })
  }

  withdrawBrokerage(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): void {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'brokerage withdrawal amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'brokerage withdrawal must be positive')
    const cashId = this.cashAccountId(customerId)
    const brokerageCash = this.ledger.balance(this.acc.brokerageCash(customerId))
    if (amountMinor > brokerageCash) {
      throw new ApexError('INSUFFICIENT_FUNDS', `brokerage cash ${brokerageCash} is less than ${amountMinor}`)
    }
    this.ledger.post({
      description: 'Brokerage withdrawal to Apex Cash',
      lines: [
        { accountId: this.acc.cashAvailable(cashId), amountMinor },
        { accountId: this.acc.brokerageCash(customerId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:bwd` : undefined,
    })
  }

  placeBrokerageOrder(
    customerId: string,
    side: 'buy' | 'sell',
    securityId: string,
    amountMinor: Minor,
    opts: IdempotencyOptions = {},
  ): BrokerageOrder {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'order amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'order amount must be positive')
    const security = SECURITIES.find((s) => s.id === securityId)
    if (!security) throw new ApexError('NOT_FOUND', `unknown security ${securityId}`)
    if (!security.liquid) {
      throw new ApexError('INVALID_STATE', `${security.name} is not tradable in the brokerage`)
    }
    if (opts.idempotencyKey) {
      const existing = this.orderByKey.get(opts.idempotencyKey)
      if (existing) return existing
    }
    const priceCents = this.market.priceCents(securityId)
    const lots = this.brokerageLotList(customerId)
    let totalUnits = 0
    if (side === 'buy') {
      const brokerageCash = this.ledger.balance(this.acc.brokerageCash(customerId))
      if (amountMinor > brokerageCash) {
        throw new ApexError('INSUFFICIENT_FUNDS', `brokerage cash ${brokerageCash} is less than ${amountMinor}`)
      }
      const unitsMicro = Math.floor((amountMinor * 1_000_000) / priceCents)
      if (unitsMicro <= 0) throw new ApexError('INVALID_AMOUNT', 'order amount is too small at the current price')
      const costMinor = scaledValue(unitsMicro, priceCents)
      this.ledger.post({
        description: `Brokerage buy ${security.name}`,
        lines: [
          { accountId: this.acc.brokeragePositions(customerId), amountMinor: costMinor },
          { accountId: this.acc.brokerageCash(customerId), amountMinor: -costMinor },
        ],
        idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:bbuy` : undefined,
      })
      const lot = lots.find((l) => l.securityId === securityId)
      if (lot) {
        lot.unitsMicro += unitsMicro
        lot.costMinor += costMinor
      } else {
        lots.push({ securityId, unitsMicro, costMinor })
      }
      totalUnits = unitsMicro
    } else {
      const held = lots
        .filter((l) => l.securityId === securityId && l.unitsMicro > 0)
        .reduce((s, l) => s + scaledValue(l.unitsMicro, priceCents), 0)
      if (held <= 0) throw new ApexError('NOT_FOUND', `no brokerage position in ${security.name}`)
      if (amountMinor > held) {
        throw new ApexError('INSUFFICIENT_FUNDS', `position value ${held} is less than ${amountMinor}`)
      }
      const fraction = amountMinor / held
      let saleProceeds = 0
      for (const lot of lots.filter((l) => l.securityId === securityId && l.unitsMicro > 0)) {
        const sellUnits = Math.min(lot.unitsMicro, Math.round(lot.unitsMicro * fraction))
        if (sellUnits <= 0) continue
        const proceeds = scaledValue(sellUnits, priceCents)
        const costSold = Math.round((lot.costMinor * sellUnits) / lot.unitsMicro)
        const realized = proceeds - costSold
        this.ledger.post({
          description: `Brokerage sell ${security.name}`,
          lines: [
            { accountId: this.acc.brokerageUnsettled(customerId), amountMinor: proceeds },
            { accountId: this.acc.brokeragePositions(customerId), amountMinor: -costSold },
            { accountId: this.acc.brokerageRealized(customerId), amountMinor: -realized },
          ],
          idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:bsell:${lot.securityId}` : undefined,
        })
        lot.unitsMicro -= sellUnits
        lot.costMinor -= costSold
        totalUnits += sellUnits
        saleProceeds += proceeds
      }
      if (saleProceeds > 0) {
        this.brokerageSettlements_.push({
          id: this.id('bst'),
          customerId,
          amountMinor: saleProceeds,
          settleStep: this.market.currentStep() + 1,
        })
      }
      for (const lot of lots) {
        if (lot.securityId === securityId && lot.unitsMicro === 0) lot.costMinor = 0
      }
    }
    const order: BrokerageOrder = {
      id: this.id('ord'),
      kind: 'brokerage-order',
      customerId,
      side,
      securityId,
      amountMinor,
      unitsMicro: totalUnits,
      status: 'filled',
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.brokerageOrders_.push(order)
    if (opts.idempotencyKey) this.orderByKey.set(opts.idempotencyKey, order)
    return order
  }

  brokerageOrders(customerId: string): BrokerageOrder[] {
    this.assertCustomer(customerId)
    return this.brokerageOrders_
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  watchlist(customerId: string): string[] {
    this.assertCustomer(customerId)
    return this.watchlists.get(customerId) ?? []
  }

  addToWatchlist(customerId: string, securityId: string): string[] {
    this.assertCustomer(customerId)
    if (!SECURITIES.some((s) => s.id === securityId)) {
      throw new ApexError('NOT_FOUND', `unknown security ${securityId}`)
    }
    const list = this.watchlists.get(customerId) ?? []
    if (!list.includes(securityId)) list.push(securityId)
    this.watchlists.set(customerId, list)
    return list
  }

  removeFromWatchlist(customerId: string, securityId: string): string[] {
    this.assertCustomer(customerId)
    const list = (this.watchlists.get(customerId) ?? []).filter((s) => s !== securityId)
    this.watchlists.set(customerId, list)
    return list
  }

  retirementAccounts(customerId: string): RetirementAccount[] {
    this.assertCustomer(customerId)
    return [...this.retirementAccounts_.values()]
      .filter((a) => a.customerId === customerId)
      .sort((a, b) => a.createdAt - b.createdAt)
  }

  private retirementAccount(accountId: string, requesterId: string): RetirementAccount {
    const acct = this.retirementAccounts_.get(accountId)
    if (!acct) throw new ApexError('NOT_FOUND', `retirement account ${accountId} not found`)
    if (acct.customerId !== requesterId) {
      throw new ApexError('NOT_OWNER', 'retirement account belongs to a different customer')
    }
    return acct
  }

  openRetirementAccount(
    customerId: string,
    type: RetirementAccountType,
    fundingSource: 'contribution' | 'rollover' = 'contribution',
  ): RetirementAccount {
    this.assertCustomer(customerId)
    if (!['traditional', 'roth', 'sep'].includes(type)) {
      throw new ApexError('INVALID_AMOUNT', `unsupported retirement account type ${type}`)
    }
    const key = `${customerId}:${type}`
    const existingId = this.retirementByKey.get(key)
    if (existingId) return this.retirementAccounts_.get(existingId)!
    const acct: RetirementAccount = {
      id: this.id('ret'),
      customerId,
      type,
      lots: [],
      fundingSource,
      createdAt: Date.now(),
    }
    this.retirementAccounts_.set(acct.id, acct)
    this.retirementByKey.set(key, acct.id)
    return acct
  }

  contributeRetirement(
    customerId: string,
    accountId: string,
    amountMinor: Minor,
    source: 'contribution' | 'rollover' = 'contribution',
    opts: IdempotencyOptions = {},
  ): RetirementContribution {
    const acct = this.retirementAccount(accountId, customerId)
    assertInt(amountMinor, 'retirement contribution amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'retirement contribution must be positive')
    const step = this.market.currentStep()
    if (source === 'contribution') {
      const used = this.retirementContributions_
        .filter((c) => c.customerId === customerId && c.source === 'contribution' && c.step > step - 365)
        .reduce((s, c) => s + c.amountMinor, 0)
      if (used + amountMinor > RETIREMENT_RULES.contributionLimitMinor) {
        throw new ApexError(
          'INVALID_AMOUNT',
          `annual IRA contribution limit is ${RETIREMENT_RULES.contributionLimitMinor}; ${used} already contributed in the last 365 days`,
        )
      }
    }
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    this.ledger.post({
      description: source === 'rollover' ? `Retirement rollover in (${acct.type})` : `Retirement contribution (${acct.type})`,
      lines: [
        { accountId: this.acc.retirementCash(acct.id), amountMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:rcon` : undefined,
    })
    const record: RetirementContribution = {
      id: this.id('rcn'),
      kind: 'retirement-contribution',
      accountId,
      customerId,
      amountMinor,
      source,
      step,
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.retirementContributions_.push(record)
    return record
  }

  requestIndirectRollover(
    customerId: string,
    accountId: string,
    amountMinor: Minor,
    opts: IdempotencyOptions = {},
  ): IndirectRolloverOp {
    this.retirementAccount(accountId, customerId)
    assertInt(amountMinor, 'rollover amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'rollover must be positive')
    if (opts.idempotencyKey) {
      const existing = this.indirectRollovers.find((r) => r.idempotencyKey === opts.idempotencyKey)
      if (existing) return existing
    }
    const step = this.market.currentStep()
    const lastCompleted = this.indirectRollovers
      .filter((r) => r.customerId === customerId && r.status === 'completed' && r.requestedStep > step - RETIREMENT_RULES.indirectRolloverGapDays)
    if (lastCompleted.length > 0) {
      throw new ApexError('INVALID_STATE', 'only one indirect IRA-to-IRA rollover is allowed per 12 months')
    }
    if (this.indirectRollovers.some((r) => r.customerId === customerId && r.status === 'pending')) {
      throw new ApexError('INVALID_STATE', 'an indirect rollover is already pending')
    }
    const op: IndirectRolloverOp = {
      id: this.id('iro'),
      kind: 'indirect-rollover',
      customerId,
      accountId,
      amountMinor,
      status: 'pending',
      requestedStep: step,
      deadlineStep: step + RETIREMENT_RULES.indirectRolloverDays,
      ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
      createdAt: Date.now(),
    }
    this.indirectRollovers.push(op)
    return op
  }

  confirmIndirectRollover(opId: string): IndirectRolloverOp {
    const op = this.indirectRollovers.find((r) => r.id === opId)
    if (!op) throw new ApexError('NOT_FOUND', `indirect rollover ${opId} not found`)
    if (op.status !== 'pending') throw new ApexError('INVALID_STATE', `indirect rollover is ${op.status}`)
    if (this.market.currentStep() > op.deadlineStep) {
      op.status = 'expired'
      throw new ApexError('INVALID_STATE', `60-day rollover window expired; distribution is taxable`)
    }
    this.ledger.post({
      description: 'Indirect IRA rollover redeposited',
      lines: [
        { accountId: this.acc.retirementCash(op.accountId), amountMinor: op.amountMinor },
        { accountId: 'external:funding:rollover', amountMinor: -op.amountMinor },
      ],
      idempotencyKey: `${op.id}:deposit`,
    })
    this.retirementContributions_.push({
      id: this.id('rcn'),
      kind: 'retirement-contribution',
      accountId: op.accountId,
      customerId: op.customerId,
      amountMinor: op.amountMinor,
      source: 'rollover',
      step: this.market.currentStep(),
      createdAt: Date.now(),
    })
    op.status = 'completed'
    return op
  }

  expireIndirectRollovers(customerId: string): IndirectRolloverOp[] {
    const step = this.market.currentStep()
    const expired: IndirectRolloverOp[] = []
    for (const op of this.indirectRollovers) {
      if (op.customerId !== customerId || op.status !== 'pending') continue
      if (op.deadlineStep < step) {
        op.status = 'expired'
        expired.push(op)
      }
    }
    return expired
  }

  indirectRolloverOps(customerId: string): IndirectRolloverOp[] {
    this.assertCustomer(customerId)
    return this.indirectRollovers.filter((r) => r.customerId === customerId)
  }

  investRetirement(
    customerId: string,
    accountId: string,
    amountMinor: Minor | null,
    model: PackageCode = 'balanced',
    opts: IdempotencyOptions = {},
  ): { investedMinor: Minor } {
    const acct = this.retirementAccount(accountId, customerId)
    const pkg = packageById(model)
    const cashMinor = this.ledger.balance(this.acc.retirementCash(acct.id))
    const amount = amountMinor == null ? cashMinor : amountMinor
    assertInt(amount, 'retirement investment amount')
    if (amount <= 0) throw new ApexError('INVALID_AMOUNT', 'retirement investment must be positive')
    if (amount > cashMinor) {
      throw new ApexError('INSUFFICIENT_FUNDS', `retirement cash ${cashMinor} is less than ${amount}`)
    }
    let invested = 0
    for (const target of pkg.targetAlloc) {
      const budgetMinor = Math.round((amount * target.weightPct) / 100)
      if (budgetMinor <= 0) continue
      const priceCents = this.market.priceCents(target.securityId)
      const unitsMicro = Math.floor((budgetMinor * 1_000_000) / priceCents)
      if (unitsMicro <= 0) continue
      const costMinor = scaledValue(unitsMicro, priceCents)
      this.ledger.post({
        description: `Retirement investment ${securityById(target.securityId).name} (${pkg.name})`,
        lines: [
          { accountId: this.acc.retirementPositions(acct.id), amountMinor: costMinor },
          { accountId: this.acc.retirementCash(acct.id), amountMinor: -costMinor },
        ],
        idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:rinv:${target.securityId}` : undefined,
      })
      const lot = acct.lots.find((l) => l.securityId === target.securityId)
      if (lot) {
        lot.unitsMicro += unitsMicro
        lot.costMinor += costMinor
      } else {
        acct.lots.push({ securityId: target.securityId, unitsMicro, costMinor })
      }
      invested += costMinor
    }
    return { investedMinor: invested }
  }

  retirementValue(retirementAccountId: string, requesterId: string): RetirementValuation {
    const acct = this.retirementAccount(retirementAccountId, requesterId)
    const cashMinor = this.ledger.balance(this.acc.retirementCash(acct.id))
    let positionsValueMinor = 0
    let costMinor = 0
    for (const lot of acct.lots) {
      const value = scaledValue(lot.unitsMicro, this.market.priceCents(lot.securityId))
      positionsValueMinor += value
      costMinor += lot.costMinor
    }
    return {
      cashMinor,
      positionsValueMinor,
      costMinor,
      unrealizedMinor: positionsValueMinor - costMinor,
      totalMinor: cashMinor + positionsValueMinor,
    }
  }

  retirementContributions(customerId: string): RetirementContribution[] {
    this.assertCustomer(customerId)
    return this.retirementContributions_
      .filter((c) => c.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  fxPairs(): CurrencyPairDef[] {
    return CURRENCY_PAIRS
  }

  fxPriceMilli(pairId: string): number {
    return this.market.fxPriceMilli(pairId)
  }

  private fxLeverage(customerId: string, pair: CurrencyPairDef): number {
    const customer = this.customer(customerId)
    const jurisdiction = JURISDICTIONS.find((j) => j.code === customer.jurisdiction) ?? JURISDICTIONS[0]
    return pair.major ? jurisdiction.fxMaxLeverageMajor : jurisdiction.fxMaxLeverageMinor
  }

  private fxPlMinor(position: FxPosition, currentMilli: number): Minor {
    const diff =
      position.side === 'long'
        ? currentMilli - position.entryPriceMilli
        : position.entryPriceMilli - currentMilli
    return Math.round((diff * position.unitsMicro) / 1e9)
  }

  fxBalance(customerId: string): Minor {
    this.assertCustomer(customerId)
    return this.ledger.balance(this.acc.fxCash(customerId))
  }

  fundFx(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): void {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'FX funding amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'FX funding must be positive')
    const cashId = this.cashAccountId(customerId)
    const available = this.ledger.balance(this.acc.cashAvailable(cashId))
    if (amountMinor > available) {
      throw new ApexError('INSUFFICIENT_FUNDS', `available cash ${available} is less than ${amountMinor}`)
    }
    this.ledger.post({
      description: 'FX funding from Apex Cash',
      lines: [
        { accountId: this.acc.fxCash(customerId), amountMinor },
        { accountId: this.acc.cashAvailable(cashId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:xfund` : undefined,
    })
  }

  withdrawFx(customerId: string, amountMinor: Minor, opts: IdempotencyOptions = {}): void {
    this.assertCustomer(customerId)
    assertInt(amountMinor, 'FX withdrawal amount')
    if (amountMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'FX withdrawal must be positive')
    const cashId = this.cashAccountId(customerId)
    const fxCash = this.ledger.balance(this.acc.fxCash(customerId))
    if (amountMinor > fxCash) {
      throw new ApexError('INSUFFICIENT_FUNDS', `FX cash ${fxCash} is less than ${amountMinor}`)
    }
    this.ledger.post({
      description: 'FX withdrawal to Apex Cash',
      lines: [
        { accountId: this.acc.cashAvailable(cashId), amountMinor },
        { accountId: this.acc.fxCash(customerId), amountMinor: -amountMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:xwd` : undefined,
    })
  }

  openFxPosition(
    customerId: string,
    pairId: string,
    side: 'long' | 'short',
    notionalMinor: Minor,
    opts: IdempotencyOptions & FxStopOptions = {},
  ): FxPosition {
    this.assertCustomer(customerId)
    const pair = CURRENCY_PAIRS.find((p) => p.id === pairId)
    if (!pair) throw new ApexError('NOT_FOUND', `unknown currency pair ${pairId}`)
    if (side !== 'long' && side !== 'short') throw new ApexError('INVALID_AMOUNT', 'side must be long or short')
    assertInt(notionalMinor, 'FX notional')
    if (notionalMinor <= 0) throw new ApexError('INVALID_AMOUNT', 'FX notional must be positive')
    const marginLevel = this.fxValuation(customerId).marginLevelPct
    if (marginLevel != null && marginLevel < FX_RISK_LIMITS.marginCallPct) {
      throw new ApexError(
        'INVALID_STATE',
        `margin call — margin level ${marginLevel}% is below ${FX_RISK_LIMITS.marginCallPct}%: close positions or add funds before opening new trades`,
      )
    }
    const leverage = this.fxLeverage(customerId, pair)
    const marginMinor = Math.max(1, Math.round(notionalMinor / leverage))
    const fxCash = this.ledger.balance(this.acc.fxCash(customerId))
    if (marginMinor > fxCash) {
      throw new ApexError(
        'INSUFFICIENT_FUNDS',
        `FX cash ${fxCash} is less than required margin ${marginMinor} (${leverage}:1 leverage)`,
      )
    }
    const entryPriceMilli = this.market.fxPriceMilli(pairId)
    const unitsMicro = Math.round((notionalMinor * 1e7) / entryPriceMilli)
    this.ledger.post({
      description: `FX open ${side} ${pair.name}`,
      lines: [
        { accountId: this.acc.fxMargin(customerId), amountMinor: marginMinor },
        { accountId: this.acc.fxCash(customerId), amountMinor: -marginMinor },
      ],
      idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}:xopen` : undefined,
    })
    const position: FxPosition = {
      id: this.id('fxp'),
      customerId,
      pairId,
      side,
      unitsMicro,
      entryPriceMilli,
      marginMinor,
      stopLossMilli: opts.stopLossPrice != null ? Math.round(opts.stopLossPrice * 1000) : null,
      takeProfitMilli: opts.takeProfitPrice != null ? Math.round(opts.takeProfitPrice * 1000) : null,
      openedAtStep: this.market.currentStep(),
      createdAt: Date.now(),
    }
    this.fxPositions_.push(position)
    this.fxTrades_.push({
      id: this.id('fxt'),
      kind: 'fx-open',
      customerId,
      pairId,
      side,
      notionalMinor,
      unitsMicro,
      priceMilli: entryPriceMilli,
      realizedMinor: 0,
      createdAt: Date.now(),
    })
    return position
  }

  closeFxPosition(customerId: string, positionId: string): FxTradeRecord {
    const position = this.fxPositions_.find((p) => p.id === positionId && p.customerId === customerId)
    if (!position) throw new ApexError('NOT_FOUND', `FX position ${positionId} not found`)
    return this.settleFxPosition(position, this.market.fxPriceMilli(position.pairId))
  }

  private settleFxPosition(position: FxPosition, priceMilli: number, forced = false): FxTradeRecord {
    const pl = this.fxPlMinor(position, priceMilli)
    const pair = pairById(position.pairId)
    this.ledger.post({
      description: `FX close ${position.side} ${pair.name}`,
      lines: [
        { accountId: this.acc.fxCash(position.customerId), amountMinor: position.marginMinor + pl },
        { accountId: this.acc.fxMargin(position.customerId), amountMinor: -position.marginMinor },
        { accountId: this.acc.fxRealized(position.customerId), amountMinor: -pl },
      ],
    })
    this.fxPositions_ = this.fxPositions_.filter((p) => p.id !== position.id)
    const record: FxTradeRecord = {
      id: this.id('fxt'),
      kind: 'fx-close',
      customerId: position.customerId,
      pairId: position.pairId,
      side: position.side,
      notionalMinor: Math.round((position.unitsMicro * priceMilli) / 1e7),
      unitsMicro: position.unitsMicro,
      priceMilli,
      realizedMinor: pl,
      ...(forced ? { forced: true } : {}),
      createdAt: Date.now(),
    }
    this.fxTrades_.push(record)
    return record
  }

  enforceFxStopOut(customerId: string): FxTradeRecord[] {
    this.assertCustomer(customerId)
    const closed: FxTradeRecord[] = []
    for (;;) {
      const { marginLevelPct } = this.fxValuation(customerId)
      if (marginLevelPct == null || marginLevelPct >= FX_RISK_LIMITS.stopOutPct) break
      const positions = this.fxPositions(customerId)
      if (positions.length === 0) break
      const worst = positions.reduce((a, b) => (b.unrealizedMinor < a.unrealizedMinor ? b : a))
      closed.push(this.settleFxPosition(this.fxPositions_.find((p) => p.id === worst.id)!, worst.currentPriceMilli, true))
    }
    return closed
  }

  setFxStops(customerId: string, positionId: string, stops: FxStopOptions): FxPosition {
    const position = this.fxPositions_.find((p) => p.id === positionId && p.customerId === customerId)
    if (!position) throw new ApexError('NOT_FOUND', `FX position ${positionId} not found`)
    if (stops.stopLossPrice !== undefined) {
      position.stopLossMilli = stops.stopLossPrice == null ? null : Math.round(stops.stopLossPrice * 1000)
    }
    if (stops.takeProfitPrice !== undefined) {
      position.takeProfitMilli = stops.takeProfitPrice == null ? null : Math.round(stops.takeProfitPrice * 1000)
    }
    return position
  }

  fxPositions(customerId: string): FxPositionView[] {
    this.assertCustomer(customerId)
    return this.fxPositions_
      .filter((p) => p.customerId === customerId)
      .map((p) => {
        const currentPriceMilli = this.market.fxPriceMilli(p.pairId)
        return {
          ...p,
          pairName: pairById(p.pairId).name,
          currentPriceMilli,
          unrealizedMinor: this.fxPlMinor(p, currentPriceMilli),
        }
      })
  }

  fxValuation(customerId: string): FxValuation {
    this.assertCustomer(customerId)
    const cashMinor = this.ledger.balance(this.acc.fxCash(customerId))
    const marginUsedMinor = this.ledger.balance(this.acc.fxMargin(customerId))
    const unrealizedMinor = this.fxPositions(customerId).reduce((s, p) => s + p.unrealizedMinor, 0)
    const equityMinor = cashMinor + marginUsedMinor + unrealizedMinor
    return {
      cashMinor,
      marginUsedMinor,
      unrealizedMinor,
      equityMinor,
      freeMarginMinor: cashMinor + unrealizedMinor,
      marginLevelPct: marginUsedMinor > 0 ? Math.round((equityMinor / marginUsedMinor) * 100) : null,
    }
  }

  fxRiskAlerts(customerId: string): FxRiskAlert[] {
    const { marginLevelPct } = this.fxValuation(customerId)
    if (marginLevelPct == null) return []
    if (marginLevelPct < FX_RISK_LIMITS.stopOutPct) {
      return [{ level: 'critical', message: `Margin level ${marginLevelPct}% — below the ${FX_RISK_LIMITS.stopOutPct}% stop-out floor. Positions will be force-closed.` }]
    }
    if (marginLevelPct < FX_RISK_LIMITS.marginCallPct) {
      return [{ level: 'critical', message: `Margin call — margin level ${marginLevelPct}% is below ${FX_RISK_LIMITS.marginCallPct}%. New trades are blocked.` }]
    }
    if (marginLevelPct < 150) {
      return [{ level: 'warn', message: `Margin level ${marginLevelPct}% — margin call territory. Monitor closely.` }]
    }
    return []
  }

  evaluateFxStops(customerId: string): FxTradeRecord[] {
    this.assertCustomer(customerId)
    const closed: FxTradeRecord[] = []
    for (const position of [...this.fxPositions_.filter((p) => p.customerId === customerId)]) {
      const currentMilli = this.market.fxPriceMilli(position.pairId)
      const hitStopLoss =
        position.stopLossMilli != null &&
        (position.side === 'long' ? currentMilli <= position.stopLossMilli : currentMilli >= position.stopLossMilli)
      const hitTakeProfit =
        position.takeProfitMilli != null &&
        (position.side === 'long' ? currentMilli >= position.takeProfitMilli : currentMilli <= position.takeProfitMilli)
      if (hitStopLoss || hitTakeProfit) {
        closed.push(this.settleFxPosition(position, currentMilli))
      }
    }
    return closed
  }

  fxTrades(customerId: string): FxTradeRecord[] {
    this.assertCustomer(customerId)
    return this.fxTrades_
      .filter((t) => t.customerId === customerId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }
}

const FREQUENCY_DAYS: Record<ContributionFrequency, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 90,
}

const ASSUMED_ANNUAL_RETURN = 0.06

function requiredMonthly(currentMinor: number, targetMinor: number, months: number): Minor {
  const r = ASSUMED_ANNUAL_RETURN / 12
  const grown = currentMinor * Math.pow(1 + r, months)
  const shortfall = targetMinor - grown
  if (shortfall <= 0) return 0
  const factor = Math.pow(1 + r, months) - 1
  if (factor <= 0) return Math.round(shortfall / months)
  return Math.round((shortfall * r) / factor)
}

function fmtUsd(m: Minor): string {
  const abs = Math.abs(Math.round(m))
  return `${m < 0 ? '-' : ''}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`
}

function classifyActivity(description: string): ActivityRow['kind'] {
  if (description.includes('recurring')) return 'contribution'
  if (description.startsWith('Distribution')) return 'distribution'
  if (description.startsWith('Management fee')) return 'fee'
  if (description.startsWith('Deposit')) return 'deposit'
  if (description.startsWith('Withdrawal')) return 'withdrawal'
  if (description.startsWith('Allocated')) return 'allocation'
  if (description.startsWith('Liquidated')) return 'redemption'
  if (description.startsWith('Redemption')) return 'redemption'
  if (description.startsWith('Subscribed')) return 'fund-subscription'
  if (description.includes('AEF redemption')) return 'fund-redemption'
  if (description.startsWith('Purchased')) return 'trade'
  if (description.startsWith('Brokerage')) return 'brokerage'
  if (description.startsWith('Retirement')) return 'retirement'
  if (description.startsWith('FX')) return 'fx'
  if (description.startsWith('Reversal')) return 'reversal'
  return 'other'
}

export function createDemoEngine(seed = 7): { engine: ApexEngine; customerId: string } {
  const engine = new ApexEngine(seed)
  const customer = engine.registerCustomer('Avery Chen', 'avery@example.com')
  const deposit = engine.deposit(customer.id, 1_500_000, { method: 'ach', idempotencyKey: 'seed-deposit' })
  engine.confirmDeposit(deposit.id)
  engine.allocateToPackage(customer.id, 'preserve', 100_000, { idempotencyKey: 'seed-alloc-preserve' })
  engine.allocateToPackage(customer.id, 'balanced', 200_000, { idempotencyKey: 'seed-alloc-balanced' })
  engine.allocateToPackage(customer.id, 'growth', 250_000, { idempotencyKey: 'seed-alloc-growth' })
  engine.allocateToPackage(customer.id, 'income', 500_000, { idempotencyKey: 'seed-alloc-income' })
  engine.createContributionPlan(customer.id, 30_000, 'monthly')
  const incomeAcct = engine.managedAccounts(customer.id).find((a) => a.packageId === 'income')
  if (incomeAcct) engine.setDistributionPreference(customer.id, incomeAcct.id, 'reinvest')
  engine.market.advance(3)
  for (let i = 0; i < 4; i++) {
    engine.runMonth(customer.id)
    engine.declareDistributions(customer.id)
  }
  engine.runMonth(customer.id)
  engine.fundBrokerage(customer.id, 100_000, { idempotencyKey: 'seed-bfund' })
  engine.placeBrokerageOrder(customer.id, 'buy', 'useq', 75_000, { idempotencyKey: 'seed-bbuy' })
  engine.addToWatchlist(customer.id, 'useq')
  engine.addToWatchlist(customer.id, 'gov10y')
  engine.addToWatchlist(customer.id, 'divg')
  const roth = engine.openRetirementAccount(customer.id, 'roth')
  engine.contributeRetirement(customer.id, roth.id, 50_000, 'contribution', { idempotencyKey: 'seed-rcon' })
  engine.investRetirement(customer.id, roth.id, null, 'balanced', { idempotencyKey: 'seed-rinv' })
  engine.fundFx(customer.id, 50_000, { idempotencyKey: 'seed-xfund' })
  engine.openFxPosition(customer.id, 'eurusd', 'long', 100_000, {
    idempotencyKey: 'seed-xfx',
    stopLossPrice: 1.02,
    takeProfitPrice: 1.15,
  })
  return { engine, customerId: customer.id }
}
