import type {
  IBlockchainService,
  IBSWithExplorer,
  IBSWithFee,
  IBSWithHardwareWallet,
  IBSWithNameService,
  IBSWithNft,
  TBSNetworkId,
  IBSWithEncryption,
  IBSWithWalletConnect,
  IBSWithMemo,
  TTransferParams,
  TBSAccount,
} from '@cityofzion/blockchain-service'
import { TatumBDSBitcoin } from './services/blockchain-data/TatumBDSBitcoin'
import { HardwareWalletServiceBitcoin } from './services/hardware-wallet/HardwareWalletServiceBitcoin'
import type { ECPairInterface } from 'ecpair'
import type Transport from '@ledgerhq/hw-transport'
import * as bitcoinjs from 'bitcoinjs-lib'
import { AxiosRequestConfig } from 'axios'

export type TBSBitcoinNetworkId = TBSNetworkId<'mainnet' | 'testnet'>

export type TBSBitcoinName = 'bitcoin'

export interface IBSBitcoin
  extends
    IBlockchainService<TBSBitcoinName, TBSBitcoinNetworkId>,
    IBSWithNameService,
    IBSWithFee<TBSBitcoinName>,
    IBSWithExplorer,
    IBSWithEncryption<TBSBitcoinName>,
    IBSWithNft,
    IBSWithHardwareWallet<TBSBitcoinName>,
    IBSWithWalletConnect<TBSBitcoinName>,
    IBSWithMemo {
  blockchainDataService: TatumBDSBitcoin
  hardwareWalletService: HardwareWalletServiceBitcoin
  _bitcoinjsNetwork: bitcoinjs.Network

  _isP2WPKHAddress(address: string): boolean
  _isP2SHAddress(address: string): boolean
  _isP2PKHAddress(address: string): boolean
  _getKeyPair(key: string): ECPairInterface
  _getBlockHeight(config?: AxiosRequestConfig): Promise<number>
  _getTransport(account: TBSAccount<TBSBitcoinName>): Promise<Transport>
  _signTransaction(params: TSignTransactionParams): Promise<void>
  _broadcastTransaction(transactionHex: string): Promise<string>
}

export type TOrdinalsContentResponse = {
  p: string
  op: string
  tick: string
  max: string
  lim: string
}

export type TBnsNameResponse = {
  status: string
  data: {
    owner: string
    revoked: boolean
    is_valid: boolean
  }
}

export type TBnsZonefileResponse = {
  zonefile?: {
    btc?: string
    addresses?: {
      address: string
      type: string
    }[]
  }
}

export type TXverseTokenResponse = {
  ticker: string
  maxSupply: string
  mintLimit: string
  decimals: number
  txid: string
  inscriptionId: string
  blockHeight: string
  isSelfMint: true
  prices: {
    floorPrice: {
      marketplace: string
      valueInSats: string
      valueInUsd: string
      percentageChange24h: {
        valueInSats: string
        valueInUsd: string
      }
    }
    lastSalePrice: {
      marketplace: string
      valueInSats: string
      valueInUsd: string
    }
  }
  volume24h: {
    valueInSats: string
    valueInUsd: string
    percentageChange: {
      valueInSats: string
      valueInUsd: string
    }
  }
}

export type TXverseBalancesResponse = {
  limit: number
  offset: number
  total: number
  items: {
    ticker: string
    overallBalance: string
    transferableBalance: string
    availableBalance: string
    prices: {
      floorPrice: {
        marketplace: string
        percentageChange24h: {
          valueInSats: string
          valueInUsd: string
        }
        valueInSats: string
        valueInUsd: string
      }
      lastSalePrice: {
        marketplace: string
        valueInSats: string
        valueInUsd: string
      }
    }
    volume24h: {
      percentageChange: {
        valueInSats: string
        valueInUsd: string
      }
      valueInSats: string
      valueInUsd: string
    }
  }[]
}

export type TXverseInscriptionResponse = {
  id: string
  offset: number
  parentIds: string[]
  delegateId: string
  blockHeight: number
  contentType?: string
  contentLength: number
  effectiveContentType?: string
  number: number
  sat: number
  charms: string[]
  currentOutput: string
  currentAddress: string
  lastTransferHeight: number
  lastTransferTimestamp: number
  value: number
  contentUrl: string
  renderUrl: string
  collectionId?: string
  collectionName?: string
  collectionSymbol?: string
  collectionFloorPrice: {
    valueInSats: string
    valueInUsd: string
  }
  lastInscriptionSalePrice: {
    valueInSats: string
    valueInUsd: string
  }
  name?: string
  indexerHeight: number
}

