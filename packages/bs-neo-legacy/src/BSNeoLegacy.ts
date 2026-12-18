import {
  BSUtilsHelper,
  BSKeychainHelper,
  type TBSAccount,
  type THardwareWalletServiceGetTransport,
  type ITokenService,
  type TBSNetwork,
  type IExchangeDataService,
  type IExplorerService,
  type TPingNetworkResponse,
  type TTransferParams,
  type IBlockchainDataService,
  type IFullTransactionsDataService,
  type TTransactionDefault,
  BSBigUnitAmount,
  BSError,
} from '@cityofzion/blockchain-service'
import { BSNeoLegacyConstants } from './constants/BSNeoLegacyConstants'
import { DefiLlamaEDSNeoLegacy } from './services/exchange-data/DefiLlamaEDSNeoLegacy'
import { DoraBDSNeoLegacy } from './services/blockchain-data/DoraBDSNeoLegacy'
import { NeoTubeESNeoLegacy } from './services/explorer/NeoTubeESNeoLegacy'
import { NeonJsHardwareWalletServiceNeoLegacy } from './services/hardware-wallet/NeonJsHardwareWalletServiceNeoLegacy'
import { TokenServiceNeoLegacy } from './services/token/TokenServiceNeoLegacy'
import type { IBSNeoLegacy, TBSNeoLegacyName, TBSNeoLegacyNetworkId, TSigningCallback } from './types'
import { ClaimServiceNeoLegacy } from './services/claim/ClaimServiceNeoLegacy'
import { BSNeoLegacyNeonJsSingletonHelper } from './helpers/BSNeoLegacyNeonJsSingletonHelper'
import axios from 'axios'
import { DoraFullTransactionsDataServiceNeoLegacy } from './services/full-transactions-data/DoraFullTransactionsDataServiceNeoLegacy'

export class BSNeoLegacy implements IBSNeoLegacy {
  readonly name = 'neoLegacy'
  readonly bipDerivationPath = BSNeoLegacyConstants.DEFAULT_BIP_DERIVATION_PATH
  readonly isMultiTransferSupported = true
  readonly isCustomNetworkSupported = false
  readonly nativeTokens = BSNeoLegacyConstants.NATIVE_ASSETS
  readonly tokens = this.nativeTokens
  readonly feeToken = BSNeoLegacyConstants.GAS_ASSET
  readonly defaultNetwork = BSNeoLegacyConstants.MAINNET_NETWORK
  readonly availableNetworks = BSNeoLegacyConstants.ALL_NETWORKS

  network!: TBSNetwork<TBSNeoLegacyNetworkId>
  networkUrls!: string[]

  blockchainDataService!: IBlockchainDataService<TBSNeoLegacyName>
  exchangeDataService!: IExchangeDataService
  hardwareWalletService: NeonJsHardwareWalletServiceNeoLegacy
  explorerService!: IExplorerService
  tokenService!: ITokenService
  claimService!: ClaimServiceNeoLegacy
  fullTransactionsDataService!: IFullTransactionsDataService<TBSNeoLegacyName>

  constructor(
    network?: TBSNetwork<TBSNeoLegacyNetworkId>,
    getTransport?: THardwareWalletServiceGetTransport<TBSNeoLegacyName>
  ) {
    this.hardwareWalletService = new NeonJsHardwareWalletServiceNeoLegacy(this, getTransport)

    this.setNetwork(network || this.defaultNetwork)
  }

  _hasTransactionMoreThanMaxSize(config: any) {
    if (!config.fees || config.fees < BSNeoLegacyConstants.FEE_APPLIED_TO_PLAYABLE_TRANSACTION) {
      const serializedTransaction = config.tx.serialize(true)
      const transactionSize = serializedTransaction.length / 2

      if (transactionSize > BSNeoLegacyConstants.MAX_TRANSACTION_SIZE_WITHOUT_FEE) {
        return true
      }
    }

    return false
  }

  _getRequiredTransactionFeeConfig(config: any) {
    config.fees = BSNeoLegacyConstants.FEE_APPLIED_TO_PLAYABLE_TRANSACTION

    const gasIntent = config.intents
      ?.filter((intent: any) => this.tokenService.normalizeHash(intent.assetId) === BSNeoLegacyConstants.GAS_ASSET.hash)
      ?.sort((a: any, b: any) => b.value.comparedTo(a.value) ?? 0)?.[0]

    if (gasIntent?.value) {
      gasIntent.value = gasIntent.value.sub(BSNeoLegacyConstants.FEE_APPLIED_TO_PLAYABLE_TRANSACTION)
    }

    return config
  }

