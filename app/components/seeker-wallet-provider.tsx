import { DappIdentity, SeekerConnect, StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'
import { Address, getBase58Decoder, signature as toSignature } from '@solana/kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Client, createDefaultClient, SolanaCluster } from '@wallet-ui/react-native-kit'
import { toUint8Array } from 'js-base64'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'
import { confirmSignature, type TxOutcome } from '@/lib/confirm'
import { markVerified, walletErrorText } from '@/lib/verified'
import { isWalletCancel } from '@/lib/wallet-error'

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
        let signedIn: string | null = null
        try {
          signedIn = (await s.signIn({ statement: 'Sign in to Oto. Free, and it moves no funds.' })).address
        } catch (e) {
          console.warn('wallet sign-in:', walletErrorText(e))
          if (isWalletCancel(e)) throw e
        }
        const next = (signedIn && (await s.restore())) || (await s.connect())
        await setAuthorization(next)
        if (signedIn) await markVerified(queryClient, signedIn)
        return toAccount(next)!
      },
      confirmTransaction: (sig) =>
        confirmSignature(async () => (await client.rpc.getSignatureStatuses([toSignature(sig)]).send()).value[0]),
      async disconnect() {
        await (await seeker()).disconnect()
        await setAuthorization(null)
        await markVerified(queryClient, null)
      },
      identity,
      async sendSerializedTransaction(base64Transaction) {
        connected()
        const [signature] = await (await seeker()).signAndSendTransactions([toUint8Array(base64Transaction)])
        return getBase58Decoder().decode(signature)
      },
      async signMessages(message) {
        const { address } = connected()
        const [signed] = await (await seeker()).signMessages([address], [message])
        return signed
      },
    }
  }, [authorization, chain, client, identity, queryClient, queryKey])

  return <SeekerWalletContext.Provider value={value}>{children}</SeekerWalletContext.Provider>
}

function toAccount(authorization: StoredAuthorization | null | undefined): SeekerWalletAccount | undefined {
  const account = authorization?.accounts[0]
  return account ? { address: account.address as Address, label: account.label ?? account.address } : undefined
}
