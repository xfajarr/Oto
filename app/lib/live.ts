import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import type { PriceTick } from '@/lib/api'

/**
 * Live price for one asset over the server's WebSocket (/v1/stream, fed by CoinGecko's stream). A new price arrives
 * on each trade; between trades the price has not moved, so a connected stream counts as live. Open only while the
 * screen is mounted and the app is in front; reconnects with backoff. Polling stays as the fallback.
 */
export function useLivePrice(id: string) {
  const [state, setState] = useState<{ tick?: PriceTick; connected: boolean }>({ connected: false })
  useEffect(() => {
    const base = process.env.EXPO_PUBLIC_API_URL
    if (!base || !id) return
    const url = `${base.replace(/\/$/, '').replace(/^http/, 'ws')}/v1/stream?ids=${encodeURIComponent(id)}`
    let ws: WebSocket | null = null
    let stopped = false
    let retries = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    const open = () => {
      if (stopped || ws) return
      const socket = new WebSocket(url)
      ws = socket
      socket.onopen = () => {
        retries = 0
        setState((s) => ({ ...s, connected: true }))
      }
      socket.onmessage = (e) => {
        try {
          const m = JSON.parse(String(e.data))
          if (m.id === id && typeof m.price === 'number')
            setState({ connected: true, tick: { price: m.price, updatedAt: m.at, source: 'onchain' } })
        } catch {}
      }
      socket.onclose = () => {
        if (ws === socket) ws = null
        setState((s) => ({ ...s, connected: false }))
        if (!stopped && AppState.currentState === 'active')
          timer = setTimeout(open, Math.min(30_000, 1000 * 2 ** retries++))
      }
    }
    const close = () => {
      clearTimeout(timer)
      ws?.close()
      ws = null
    }

    open()
    // A backgrounded app stops watching, so the server can let go of CoinGecko's stream.
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? open() : close()))
    return () => {
      stopped = true
      sub.remove()
      close()
      setState({ connected: false })
    }
  }, [id])
  return state
}