  async #signTransfer(config: any, nep5ScriptBuilder?: any) {
    const { api } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    if (!nep5ScriptBuilder || nep5ScriptBuilder.isEmpty()) {
      config = await api.createContractTx(config)
    } else {
      config.script = nep5ScriptBuilder.str
      config = await api.createInvocationTx(config)
    }

    config = await api.modifyTransactionForEmptyTransaction(config)
    config = await api.addAttributeIfExecutingAsSmartContract(config)
    config = await api.signTx(config)
    config = await api.addSignatureIfExecutingAsSmartContract(config)

    return config
  }

  async _sendTransfer(config: any, nep5ScriptBuilder?: any) {
    const { api } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const sharedConfig = await api.fillBalance(config)
    let signedConfig = await this.#signTransfer({ ...sharedConfig }, nep5ScriptBuilder)

    if (this._hasTransactionMoreThanMaxSize(signedConfig)) {
      signedConfig = await this.#signTransfer(this._getRequiredTransactionFeeConfig(sharedConfig), nep5ScriptBuilder)
    }

    signedConfig = await api.sendTx(signedConfig)

    return signedConfig.response.txid
  }

  async _generateSigningCallback(
    account: TBSAccount<TBSNeoLegacyName>
  ): Promise<{ neonJsAccount: any; signingCallback: TSigningCallback }> {
    const { wallet, api } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const neonJsAccount = new wallet.Account(account.key)

    if (account.isHardwareWallet) {
      if (!this.hardwareWalletService.getTransport) {
        throw new BSError('You must provide a getTransport function to use hardware wallet', 'GET_TRANSPORT_NOT_FOUND')
      }

      if (!account.bipPath) {
        throw new BSError('Account must have BIP path to use hardware wallet', 'BIP_PATH_NOT_FOUND')
      }

      const hardwareWalletTransport = await this.hardwareWalletService.getTransport(account)

      return {
        neonJsAccount,
        signingCallback: this.hardwareWalletService.getSigningCallback(hardwareWalletTransport, account),
      }
    }

    return {
      neonJsAccount,
      signingCallback: api.signWithPrivateKey(neonJsAccount.privateKey),
    }
  }

  setNetwork(network: TBSNetwork<TBSNeoLegacyNetworkId>) {
    const networkUrls = BSNeoLegacyConstants.RPC_LIST_BY_NETWORK_ID[network.id] || []
    const isValidNetwork = BSUtilsHelper.validateNetwork(network, this.availableNetworks, networkUrls)

    if (!isValidNetwork) {
      throw new BSError(`Network with id ${network.id} is not available for ${this.name}`, 'INVALID_NETWORK')
    }

    this.network = network
    this.networkUrls = networkUrls

    this.tokenService = new TokenServiceNeoLegacy(this)
    this.explorerService = new NeoTubeESNeoLegacy(this)
    this.blockchainDataService = new DoraBDSNeoLegacy(this)
    this.exchangeDataService = new DefiLlamaEDSNeoLegacy(this)
    this.claimService = new ClaimServiceNeoLegacy()
    this.fullTransactionsDataService = new DoraFullTransactionsDataServiceNeoLegacy(this)
  }

  // This method is done manually because we need to ensure that the request is aborted after timeout
  async pingNetwork(url: string): Promise<TPingNetworkResponse> {
    const abortController = new AbortController()

    const timeout = setTimeout(() => {
      abortController.abort()
    }, 5000)

    const timeStart = Date.now()

    const response = await axios.post(
      url,
      {
        jsonrpc: '2.0',
        method: 'getblockcount',
        params: [],
        id: 1234,
      },
      { timeout: 5000, signal: abortController.signal }
    )

    const latency = Date.now() - timeStart

    clearTimeout(timeout)

    return { latency, url, height: response.data.result }
  }

  validateAddress(address: string): boolean {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    return wallet.isAddress(address)
  }

  validateEncrypted(key: string): boolean {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    return wallet.isNEP2(key)
  }

  validateKey(key: string): boolean {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    return wallet.isWIF(key) || wallet.isPrivateKey(key)
  }

  async generateAccountFromMnemonic(mnemonic: string[] | string, index: number): Promise<TBSAccount<TBSNeoLegacyName>> {
    const bipPath = BSKeychainHelper.getBipPath(this.bipDerivationPath, index)
    const key = BSKeychainHelper.generateNeoPrivateKeyFromMnemonic(mnemonic, bipPath)
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const { address, WIF } = new wallet.Account(key)

    return { address, key: WIF, type: 'wif', bipPath, blockchain: this.name }
  }

  async generateAccountFromKey(key: string): Promise<TBSAccount<TBSNeoLegacyName>> {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const type = wallet.isWIF(key) ? 'wif' : wallet.isPrivateKey(key) ? 'privateKey' : undefined

    if (!type) throw new BSError('Invalid key', 'INVALID_KEY')

    const { address } = new wallet.Account(key)

    return { address, key, type, blockchain: this.name }
  }

  async generateAccountFromPublicKey(publicKey: string): Promise<TBSAccount<TBSNeoLegacyName>> {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    if (!wallet.isPublicKey(publicKey)) throw new BSError('Invalid public key', 'INVALID_PUBLIC_KEY')

    const account = new wallet.Account(publicKey)

    return {
      address: account.address,
      key: account.publicKey,
      type: 'publicKey',
      blockchain: this.name,
    }
  }

  async decrypt(encryptedKey: string, password: string): Promise<TBSAccount<TBSNeoLegacyName>> {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const key = await wallet.decrypt(encryptedKey, password)

    return await this.generateAccountFromKey(key)
  }

  encrypt(key: string, password: string): Promise<string> {
    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

    return wallet.encrypt(key, password)
  }

  async transfer({
    senderAccount,
    intents,
    memo,
  }: TTransferParams<TBSNeoLegacyName>): Promise<TTransactionDefault<TBSNeoLegacyName>[]> {
    // This blockchain has no memo support, sending without it could cause loss of funds when the receiver requires it
    if (memo) throw new BSError(`${this.name} does not support memo`, 'MEMO_NOT_SUPPORTED')

    const { neonJsAccount, signingCallback } = await this._generateSigningCallback(senderAccount)
    const { api, sc, u, wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()
    const apiProvider = new api.neoCli.instance(this.network.url)
    const nativeIntents: ReturnType<typeof api.makeIntent> = []
    const nep5ScriptBuilder = new sc.ScriptBuilder()

    for (const intent of intents) {
      const normalizeTokenHash = this.tokenService.normalizeHash(intent.token.hash)
      const nativeAsset = this.nativeTokens.find(token => this.tokenService.predicateByHash(normalizeTokenHash, token))

      if (nativeAsset) {
        nativeIntents.push(...api.makeIntent({ [nativeAsset.symbol]: Number(intent.amount) }, intent.receiverAddress))

        continue
      }

      nep5ScriptBuilder.emitAppCall(normalizeTokenHash, 'transfer', [
        u.reverseHex(wallet.getScriptHashFromAddress(neonJsAccount.address)),
        u.reverseHex(wallet.getScriptHashFromAddress(intent.receiverAddress)),
        sc.ContractParam.integer(new BSBigUnitAmount(intent.amount, intent.token.decimals).toString()),
      ])
    }

    const txId = await this._sendTransfer(
      {
        account: neonJsAccount,
        api: apiProvider,
        url: this.network.url,
        intents: nativeIntents.length > 0 ? nativeIntents : undefined,
        signingFunction: signingCallback,
      },
      nep5ScriptBuilder
    )

    const { address } = senderAccount
    const addressUrl = this.explorerService.buildAddressUrl(address)

    return [
      {
        blockchain: this.name,
        isPending: true,
        relatedAddress: address,
        txId,
        txIdUrl: this.explorerService.buildTransactionUrl(txId),
        date: new Date().toJSON(),
        view: 'default',
        events: intents.map(({ amount, receiverAddress, token }) => ({
          eventType: 'token',
          amount,
          methodName: 'transfer',
          from: address,
          fromUrl: addressUrl,
          to: receiverAddress,
          toUrl: this.explorerService.buildAddressUrl(receiverAddress),
          tokenUrl: this.explorerService.buildContractUrl(token.hash),
          token,
        })),
      },
    ]
  }
}
