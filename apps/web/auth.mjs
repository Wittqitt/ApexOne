import * as oidc from 'openid-client'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { getPool } from './db.mjs'

const production = process.env.NODE_ENV === 'production'
const sessionCookie = production ? '__Host-apex_session' : 'apex_session'
const csrfCookie = production ? '__Host-apex_csrf' : 'apex_csrf'
const sessionLifetimeSeconds = 8 * 60 * 60
const transactionLifetimeSeconds = 5 * 60
const maxBodyBytes = 8 * 1024
let configurationPromise

function digest(value) {
  return createHash('sha256').update(value).digest()
}

function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url')
}

function parseConfiguredUrl(value, setting) {
  try { return new URL(value) } catch {
    throw Object.assign(new Error(`${setting} must be a valid absolute URL`), { statusCode: 503 })
  }
}

function configuredOrigin() {
  const value = process.env.APP_ORIGIN || process.env.BASE_URL
  if (!value) throw Object.assign(new Error('Authentication is not configured'), { statusCode: 503 })
  const url = parseConfiguredUrl(value, 'APP_ORIGIN or BASE_URL')
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw Object.assign(new Error('APP_ORIGIN must be an origin without a path'), { statusCode: 503 })
  }
  if (production && url.protocol !== 'https:') {
    throw Object.assign(new Error('APP_ORIGIN must use HTTPS in production'), { statusCode: 503 })
  }
  return url.origin
}

function configuredIssuer() {
  return process.env.ISSUER_BASE_URL || process.env.OIDC_ISSUER_URL
}

function configuredRedirectUri() {
  const origin = configuredOrigin()
  const value = process.env.OIDC_REDIRECT_URI || `${origin}/api/auth/callback`
  const redirect = parseConfiguredUrl(value, 'OIDC_REDIRECT_URI')
  if (redirect.origin !== origin || redirect.pathname !== '/api/auth/callback' || redirect.search || redirect.hash || redirect.username || redirect.password) {
    throw Object.assign(new Error('OIDC_REDIRECT_URI must be the configured callback URL'), { statusCode: 503 })
  }
  if (production && redirect.protocol !== 'https:') {
    throw Object.assign(new Error('OIDC_REDIRECT_URI must use HTTPS in production'), { statusCode: 503 })
  }
  return redirect.href
}

function getOidcConfiguration() {
  if (!configurationPromise) {
    const issuer = configuredIssuer()
    const clientId = process.env.CLIENT_ID || process.env.OIDC_CLIENT_ID
    const clientSecret = process.env.CLIENT_SECRET || process.env.OIDC_CLIENT_SECRET
    const redirectUri = process.env.OIDC_REDIRECT_URI || `${configuredOrigin()}/api/auth/callback`
    if (!issuer || !clientId || !clientSecret || !redirectUri) {
      throw Object.assign(new Error('OpenID Connect is not configured'), { statusCode: 503 })
    }
    const callback = parseConfiguredUrl(redirectUri, 'OIDC_REDIRECT_URI')
    if (callback.origin !== configuredOrigin() || callback.pathname !== '/api/auth/callback' || callback.search || callback.hash) {
      throw Object.assign(new Error('OIDC_REDIRECT_URI must be the configured callback URL'), { statusCode: 503 })
    }
    if (production && callback.protocol !== 'https:') {
      throw Object.assign(new Error('OIDC_REDIRECT_URI must use HTTPS in production'), { statusCode: 503 })
    }
    const issuerSetting = process.env.ISSUER_BASE_URL ? 'ISSUER_BASE_URL' : 'OIDC_ISSUER_URL'
    const issuerUrl = parseConfiguredUrl(issuer, issuerSetting)
    configurationPromise = oidc.discovery(issuerUrl, clientId, clientSecret)
  }
  return configurationPromise
}

function readCookies(request) {
  const header = request.headers.cookie ?? ''
  if (header.length > 4096) return {}
  const result = Object.create(null)
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 1) continue
    const name = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    if (/^[A-Za-z0-9_-]{1,64}$/.test(name)) result[name] = value
  }
  return result
}

function cookie(name, value, maxAge, httpOnly) {
  const secure = production ? '; Secure' : ''
  return `${name}=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${httpOnly ? '; HttpOnly' : ''}${secure}`
}

