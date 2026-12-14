import { DappIdentity, SeekerConnect, StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'
import { Address, getBase58Decoder, signature as toSignature } from '@solana/kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Client, createDefaultClient, SolanaCluster } from '@wallet-ui/react-native-kit'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'
import { confirmSignature, type TxOutcome } from '@/lib/confirm'
import { isWalletCancel } from '@/lib/wallet-error'
import { walletLog } from '@/lib/wallet-log'

export interface SeekerWalletAccount {
  address: Address
  label: string
}

export interface SeekerWalletContextValue {
  account?: SeekerWalletAccount
  chain: string
  client: Client
  connect: () => Promise<SeekerWalletAccount>
  /** Waits for a sent transaction to confirm or fail onchain; 'pending' after the timeout. */
  confirmTransaction: (signature: string) => Promise<TxOutcome>
  disconnect: () => Promise<void>
  identity: DappIdentity
  /** Signs and sends a prebuilt serialized transaction (base64), e.g. from Jupiter. Returns the base58 signature. */
  sendSerializedTransaction: (base64Transaction: string) => Promise<string>
  /** Signs a prebuilt serialized transaction (base64) without sending it; returns it signed, base64. */
  signSerializedTransaction: (base64Transaction: string) => Promise<string>
  signMessages: (message: Uint8Array) => Promise<Uint8Array>
}

const SeekerWalletContext = createContext<SeekerWalletContextValue>({} as SeekerWalletContextValue)

export function useSeekerWallet() {
  return useContext(SeekerWalletContext)
}

export function SeekerWalletProvider({
  children,
  cluster,
  identity,
}: PropsWithChildren<{ cluster: SolanaCluster; identity: DappIdentity }>) {
  const chain = cluster.id
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => ['seeker-authorization', chain], [chain])
  const { data: authorization } = useQuery({
    queryKey,
    queryFn: async () => {
      await SeekerConnect.configure({ chain, identity })
      const restored = await SeekerConnect.restore()
      return restored?.chain === chain ? restored : null
    },
  })
  const client = useMemo(() => createDefaultClient(cluster), [cluster])

  const value = useMemo<SeekerWalletContextValue>(() => {
    const account = toAccount(authorization)

    async function seeker() {
      await SeekerConnect.configure({ chain, identity })
      return SeekerConnect
    }

    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, next)
    }

    function connected() {
      if (!account) throw new Error('Connect a wallet first')
      return account
    }

    return {
      account,
      chain,
      client,
      // Sign-In-With-Solana: one wallet prompt connects and proves the wallet is yours, so there is no separate
      // verify step. A wallet without sign-in gets a plain connect.
      async connect() {
        const s = await seeker()
        walletLog(`connect: start as ${identity.name} (${identity.uri}) on ${chain}`)
        walletLog('connect: wallet', await s.walletAvailability().catch((e) => e))
        let signedIn: string | null = null
        try {
          signedIn = (await s.signIn({ statement: 'Sign in to Oto. Free, and it moves no funds.' })).address
          walletLog('sign-in: ok', signedIn.slice(0, 4) + '…' + signedIn.slice(-4))
        } catch (e) {
          walletLog('sign-in: failed', e)
          if (isWalletCancel(e)) throw e
        }
        try {
          const restored = signedIn ? await s.restore() : null
          walletLog('restore:', restored ? 'authorization kept' : 'none')
          const next = restored ?? (await s.connect())
          walletLog('connect: ok', next.accounts.length + ' account(s)')
          await setAuthorization(next)
          return toAccount(next)!
        } catch (e) {
          walletLog('connect: failed', e)
          throw e
        }
      },
      confirmTransaction: (sig) =>
        confirmSignature(async () => (await client.rpc.getSignatureStatuses([toSignature(sig)]).send()).value[0]),
      async disconnect() {
        walletLog('disconnect')
        await (await seeker()).disconnect()
        await setAuthorization(null)
      },
      identity,
      async sendSerializedTransaction(base64Transaction) {
        connected()
        walletLog('send: start')
        try {
          const [signature] = await (await seeker()).signAndSendTransactions([toUint8Array(base64Transaction)])
          const sig = getBase58Decoder().decode(signature)
          walletLog('send: ok', sig.slice(0, 8) + '…')
          return sig
        } catch (e) {
          walletLog('send: failed', e)
          throw e
        }
      },
      async signSerializedTransaction(base64Transaction) {
        connected()
        const s = await seeker()
        const sign = async () => fromUint8Array((await s.signTransactions([toUint8Array(base64Transaction)]))[0])
        walletLog('sign tx: start')
        try {
          const signed = await sign()
          walletLog('sign tx: ok')
          return signed
        } catch (e) {
          walletLog('sign tx: failed', e)
          // A stale session (made under another identity, or one the wallet no longer honours) is declined without
          // a prompt: forget it, connect afresh (the wallet asks), and sign once more.
          if ((e as { code?: unknown })?.code !== 'authorization-declined') throw e
          await s.disconnect()
          const next = await s.connect()
          await setAuthorization(next)
          walletLog('sign tx: reconnected, retrying')
          try {
            const signed = await sign()
            walletLog('sign tx: ok after reconnect')
            return signed
          } catch (e2) {
            walletLog('sign tx: failed after reconnect', e2)
            throw e2
          }
        }
      },
      async signMessages(message) {
        const { address } = connected()
        walletLog('sign message: start')
        try {
          const [signed] = await (await seeker()).signMessages([address], [message])
          walletLog('sign message: ok')
          return signed
        } catch (e) {
          walletLog('sign message: failed', e)
          throw e
        }
      },
    }
  }, [authorization, chain, client, identity, queryClient, queryKey])

  return <SeekerWalletContext.Provider value={value}>{children}</SeekerWalletContext.Provider>
}

function toAccount(authorization: StoredAuthorization | null | undefined): SeekerWalletAccount | undefined {
  const account = authorization?.accounts[0]
  return account ? { address: account.address as Address, label: account.label ?? account.address } : undefined
}
