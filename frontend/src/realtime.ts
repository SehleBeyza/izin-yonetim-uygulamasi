import { API_BASE_URL } from './api'

const RECORD_SEPARATOR = '\u001e'
const RECONNECT_DELAYS_MS = [2000, 4000, 8000, 15000]

export type RealtimeState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

interface NegotiateResponse {
  connectionToken?: string
  connectionId?: string
}

interface SignalRMessage {
  type?: number
  target?: string
  arguments?: unknown[]
  error?: string
}

export interface LeaveHubClient {
  on: <T>(eventName: string, handler: (payload: T) => void) => void
  onStateChange: (listener: (state: RealtimeState) => void) => void
  start: () => Promise<void>
  stop: () => void
}

function toWebSocketBase(httpBase: string): string {
  const base = httpBase || window.location.origin
  if (base.startsWith('https://')) {
    return `wss://${base.slice('https://'.length)}`
  }
  if (base.startsWith('http://')) {
    return `ws://${base.slice('http://'.length)}`
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}${base}`
}

export function createLeaveHubConnection(token: string): LeaveHubClient {
  const handlers = new Map<string, Array<(payload: unknown) => void>>()
  const stateListeners: Array<(state: RealtimeState) => void> = []

  let ws: WebSocket | null = null
  let keepAliveTimer: number | null = null
  let reconnectTimer: number | null = null
  let reconnectAttempt = 0
  let stopped = false

  function emitState(state: RealtimeState) {
    for (const listener of stateListeners) {
      listener(state)
    }
  }

  function clearTimers() {
    if (keepAliveTimer !== null) {
      window.clearInterval(keepAliveTimer)
      keepAliveTimer = null
    }
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  function scheduleReconnect() {
    if (stopped) return
    const delay =
      RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)]
    reconnectAttempt += 1
    emitState('reconnecting')
    reconnectTimer = window.setTimeout(() => {
      void connect()
    }, delay)
  }

  async function connect(): Promise<void> {
    if (stopped) return
    clearTimers()

    try {
      const negotiateRes = await fetch(
        `${API_BASE_URL}/hubs/leaves/negotiate?negotiateVersion=1`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      if (!negotiateRes.ok) {
        if (negotiateRes.status === 401 || negotiateRes.status === 403) {
          emitState('disconnected')
          return
        }
        throw new Error(`Negotiate failed (${negotiateRes.status})`)
      }

      const negotiateData = (await negotiateRes.json()) as NegotiateResponse
      const connectionToken = negotiateData.connectionToken ?? negotiateData.connectionId
      if (!connectionToken || stopped) {
        return
      }

      const wsBase = toWebSocketBase(API_BASE_URL)
      const wsUrl = `${wsBase}/hubs/leaves?id=${encodeURIComponent(connectionToken)}&access_token=${encodeURIComponent(token)}`

      let handshakeCompleted = false
      const socket = new WebSocket(wsUrl)
      ws = socket

      socket.addEventListener('open', () => {
        socket.send(`${JSON.stringify({ protocol: 'json', version: 1 })}${RECORD_SEPARATOR}`)
      })

      socket.addEventListener('message', (event) => {
        if (typeof event.data !== 'string') return
        const frames = event.data.split(RECORD_SEPARATOR).filter(Boolean)

        for (const frame of frames) {
          let parsed: SignalRMessage
          try {
            parsed = JSON.parse(frame) as SignalRMessage
          } catch {
            continue
          }

          if (!handshakeCompleted) {
            if (parsed.error) {
              socket.close()
              return
            }
            handshakeCompleted = true
            reconnectAttempt = 0
            emitState('connected')
            keepAliveTimer = window.setInterval(() => {
              if (socket.readyState === WebSocket.OPEN) {
                socket.send(`${JSON.stringify({ type: 6 })}${RECORD_SEPARATOR}`)
              }
            }, 15_000)
            continue
          }

          // Type 6: SignalR Ping
          if (parsed.type === 6) {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(`${JSON.stringify({ type: 6 })}${RECORD_SEPARATOR}`)
            }
            continue
          }

          // Type 1: SignalR Hub Invocation
          if (parsed.type === 1 && parsed.target) {
            const targetHandlers = handlers.get(parsed.target)
            if (targetHandlers && parsed.arguments && parsed.arguments.length > 0) {
              for (const fn of targetHandlers) {
                fn(parsed.arguments[0])
              }
            }
            continue
          }

          // Type 7: Close frame
          if (parsed.type === 7) {
            socket.close()
          }
        }
      })

      socket.addEventListener('close', () => {
        clearTimers()
        if (!stopped) {
          scheduleReconnect()
        }
      })

      socket.addEventListener('error', () => {
        socket.close()
      })
    } catch {
      scheduleReconnect()
    }
  }

  return {
    on<T>(eventName: string, handler: (payload: T) => void) {
      const list = handlers.get(eventName) ?? []
      list.push(handler as (payload: unknown) => void)
      handlers.set(eventName, list)
    },
    onStateChange(listener: (state: RealtimeState) => void) {
      stateListeners.push(listener)
    },
    async start() {
      stopped = false
      emitState('connecting')
      await connect()
    },
    stop() {
      stopped = true
      clearTimers()
      if (ws) {
        ws.close()
        ws = null
      }
      emitState('disconnected')
    },
  }
}
