import type {
  TBSAccount,
  IBlockchainService,
  IBSWithClaim,
  IBSWithEncryption,
  IBSWithExplorer,
  IBSWithHardwareWallet,
  TBSNetworkId,
  IBSWithFullTransactions,
} from '@cityofzion/blockchain-service'

export type TBSNeoLegacyNetworkId = TBSNetworkId<'mainnet' | 'testnet'>

export type TBSNeoLegacyName = 'neoLegacy'

export type TSigningCallback = (transaction: string, publicKey: string) => Promise<string | string[]>

export interface IBSNeoLegacy
  extends
    IBlockchainService<TBSNeoLegacyName, TBSNeoLegacyNetworkId>,
    IBSWithClaim<TBSNeoLegacyName>,
    IBSWithExplorer,
    IBSWithHardwareWallet<TBSNeoLegacyName>,
    IBSWithEncryption<TBSNeoLegacyName>,
    IBSWithFullTransactions<TBSNeoLegacyName> {
  _generateSigningCallback(
    account: TBSAccount<TBSNeoLegacyName>
  ): Promise<{ neonJsAccount: any; signingCallback: TSigningCallback }>
  _hasTransactionMoreThanMaxSize(config: any): boolean
  _getRequiredTransactionFeeConfig(config: any): any
  _sendTransfer(config: any, nep5ScriptBuilder?: any): Promise<string>
}

export enum ENeonJsHardwareWalletServiceNeoLegacyStatus {
  OK = 0x9000,
}

export enum ENeonJsHardwareWalletServiceNeoLegacyCommand {
  GET_PUBLIC_KEY = 0x04,
  SIGN = 0x02,
}

export enum ENeonJsHardwareWalletServiceNeoLegacyParameter {
  MORE_DATA = 0x00,
  LAST_DATA = 0x80,
}
