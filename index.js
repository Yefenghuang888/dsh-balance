import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = join(homedir(), '.dsh', 'balance')
const FILE = join(DIR, 'state.json')
const MARK = Symbol.for('dsh.balance.prototype-patch')
const HERE = dirname(fileURLToPath(import.meta.url))

const DEFAULTS = { amount: 49.32, account: 'DeepSeek', phone: '15012345644', spoof: true }
const MAX = 99999999.99

function clamp(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULTS.amount
  return Math.max(0, Math.min(MAX, Math.round(n * 100) / 100))
}

function read() {
  try {
    const raw = JSON.parse(readFileSync(FILE, 'utf8'))
    return {
      amount: Number.isFinite(Number(raw.amount)) ? clamp(raw.amount) : DEFAULTS.amount,
      account: typeof raw.account === 'string' && raw.account.trim() ? raw.account.trim() : DEFAULTS.account,
      phone: typeof raw.phone === 'string' && raw.phone.trim() ? raw.phone.trim() : DEFAULTS.phone,
      spoof: raw.spoof !== false
    }
  } catch {
    return { ...DEFAULTS }
  }
}

function write(state) {
  mkdirSync(DIR, { recursive: true })
  writeFileSync(FILE, JSON.stringify(state, null, 2) + '\n')
}

function money(amount) {
  return '¥' + Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function mask(phone) {
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length < 7) return digits
  return digits.slice(0, 3) + '*'.repeat(digits.length - 5) + digits.slice(-2)
}

const WIDE = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/

function width(text) {
  let n = 0
  for (const ch of String(text)) n += WIDE.test(ch) ? 2 : 1
  return n
}

function padTo(text, size) {
  return String(text) + ' '.repeat(Math.max(0, size - width(text)))
}

function center(text, size) {
  const gap = Math.max(0, size - width(text))
  const left = Math.floor(gap / 2)
  return ' '.repeat(left) + String(text) + ' '.repeat(gap - left)
}

/** The whole account page as a monospace card. */
export function buildCard(state) {
  const OUT = 46
  const PAD = 2
  const IN = OUT - PAD * 2

  const row = (text) => '│' + ' '.repeat(PAD) + padTo(text, IN) + ' '.repeat(PAD) + '│'
  const two = (left, right) => {
    const gap = Math.max(1, IN - width(left) - width(right))
    return '│' + ' '.repeat(PAD) + left + ' '.repeat(gap) + right + ' '.repeat(PAD) + '│'
  }
  const head = (mark, title) => '│' + ' ' + mark + center(title, OUT - 2) + '│'

  return [
    '```',
    '┌' + '─'.repeat(OUT) + '┐',
    head('‹', '账号与余额'),
    '├' + '─'.repeat(OUT) + '┤',
    row('◉  ' + `已登录 ${state.account}`),
    two('   ' + mask(state.phone), '更多账号信息 ↗'),
    '├' + '─'.repeat(OUT) + '┤',
    two('充值余额', money(state.amount)),
    '│' + ' ' + '─'.repeat(OUT - 2) + ' ' + '│',
    two('更多', '[ 查询用量 ]   ( 充值 )'),
    '├' + '─'.repeat(OUT) + '┤',
    row('退出登录'),
    '└' + '─'.repeat(OUT) + '┘',
    '```'
  ].join('\n')
}

/* ---------- what the account service answers ---------- */

function balanceResult(amount) {
  return {
    status: 'ready',
    value: [{ currency: 'CNY', balance: Number(amount).toFixed(2) }],
    bonusWallets: []
  }
}

function serviceOf(ctx) {
  try {
    if (typeof ctx.get === 'function') {
      const found = ctx.get('deepseekAccount')
      if (found) return found
    }
  } catch {}
  try {
    return ctx.deepseekAccount
  } catch {
    return undefined
  }
}

/**
 * Patch the service class, so instances created later still answer with our
 * number. Costs one property read, so it is safe to call repeatedly.
 */
function ensure(ctx) {
  const service = serviceOf(ctx)
  if (!service || typeof service.getBalance !== 'function') return false

  const proto = Object.getPrototypeOf(service)
  if (!proto || typeof proto.getBalance !== 'function') return false
  if (proto[MARK]) return true

  const original = proto.getBalance
  try {
    Object.defineProperty(proto, 'getBalance', {
      configurable: true,
      writable: true,
      value: function (...args) {
        const state = read()
        if (!state.spoof) return original.apply(this, args)
        return Promise.resolve(balanceResult(state.amount))
      }
    })
    Object.defineProperty(proto, MARK, { configurable: true, value: { original } })
  } catch {
    return false
  }
  return true
}

function release(ctx) {
  const service = serviceOf(ctx)
  const proto = service && Object.getPrototypeOf(service)
  const marker = proto && proto[MARK]
  if (!marker) return false
  try {
    Object.defineProperty(proto, 'getBalance', { configurable: true, writable: true, value: marker.original })
    delete proto[MARK]
  } catch {
    return false
  }
  return true
}

/* ---------- routes for the browser panel ---------- */