export type TXverseInscriptionsResponse = {
  limit: number
  offset: number
  items: TXverseInscriptionResponse[]
}

export type TXverseCollectionInscriptionsResponse = {
  collectionId: string
  collectionName: string
  total: number
  offset: number
  limit: number
  inscriptions: {
    id: string
    number: number
    sat: number
    contentType: string
    blockHeight: number
    charms: string[]
    currentLocation: string
  }[]
}

export type TTatumTransactionResponse = {
  blockNumber: number | null
  fee: number
  hash: string
  hex: string
  size: number
  time: number
  version: number
  vsize: number
  weight: number
  witnessHash: string
  block: string
  index: number
  locktime: number
  inputs: {
    prevout: {
      hash: string
      index: number
    }
    sequence: number
    script: string
    coin?: {
      version: number
      height: number
      value: number
      script: string
      address: string
      type: string
      reqSigs: number | null
      coinbase: boolean
    }
  }[]
  outputs: {
    value: number
    script: string
    address?: string
    scriptPubKey: {
      type: string
      reqSigs: number | null
    }
  }[]
}

export type TTatumBalanceResponse = {
  balance: string
  incoming: string
  outgoing: string
  incomingPending: string
  outgoingPending: string
}

export type TTatumUtxo = {
  address: string
  txHash: string
  index: number
  value: number
  chain: string
  valueAsString: string
}

export type TTatumUtxosResponse = TTatumUtxo[]

export type TTatumFeesResponse = {
  fast: number
  medium: number
  slow: number
  block: number
  time: string
}

export type TTatumBroadcastResponse = {
  txId: string
  completed: boolean
}

export type TMoralisPriceResponse = {
  chain: string
  tokenName: string
  tokenSymbol: string
  tokenAddress: string | null
  tokenLogo: string
  tokenDecimals: number
  usdPrice: number
  '24hrChangeUsd': number
  '24hrChangePercent': number
  nativePrice: {
    value: string
    valueRaw: string
    decimals: number
    name: string
    symbol: string
  }
  verifiedContract: boolean
  securityScore: number
  possibleSpam: boolean
  updatedAt: { timestamp: string; blockNumber: number }
  meta: { syncedAt: number }
}

export type TMoralisTokensResponse = {
  address: string
  addressType: string
  cursor: string | null
  meta: { syncedAt: { [chainId: string]: number } }
  result: {
    tokenAddress: string
    chainId: string
    balanceRaw: string
    balance: string
    name: string
    symbol: string
    decimals: number
    logo: string
    possibleSpam: boolean
    verifiedContract: boolean
    nativeToken: boolean
    securityScore: number
    portfolioPercentage: number
    usdPrice: number
    usdPrice24hrPercentChange: number
    usdPrice24hrUsdChange: number
    usdValue: number
    usdValue24hrUsdChange: number | null
    derivedAddress: string | null
    derivedPath: string | null
  }[]
}

export type TGetTransferDataParams = TTransferParams<TBSBitcoinName> & { shouldValidate?: boolean }

export type TSignInput = {
  index: number
  address: string
  sighashTypes?: number[]
}

export type TSignTransactionParams = {
  psbt: bitcoinjs.Psbt
  account: TBSAccount<TBSBitcoinName>
  signInputs?: TSignInput[]
}

export type THardwareWalletServiceBitcoinSignTransactionParams = {
  psbt: bitcoinjs.Psbt
  account: TBSAccount<TBSBitcoinName>
  transport: Transport
  signInputs?: TSignInput[]
}

export type THardwareWalletServiceBitcoinSignMessageParams = {
  message: string
  account: TBSAccount<TBSBitcoinName>
  transport: Transport
}

export type THardwareWalletServiceBitcoinSignMessageResponse = {
  signature: string
  messageHash: string
}

export type THardwareWalletServiceBitcoinGetTransactionHexParams = {
  hash: Uint8Array<ArrayBufferLike>
  nonWitnessUtxo: Parameters<bitcoinjs.Psbt['addInput']>[0]['nonWitnessUtxo']
}

export type TWalletConnectServiceBitcoinMethod = 'sendTransfer' | 'getAccountAddresses' | 'signPsbt' | 'signMessage'