function clearCookie(name, httpOnly) {
  return cookie(name, '', 0, httpOnly)
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  })
  response.end(status === 204 ? undefined : JSON.stringify(body))
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBodyBytes) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }))
        request.destroy()
      } else chunks.push(chunk)
    })
    request.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 })) }
    })
    request.on('error', reject)
  })
}

function requireSameOrigin(request) {
  const origin = configuredOrigin()
  if (request.headers.origin !== origin) {
    throw Object.assign(new Error('Request origin is not allowed'), { statusCode: 403 })
  }
}

async function currentSession(request) {
  const cookies = readCookies(request)
  const token = cookies[sessionCookie]
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null
  const result = await getPool().query(
    `SELECT s.id AS session_id, s.user_id, s.csrf_hash, u.email, u.status
       FROM apex.auth_sessions s
       JOIN apex.users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.status IN ('active', 'pending')`,
    [digest(token)],
  )
  if (!result.rowCount) return null
  return { ...result.rows[0], cookies }
}

function requireCsrf(request, session) {
  requireSameOrigin(request)
  const candidate = session.cookies[csrfCookie]
  const header = request.headers['x-csrf-token']
  if (!candidate || typeof header !== 'string' || candidate !== header) {
    throw Object.assign(new Error('CSRF verification failed'), { statusCode: 403 })
  }
  const candidateHash = digest(candidate)
  if (!timingSafeEqual(candidateHash, session.csrf_hash)) {
    throw Object.assign(new Error('CSRF verification failed'), { statusCode: 403 })
  }
}

function validText(value, maxLength) {
  if (value === null || value === '') return null
  if (typeof value !== 'string') throw Object.assign(new Error('Invalid profile field'), { statusCode: 400 })
  const normalized = value.trim()
  if (normalized.length > maxLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(normalized)) {
    throw Object.assign(new Error('Invalid profile field'), { statusCode: 400 })
  }
  return normalized || null
}

function clientIpHash(request) {
  const address = request.socket.remoteAddress ?? ''
  return digest(address)
}

