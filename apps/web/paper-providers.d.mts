import type { IncomingMessage, ServerResponse } from 'node:http'

export function createPaperProviderHandler(): (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<boolean>
