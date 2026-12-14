import { AppState } from 'react-native'
import { buyExecute } from '@/lib/api'
import { walletLog } from '@/lib/wallet-log'

/**
 * The wallet hands the signed transaction back while it is still on screen, and Android can hold a background app's
 * network: wait (up to 15 s) for Oto to be in front, then send, with two retries if the request never got out.
 */
export async function executeWhenBack(body: { requestId: string; signedTransaction: string }) {
  if (AppState.currentState !== 'active')
    await new Promise<void>((resolve) => {
      const sub = AppState.addEventListener('change', (s) => {
        if (s !== 'active') return
        sub.remove()
        resolve()
      })
      setTimeout(() => {
        sub.remove()
        resolve()
      }, 15_000)
    })
  for (let attempt = 0; ; attempt++) {
    try {
      return await buyExecute(body)
    } catch (e) {
      // A fetch that never reached the server is a TypeError ("Network request failed"); the server's own
      // refusals come back as ordinary errors and are not retried.
      if (!(e instanceof TypeError) || attempt >= 2) throw e
      walletLog('buy: execute network error, retrying', e.message)
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }
}

