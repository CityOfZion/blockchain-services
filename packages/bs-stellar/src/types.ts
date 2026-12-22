import type {
  IBlockchainService,
  IBSWithFee,
  TBSNetworkId,
  IBSWithExplorer,
  IBSWithLedger,
  IBSWithWalletConnect,
  TBSAccount,
  TBSToken,
  IBSWithFaucet,
  IBSWithMemo,
  IBSWithSmartAccount,
  ISmartAccountService,
  BSBigUnitAmount,
} from '@cityofzion/blockchain-service'
import type { Horizon, rpc, Transaction } from '@stellar/stellar-sdk'
import type { SmartAccountConfig, StorageAdapter } from 'smart-account-kit'
import * as stellarSDK from '@stellar/stellar-sdk'
import type { TrustlineServiceStellar } from './services/trustline/TrustlineServiceStellar'

export type TBSStellarNetworkId = TBSNetworkId<'pubnet' | 'testnet'>

export type TBSStellarName = 'stellar'

export interface IBSStellar
  extends
    IBlockchainService<TBSStellarName, TBSStellarNetworkId>,
    IBSWithFee<TBSStellarName>,
    IBSWithExplorer,
    IBSWithLedger<TBSStellarName>,
    IBSWithWalletConnect<TBSStellarName>,
    IBSWithFaucet<TBSStellarName>,
    IBSWithMemo,
    IBSWithSmartAccount<TBSStellarName> {
  trustlineService: TrustlineServiceStellar
  smartAccountService: ISmartAccountServiceStellar

  _sorobanServer: rpc.Server
  _horizonServer: Horizon.Server

  _signTransaction(transaction: Transaction, senderAccount: TBSAccount<TBSStellarName>): Promise<Transaction>
  _getNetworkPassphrase(): string
  _getFeeEstimate(length: number): Promise<BSBigUnitAmount>
  _ensureAccountOnChain(address: string): Promise<stellarSDK.Account>
  _getTokenContract(tokenHash: string, tokenSymbol: string): string
}

export type TTrustlineServiceStellarChangeTrustlineParams = {
  senderAccount: TBSAccount<TBSStellarName>
  token: TBSToken
  limit?: string
}

export type TTrustlineServiceStellarHasTrustlineParams = {
  address: string
  token: TBSToken
}

export type TTrustlineServiceStellarGetTrustlinesResponse = {
  token: TBSToken
  limit: string
}

export type TTTrustlineServiceStellarGetAllTokensParams = {
  code: string
}

export type TBSStellarFriendBotResponse = {
  successful: boolean
  hash: string
  envelope_xdr: string
}

export type TWalletConnectServiceStellarMethod =
  | 'stellar_signXDR'
  | 'stellar_signAndSubmitXDR'
  | 'stellar_signMessage'
  | 'stellar_signAuthEntry'
  | 'stellar_getNetwork'

export type TSmartAccountKitModule = typeof import('smart-account-kit')

export type TBSStellarSmartAccountNetworkConfig = {
  /** Wasm hash of the smart account contract */
  accountWasmHash: string
  /** C… address of the secp256r1 WebAuthn verifier contract */
  webAuthnVerifierAddress: string
  /** OpenZeppelin Channels relayer that pays the fees and submits, since a contract can't be a transaction source */
  relayerUrl: string
  /** Bearer token for the relayer */
  relayerApiKey: string
}

/** Same WebAuthn implementation the app passes to SmartAccountKit's constructor */
export type TBSStellarWebAuthn = NonNullable<SmartAccountConfig['webAuthn']>

export type TBSStellarSmartAccountOptions = {
  /** Same as SmartAccountKit's `webAuthn` */
  webAuthn: TBSStellarWebAuthn
  /** Same as SmartAccountKit's `rpId`. Required because the main process has no location to default from. */
  rpId: string
  /** Same as SmartAccountKit's `rpName` */
  rpName: string
  /**
   * Same as SmartAccountKit's `storage`. Must persist across app restarts: the kit reconnects an account from its
   * stored credential, and without it falls back to the indexer, which may not have the account's deployment record.
   */
  storage: StorageAdapter
  /** Same as SmartAccountKit's `allowedOrigins`. Defaults to https://<rpId>, the origin native WebAuthn reports. */
  allowedOrigins?: string[]
}

export interface ISmartAccountServiceStellar extends ISmartAccountService<TBSStellarName> {
  webAuthn?: TBSStellarWebAuthn
  rpId?: string
  rpName?: string
  storage?: StorageAdapter
  allowedOrigins?: string[]
  /**
   * Signs only the auth entries whose address is the smart account, then resimulates and assembles
   * the transaction, because the real passkey signature is larger than the simulation placeholder.
   * The relayer then supplies the transaction source and fees.
   */
  _signAuthEntries(transaction: Transaction, account: TBSAccount<TBSStellarName>): Promise<Transaction>
  /** Submits through the relayer, which pays the fees and answers once the transaction is confirmed. Returns the transaction id. */
  _sendTransaction(transaction: Transaction): Promise<string>
}