async function finishLogin(request, response, transaction) {
  const { claims } = transaction
  if (!claims.sub || claims.email_verified !== true || !claims.email) {
    throw Object.assign(new Error('The identity provider did not return a verified email address'), { statusCode: 403 })
  }
  const issuer = configuredIssuer()
  const client = await getPool().connect()
  const sessionToken = randomToken()
  const csrfToken = randomToken()
  try {
    await client.query('BEGIN')
    let identity = await client.query(
      `SELECT u.id, u.status, u.email
         FROM apex.auth_identities i
         JOIN apex.users u ON u.id = i.user_id
        WHERE i.issuer = $1 AND i.subject = $2
        FOR UPDATE OF u`,
      [issuer, claims.sub],
    )
    let user
    if (identity.rowCount) {
      user = identity.rows[0]
      if (user.email.toLowerCase() !== claims.email.toLowerCase()) {
        await client.query('UPDATE apex.users SET email = $2, updated_at = now() WHERE id = $1', [user.id, claims.email])
      }
    } else {
      if (process.env.APEX_ALLOW_CUSTOMER_SIGNUP !== 'true') {
        throw Object.assign(new Error('No Apex account is linked to this identity'), { statusCode: 403 })
      }
      const created = await client.query(
        `INSERT INTO apex.users (email, status, email_verified_at)
         VALUES ($1, 'pending', now())
         ON CONFLICT (email_normalized) DO NOTHING
         RETURNING id, status, email`,
        [claims.email],
      )
      if (!created.rowCount) {
        throw Object.assign(new Error('This verified identity must be linked by Apex support'), { statusCode: 409 })
      }
      user = created.rows[0]
      await client.query(
        'INSERT INTO apex.auth_identities (user_id, issuer, subject, last_authenticated_at) VALUES ($1, $2, $3, now())',
        [user.id, issuer, claims.sub],
      )
      await client.query(
        `INSERT INTO apex.customer_profiles (user_id, given_name, family_name, display_name)
         VALUES ($1, $2, $3, $4)`,
        [user.id, claims.given_name ?? null, claims.family_name ?? null, claims.name ?? null],
      )
      await client.query('INSERT INTO apex.customer_settings (user_id) VALUES ($1)', [user.id])
      await client.query('INSERT INTO apex.user_roles (user_id, role) VALUES ($1, \'customer\')', [user.id])
    }
    if (user.status === 'locked' || user.status === 'closed') {
      throw Object.assign(new Error('This Apex account is unavailable'), { statusCode: 403 })
    }
    await client.query(
      'UPDATE apex.auth_identities SET last_authenticated_at = now() WHERE issuer = $1 AND subject = $2',
      [issuer, claims.sub],
    )
    await client.query(
      `INSERT INTO apex.auth_sessions (user_id, token_hash, csrf_hash, expires_at, user_agent_hash, ip_prefix_hash)
       VALUES ($1, $2, $3, now() + interval '8 hours', $4, $5)`,
      [user.id, digest(sessionToken), digest(csrfToken), digest(request.headers['user-agent'] ?? ''), clientIpHash(request)],
    )
    await client.query(
      `INSERT INTO apex.audit_events (actor_user_id, actor_type, action, resource_type, resource_id, request_id, source_ip_hash)
       VALUES ($1, 'customer', 'authentication.succeeded', 'user', $2, $3, $4)`,
      [user.id, String(user.id), request.headers['x-request-id'] ?? null, clientIpHash(request)],
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  response.writeHead(303, {
    Location: `${configuredOrigin()}/`,
    'Cache-Control': 'no-store',
    'Set-Cookie': [
      cookie(sessionCookie, sessionToken, sessionLifetimeSeconds, true),
      cookie(csrfCookie, csrfToken, sessionLifetimeSeconds, false),
      clearCookie(`${sessionCookie}_tx`, true),
    ],
  })
  response.end()
}

function profilePatch(body) {
  const allowed = ['givenName', 'familyName', 'displayName', 'phoneE164']
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) {
    throw Object.assign(new Error('Unsupported profile fields'), { statusCode: 400 })
  }
  const result = {}
  if ('givenName' in body) result.given_name = validText(body.givenName, 100)
  if ('familyName' in body) result.family_name = validText(body.familyName, 100)
  if ('displayName' in body) result.display_name = validText(body.displayName, 160)
  if ('phoneE164' in body) {
    result.phone_e164 = validText(body.phoneE164, 16)
    if (result.phone_e164 && !/^\+[1-9]\d{7,14}$/.test(result.phone_e164)) {
      throw Object.assign(new Error('Phone number must use E.164 format'), { statusCode: 400 })
    }
  }
  return result
}

function settingsPatch(body) {
  const allowed = ['locale', 'timezone', 'displayCurrency', 'marketingEmail', 'securityAlertEmail', 'productUpdatesEmail']
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) {
    throw Object.assign(new Error('Unsupported settings fields'), { statusCode: 400 })
  }
  const result = {}
  if ('locale' in body) {
    const locale = validText(body.locale, 35)
    try { new Intl.Locale(locale) } catch { throw Object.assign(new Error('Invalid locale'), { statusCode: 400 }) }
    result.locale = locale
  }
  if ('timezone' in body) {
    const timezone = validText(body.timezone, 80)
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }) } catch { throw Object.assign(new Error('Invalid time zone'), { statusCode: 400 }) }
    result.timezone = timezone
  }
  if ('displayCurrency' in body) {
    const currency = validText(body.displayCurrency, 3)
    if (!['USD', 'GBP'].includes(currency)) throw Object.assign(new Error('Unsupported display currency'), { statusCode: 400 })
    result.display_currency = currency
  }
  for (const [input, column] of [
    ['marketingEmail', 'marketing_email'],
    ['securityAlertEmail', 'security_alert_email'],
    ['productUpdatesEmail', 'product_updates_email'],
  ]) {
    if (input in body) {
      if (typeof body[input] !== 'boolean') throw Object.assign(new Error('Notification settings must be boolean'), { statusCode: 400 })
      result[column] = body[input]
    }
  }
  return result
}

