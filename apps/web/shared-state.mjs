const MAX_STATE_BYTES = 20 * 1024 * 1024
const clients = new Set()
let stateJson = null
let revision = 0
let heartbeat

function respond(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(JSON.stringify(body))
}

function sendState(response, state, currentRevision) {
  try { response.write(`event: state\ndata: ${JSON.stringify({ state, revision: currentRevision })}\n\n`) } catch { /* disconnected client */ }
}

function broadcastState(state) {
  for (const client of clients) sendState(client, state, revision)
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_STATE_BYTES) {
        reject(Object.assign(new Error('state payload is too large'), { statusCode: 413 }))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(Object.assign(new Error('invalid JSON body'), { statusCode: 400 })) }
    })
    request.on('error', reject)
  })
}

function openEvents(request, response) {
  response.statusCode = 200
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  response.setHeader('Cache-Control', 'no-cache, no-transform')
  response.setHeader('Connection', 'keep-alive')
  response.setHeader('X-Accel-Buffering', 'no')
  response.flushHeaders?.()
  clients.add(response)
  if (!heartbeat) {
    heartbeat = setInterval(() => {
      for (const client of clients) {
        try { client.write(': keep-alive\n\n') } catch { /* disconnected client */ }
      }
    }, 25_000)
    heartbeat.unref?.()
  }
  if (stateJson) sendState(response, JSON.parse(stateJson), revision)
  response.on('close', () => {
    clients.delete(response)
    if (clients.size === 0 && heartbeat) {
      clearInterval(heartbeat)
      heartbeat = undefined
    }
  })
}

export function createSharedStateHandler() {
  return async function sharedStateHandler(request, response) {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    if (pathname === '/api/state/events') {
      if (request.method !== 'GET') {
        respond(response, 405, { error: 'method_not_allowed' })
        return true
      }
      openEvents(request, response)
      return true
    }
    if (pathname !== '/api/state') return false

    if (request.method === 'GET') {
      respond(response, 200, { state: stateJson ? JSON.parse(stateJson) : null, revision })
      return true
    }
    if (request.method !== 'POST' && request.method !== 'PUT') {
      response.setHeader('Allow', 'GET, POST, PUT')
      respond(response, 405, { error: 'method_not_allowed' })
      return true
    }

    try {
      const body = await readBody(request)
      const nextState = body?.state
      if (!nextState || nextState.version !== 2 || !Array.isArray(nextState.customers) || !Array.isArray(nextState.applications)) {
        respond(response, 400, { error: 'invalid_state_snapshot' })
        return true
      }
      if (request.method === 'POST' && stateJson) {
        respond(response, 200, { state: JSON.parse(stateJson), revision })
        return true
      }

      const nextJson = JSON.stringify(nextState)
      if (nextJson !== stateJson) {
        stateJson = nextJson
        revision += 1
        broadcastState(nextState)
      }
      respond(response, 200, { state: nextState, revision })
    } catch (error) {
      respond(response, error.statusCode ?? 400, { error: error.statusCode === 413 ? 'state_too_large' : 'invalid_state_body' })
    }
    return true
  }
}
