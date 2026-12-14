import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

// xStocks only exist on mainnet.
export class AppConfig {
  static cluster: SolanaCluster = createSolanaMainnet({
    url: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com',
  })
  // The wallet shows this origin and fetches icon from it; the API worker serves /icon.png. Wallets check the claim
  // against the origin's assetlinks.json, which lists only the release signing key. A dev build is signed with React
  // Native's public debug key, so it must not claim this origin (Phantom declines a mismatch): it uses a subdomain
  // with no assetlinks.json and shows as unverified. Never add the debug key there: anyone can sign with it.
  static identity: DappIdentity = __DEV__
    ? { name: 'Oto (dev)', uri: 'https://dev.oto-api.pangotrade.xyz' }
    : { name: 'Oto', uri: 'https://oto-api.pangotrade.xyz', icon: 'icon.png' }
}
