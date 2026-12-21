import type { IncomingMessage, ServerResponse } from 'node:http'

export interface MarketDataOptions {
  symbols?: string[]
  fetchImpl?: typeof fetch
  getApiKey?: () => string | undefined
}

export function createMarketDataHandler(
  options?: MarketDataOptions,
): (request: IncomingMessage, response: ServerResponse) => Promise<boolean>
