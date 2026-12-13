export type Minor = number

export type AssetClass =
  | 'govt_bonds'
  | 'corp_bonds'
  | 'us_equity'
  | 'intl_equity'
  | 'dividend_equity'
  | 'real_estate'
  | 'private_credit'
  | 'private_equity'
  | 'venture_capital'
  | 'infrastructure'
  | 'cash'

export type PackageCode = 'preserve' | 'balanced' | 'growth' | 'income' | 'institutional'

export type RiskLevel = 'Conservative' | 'Moderate' | 'Growth' | 'Income' | 'Advanced'

export type DepositStatus = 'pending' | 'completed' | 'failed'

export type WithdrawalStatus = 'processing' | 'completed' | 'failed'

export type OpKind = 'deposit' | 'withdrawal' | 'allocation' | 'redemption' | 'fund-subscription' | 'fund-redemption'

export type DistributionMethod = 'cash' | 'reinvest'

export type MembershipPlanId = 'essential' | 'plus' | 'private'

export type ContributionFrequency = 'weekly' | 'monthly' | 'quarterly'