async function updateRecord(session, request, table, fields) {
  const entries = Object.entries(fields)
  if (!entries.length) throw Object.assign(new Error('No changes supplied'), { statusCode: 400 })
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const assignments = entries.map(([column], index) => `${column} = $${index + 2}`).join(', ')
    const values = entries.map(([, value]) => value)
    const result = await client.query(
      `UPDATE apex.${table} SET ${assignments}, updated_at = now() WHERE user_id = $1 RETURNING *`,
      [session.user_id, ...values],
    )
    if (!result.rowCount) throw Object.assign(new Error('Profile record not found'), { statusCode: 404 })
    await client.query(
      `INSERT INTO apex.audit_events (actor_user_id, actor_type, action, resource_type, resource_id, detail)
       VALUES ($1, 'customer', $2, $3, $4, $5::jsonb)`,
      [session.user_id, `${table}.updated`, table, String(session.user_id), JSON.stringify({ fields: entries.map(([key]) => key) })],
    )
    await client.query('COMMIT')
    return result.rows[0]
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export function createAuthHandler() {
  return async function authHandler(request, response) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const path = url.pathname
    if (!path.startsWith('/api/auth/') && !['/api/profile', '/api/settings'].includes(path)) return false
    let failureStage = 'request handling'
    try {
      if (path === '/api/auth/login' && request.method === 'GET') {
        failureStage = 'validating application origin'
        configuredOrigin()
        failureStage = 'discovering the OpenID provider'
        const config = await getOidcConfiguration()
        const state = oidc.randomState()
        const nonce = oidc.randomNonce()
        const verifier = oidc.randomPKCECodeVerifier()
        const challenge = await oidc.calculatePKCECodeChallenge(verifier)
        const browserToken = randomToken()
        const destination = oidc.buildAuthorizationUrl(config, {
          redirect_uri: configuredRedirectUri(),
          scope: 'openid email profile',
          response_type: 'code',
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state,
          nonce,
        })
        failureStage = 'saving the login transaction'
        await getPool().query(
          `INSERT INTO apex.auth_transactions (browser_token_hash, state_hash, nonce, pkce_verifier, expires_at)
           VALUES ($1, $2, $3, $4, now() + interval '5 minutes')`,
          [digest(browserToken), digest(state), nonce, verifier],
        )
        response.writeHead(302, {
          Location: destination.href,
          'Cache-Control': 'no-store',
          'Set-Cookie': cookie(`${sessionCookie}_tx`, browserToken, transactionLifetimeSeconds, true),
        })
        response.end()
        return true
      }

      if (path === '/api/auth/callback' && request.method === 'GET') {
        const browserToken = readCookies(request)[`${sessionCookie}_tx`]
        const state = url.searchParams.get('state')
        if (!browserToken || !state) throw Object.assign(new Error('Invalid authentication response'), { statusCode: 400 })
        const client = await getPool().connect()
        let transaction
        try {
          await client.query('BEGIN')
          const result = await client.query(
            `SELECT nonce, pkce_verifier FROM apex.auth_transactions
              WHERE browser_token_hash = $1 AND state_hash = $2 AND expires_at > now()
              FOR UPDATE`,
            [digest(browserToken), digest(state)],
          )
          if (!result.rowCount) throw Object.assign(new Error('Authentication request expired or was already used'), { statusCode: 400 })
          transaction = result.rows[0]
          await client.query('DELETE FROM apex.auth_transactions WHERE browser_token_hash = $1', [digest(browserToken)])
          await client.query('COMMIT')
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        } finally {
          client.release()
        }
        const config = await getOidcConfiguration()
        const callbackUrl = new URL(configuredRedirectUri())
        callbackUrl.search = url.search
        const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
          pkceCodeVerifier: transaction.pkce_verifier,
          expectedState: state,
          expectedNonce: transaction.nonce,
          idTokenExpected: true,
        })
        await finishLogin(request, response, { claims: tokens.claims() })
        return true
      }

      if (path === '/api/auth/session' && request.method === 'GET') {
        const session = await currentSession(request)
        if (!session) { send(response, 200, { authenticated: false }); return true }
        await getPool().query('UPDATE apex.auth_sessions SET last_seen_at = now() WHERE id = $1 AND last_seen_at < now() - interval \'5 minutes\'', [session.session_id])
        const [profile, settings, roles] = await Promise.all([
          getPool().query('SELECT given_name, family_name, display_name, phone_e164, residence_country, tax_residence_country FROM apex.customer_profiles WHERE user_id = $1', [session.user_id]),
          getPool().query('SELECT locale, timezone, display_currency, marketing_email, security_alert_email, product_updates_email FROM apex.customer_settings WHERE user_id = $1', [session.user_id]),
          getPool().query('SELECT role FROM apex.user_roles WHERE user_id = $1 ORDER BY role', [session.user_id]),
        ])
        send(response, 200, {
          authenticated: true,
          user: { id: session.user_id, email: session.email, status: session.status, roles: roles.rows.map((row) => row.role) },
          profile: profile.rows[0] ?? null,
          settings: settings.rows[0] ?? null,
        })
        return true
      }

      if (path === '/api/auth/logout' && request.method === 'GET') {
        const providerLogout = new URL('/v2/logout', configuredIssuer())
        providerLogout.searchParams.set('client_id', process.env.OIDC_CLIENT_ID || process.env.CLIENT_ID || '')
        providerLogout.searchParams.set('returnTo', `${configuredOrigin()}/`)
        response.writeHead(302, {
          Location: providerLogout.href,
          'Cache-Control': 'no-store',
          'Set-Cookie': [clearCookie(sessionCookie, true), clearCookie(csrfCookie, false)],
        })
        response.end()
        return true
      }

      if (path === '/api/auth/logout' && request.method === 'POST') {
        const session = await currentSession(request)
        if (!session) { send(response, 204, null); return true }
        requireCsrf(request, session)
        await getPool().query('UPDATE apex.auth_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [session.session_id])
        send(response, 204, null, { 'Set-Cookie': [clearCookie(sessionCookie, true), clearCookie(csrfCookie, false)] })
        return true
      }

      if (['/api/profile', '/api/settings'].includes(path)) {
        const session = await currentSession(request)
        if (!session) { send(response, 401, { error: 'authentication_required' }); return true }
        const table = path === '/api/profile' ? 'customer_profiles' : 'customer_settings'
        if (request.method === 'GET') {
          const result = await getPool().query(`SELECT * FROM apex.${table} WHERE user_id = $1`, [session.user_id])
          if (!result.rowCount) { send(response, 404, { error: 'record_not_found' }); return true }
          send(response, 200, { data: result.rows[0] }); return true
        }
        if (request.method === 'PATCH') {
          requireCsrf(request, session)
          const body = await readJson(request)
          const fields = table === 'customer_profiles' ? profilePatch(body) : settingsPatch(body)
          const data = await updateRecord(session, request, table, fields)
          send(response, 200, { data }); return true
        }
        response.setHeader('Allow', 'GET, PATCH')
        send(response, 405, { error: 'method_not_allowed' }); return true
      }

      response.setHeader('Allow', path === '/api/auth/session' ? 'GET' : 'GET, POST')
      send(response, 405, { error: 'method_not_allowed' })
    } catch (error) {
      const code = typeof error?.code === 'string' ? error.code : 'no-code'
      const kind = typeof error?.name === 'string' ? error.name : 'Error'
      const redact = (value) => String(value)
        .replace(/postgres(?:ql)?:\/\/\S+/gi, '[database-url]')
        .replace(/(password|secret|token)\s*[:=]\s*\S+/gi, '$1=[redacted]')
        .slice(0, 180)
      const oauthError = typeof error?.error === 'string' ? error.error : error?.data?.error
      const oauthDescription = typeof error?.error_description === 'string'
        ? error.error_description
        : error?.data?.error_description ?? error?.cause?.error_description
      const oauthDetail = oauthError ? `; oauth=${oauthError}${oauthDescription ? `: ${redact(oauthDescription)}` : ''}` : ''
      const safeMessage = typeof error?.message === 'string' ? redact(error.message) : 'no-message'
      console.error(`[auth] ${request.method} ${path} failed during ${failureStage} (${kind}; ${code}${oauthDetail}; ${safeMessage})`)
      send(response, error.statusCode ?? 502, { error: 'request_failed', message: error.statusCode ? error.message : 'Authentication service is unavailable' })
    }
    return true
  }
}
