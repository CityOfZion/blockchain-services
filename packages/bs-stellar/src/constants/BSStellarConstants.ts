import { BSCommonConstants, type TBSNetwork, type TBSToken } from '@cityofzion/blockchain-service'
import type { TBSStellarNetworkId } from '../types'
import * as stellarSDK from '@stellar/stellar-sdk'

export class BSStellarConstants {
  static readonly DEFAULT_BIP_DERIVATION_PATH = "m/44'/148'/?'"

  static readonly SAC_TOKEN_DECIMALS = 7

  static readonly MEMO_TEXT_MAX_BYTES = 28

  static readonly NATIVE_TOKEN: TBSToken = {
    symbol: 'XLM',
    name: 'Lumens',
    decimals: this.SAC_TOKEN_DECIMALS,
    hash: '-',
  }

  static readonly RPC_LIST_BY_NETWORK_ID: Record<TBSStellarNetworkId, string[]> = {
    pubnet: [`${BSCommonConstants.COZ_API_URL}/v2/p/stellar/tatum/meta/mainnet`],
    testnet: [`${BSCommonConstants.COZ_API_URL}/v2/p/stellar/tatum/meta/testnet`],
  }

  static readonly MAINNET_NETWORK: TBSNetwork<TBSStellarNetworkId> = {
    id: 'pubnet',
    name: 'Mainnet',
    url: this.RPC_LIST_BY_NETWORK_ID.pubnet[0],
    type: 'mainnet',
  }

  static readonly TESTNET_NETWORK: TBSNetwork<TBSStellarNetworkId> = {
    id: 'testnet',
    name: 'Testnet',
    url: this.RPC_LIST_BY_NETWORK_ID.testnet[0],
    type: 'testnet',
  }

  static readonly ALL_NETWORKS = [this.MAINNET_NETWORK, this.TESTNET_NETWORK]

  static readonly NETWORK_PASSPHRASE_BY_NETWORK_ID: Record<TBSStellarNetworkId, string> = {
    pubnet: stellarSDK.Networks.PUBLIC,
    testnet: stellarSDK.Networks.TESTNET,
  }

  static readonly HORIZON_URL_BY_NETWORK_ID: Record<TBSStellarNetworkId, string> = {
    pubnet: `${BSCommonConstants.COZ_API_URL}/v2/p/stellar/tatum/mainnet`,
    testnet: `${BSCommonConstants.COZ_API_URL}/v2/p/stellar/tatum/testnet`,
  }

  // Smart accounts are only available on mainnet. Contract addresses are derived with the kit's default deterministic
  // deployer, so they match accounts the kit creates.
  // Deployments: https://github.com/stellar/smart-account-kit/tree/main/docs (deployments-*.md)
  // stellar-accounts v0.8.0
  static readonly SMART_ACCOUNT_WASM_HASH = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1'
  static readonly SMART_ACCOUNT_WEBAUTHN_VERIFIER_ADDRESS = 'CB7HENHJ7NF34I5FFXQK7D5I3WWQRGB5O5XO77D3NXMT7LM7LOKRQ5YR'
  static readonly SMART_ACCOUNT_RELAYER_URL = 'https://channels.openzeppelin.com'
  // TODO: replace with a COZ proxy that holds the key. A key shipped in the app can be extracted, and each key has a
  // daily fee budget.
  static readonly SMART_ACCOUNT_RELAYER_API_KEY = 'efdcc4fa-9071-4a24-9fba-4e059025be9d'

  // Limit of keys in one RPC getLedgerEntries call
  static readonly MAX_LEDGER_ENTRIES_PER_REQUEST = 200

  static readonly TRANSACTIONS_PAGE_SIZE = 15

  static readonly INVALID_TRANSACTION_STATUS: stellarSDK.rpc.Api.SendTransactionStatus[] = ['ERROR', 'DUPLICATE']
}
