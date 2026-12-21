import type { IncomingMessage, ServerResponse } from 'node:http'

export function createSharedStateHandler(): (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<boolean>
