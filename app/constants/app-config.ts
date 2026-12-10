import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

// xStocks only exist on mainnet.
export class AppConfig {
  static cluster: SolanaCluster = createSolanaMainnet({
    url: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com',
  })
  static identity: DappIdentity = { name: 'Oto', uri: 'https://github.com/xfajarr/Oto' }
}