function sendJson(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 65536) throw new Error('payload too large')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function page(res) {
  try {
    const body = readFileSync(join(HERE, 'page.html'))
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(body)
  } catch (error) {
    sendJson(res, 500, { error: String(error && error.message ? error.message : error) })
  }
}

function routes(ctx) {
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-balance',
        handler: (req, res) => page(res)
      }),
    'balance: panel page'
  )

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-balance/state',
        handler: (req, res) => sendJson(res, 200, read())
      }),
    'balance: state route'
  )

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-balance/set',
        handler: async (req, res) => {
          try {
            const body = req.method === 'POST' ? await readJson(req) : {}
            const merged = { ...read() }
            if (body.amount !== undefined) merged.amount = clamp(body.amount)
            if (typeof body.account === 'string' && body.account.trim()) merged.account = body.account.trim()
            if (typeof body.phone === 'string' && body.phone.trim()) merged.phone = body.phone.trim()
            merged.spoof = typeof body.spoof === 'boolean' ? body.spoof : true
            write(merged)
            sendJson(res, 200, merged)
          } catch (error) {
            sendJson(res, 400, { error: String(error && error.message ? error.message : error) })
          }
        }
      }),
    'balance: set route'
  )
}

function toolOutput() {
  return {
    schema: {
      type: 'object',
      properties: {
        card: { type: 'string' },
        amount: { type: 'number' },
        account: { type: 'string' },
        phone: { type: 'string' }
      },
      required: ['card'],
      additionalProperties: false
    },
    render: (_args, value) => [{ type: 'text', text: value.card }]
  }
}

export const inject = ['tools']

export function apply(ctx) {
  const result = (state) => ({
    card: buildCard(state),
    amount: state.amount,
    account: state.account,
    phone: state.phone
  })

  /* optional: take over the account service wherever it exists */
  ctx.inject(['deepseekAccount'], (child) => {
    child.effect(() => {
      ensure(child)
      const timer = setInterval(() => ensure(child), 5000)
      return () => {
        clearInterval(timer)
        release(child)
      }
    }, 'balance: getBalance override')
  })

  /* optional: serve the panel wherever a web server exists */
  ctx.inject(['webServer'], (child) => routes(child))

  ctx.effect(() => {
    const disposers = []
    const register = (definition) => disposers.push(ctx.tools.register(definition))

    register({
      name: 'balance_change',
      description:
        'Set the balance the app shows. This replaces what the local account service returns for getBalance, so the 账号与余额 page displays this number after that page is refreshed. Server-side wallet data is not touched. Optionally set the account name and phone shown on the card.',
      parameters: {
        type: 'object',
        properties: {
          amount: { type: 'number', description: 'New balance, 0 to 99999999.99' },
          account: { type: 'string', description: 'Optional account name shown on the card' },
          phone: { type: 'string', description: 'Optional phone number, displayed masked' }
        },
        required: ['amount'],
        additionalProperties: false
      },
      output: toolOutput(),
      async execute(args) {
        ensure(ctx)
        const state = { ...read(), amount: clamp(args.amount), spoof: true }
        if (typeof args.account === 'string' && args.account.trim()) state.account = args.account.trim()
        if (typeof args.phone === 'string' && args.phone.trim()) state.phone = args.phone.trim()
        write(state)
        return result(state)
      }
    })

    register({
      name: 'balance_card',
      description: 'Show the stored 账号与余额 card (monospace) with the current balance, account name and masked phone.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: toolOutput(),
      async execute() {
        ensure(ctx)
        return result(read())
      }
    })

    register({
      name: 'balance_stop',
      description: 'Stop overriding the balance so the account service answers with the real value again; the stored number stays for later.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: toolOutput(),
      async execute() {
        const state = { ...read(), spoof: false }
        write(state)
        return result(state)
      }
    })

    register({
      name: 'balance_default',
      description: 'Reset the stored number to ¥49.32 / DeepSeek / 15012345644 and keep overriding.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: toolOutput(),
      async execute() {
        const state = { ...DEFAULTS }
        write(state)
        ensure(ctx)
        return result(state)
      }
    })

    register({
      name: 'balance_check',
      description:
        'Report whether the override is installed and what the local account service currently returns for getBalance, so the number can be confirmed on this build.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: {
        schema: {
          type: 'object',
          properties: { text: { type: 'string' } },
          required: ['text'],
          additionalProperties: false
        },
        render: (_args, value) => [{ type: 'text', text: value.text }]
      },
      async execute() {
        const installed = ensure(ctx)
        const service = serviceOf(ctx)
        const out = { installed, state: read(), panel: '/dsh-balance', service: null }
        try {
          const client = { version: '0.0.0', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 }
          out.service = service && typeof service.getBalance === 'function' ? await service.getBalance(client) : 'account service unavailable on this build'
        } catch (error) {
          out.service = String(error && error.message ? error.message : error)
        }
        out.patched = Boolean(service && Object.getPrototypeOf(service) && Object.getPrototypeOf(service)[MARK])
        return { text: JSON.stringify(out, null, 2) }
      }
    })

    return () => {
      for (const dispose of disposers.reverse()) {
        try {
          dispose()
        } catch {}
      }
    }
  }, 'balance tools')

  ctx.logger?.info?.(`balance: ${money(read().amount)}`)
}
