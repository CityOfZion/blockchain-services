import {
  BSAccountHelper,
  BSBigHumanAmount,
  BSBigUnitAmount,
  BSError,
  BSKeychainHelper,
  BSUtilsHelper,
  type IBlockchainDataService,
  type IExchangeDataService,
  type IExplorerService,
  type ITokenService,
  type TBSAccount,
  type TBSNetwork,
  type TBSToken,
  type TGetLedgerTransport,
  type TPingNetworkResponse,
  type TTransaction,
  type TTransactionDefault,
  type TTransferParams,
} from '@cityofzion/blockchain-service'
import type {
  IBSStellar,
  TBSStellarFriendBotResponse,
  TBSStellarName,
  TBSStellarNetworkId,
  TBSStellarSmartAccountOptions,
} from './types'
import { BSStellarConstants } from './constants/BSStellarConstants'
import * as stellarSDK from '@stellar/stellar-sdk'
import axios from 'axios'
import { TokenServiceStellar } from './services/token/TokenServiceStellar'
import { HorizonBDSStellar } from './services/blockchain-data/HorizonBDSStellar'
import { DefiLlamaRpcEDSStellar } from './services/exchange/DefiLlamaRpcEDSStellar'
import { StellarChainESStellar } from './services/explorer/StellarChainESStellar'
import { LedgerServiceStellar } from './services/ledger/LedgerServiceStellar'
import { WalletConnectServiceStellar } from './services/wallet-connect/WalletConnectServiceStellar'
import { TrustlineServiceStellar } from './services/trustline/TrustlineServiceStellar'
import { SmartAccountServiceStellar } from './services/smart-account/SmartAccountServiceStellar'

export class BSStellar implements IBSStellar {
  readonly name = 'stellar'
  readonly bipDerivationPath = BSStellarConstants.DEFAULT_BIP_DERIVATION_PATH
  readonly isMultiTransferSupported = true
  readonly isCustomNetworkSupported = false
  readonly amountToCreateAccount = '1'
  readonly nativeTokens = [BSStellarConstants.NATIVE_TOKEN]
  readonly tokens = this.nativeTokens
  readonly feeToken = BSStellarConstants.NATIVE_TOKEN
  readonly defaultNetwork = BSStellarConstants.MAINNET_NETWORK
  readonly availableNetworks = BSStellarConstants.ALL_NETWORKS

  _sorobanServer!: stellarSDK.rpc.Server
  _horizonServer!: stellarSDK.Horizon.Server

  network!: TBSNetwork<TBSStellarNetworkId>
  networkUrls!: string[]

  exchangeDataService!: IExchangeDataService
  blockchainDataService!: IBlockchainDataService<TBSStellarName>
  tokenService!: ITokenService
  explorerService!: IExplorerService
  ledgerService!: LedgerServiceStellar
  walletConnectService!: WalletConnectServiceStellar
  trustlineService!: TrustlineServiceStellar
  smartAccountService!: SmartAccountServiceStellar

  constructor(
    network?: TBSNetwork<TBSStellarNetworkId>,
    getLedgerTransport?: TGetLedgerTransport<TBSStellarName>,
    smartAccountOptions?: TBSStellarSmartAccountOptions
  ) {
    this.setNetwork(network || this.defaultNetwork)

    this.ledgerService = new LedgerServiceStellar(this, getLedgerTransport)
    this.smartAccountService = new SmartAccountServiceStellar(this, smartAccountOptions)
  }

  async _getFeeEstimate(length: number): Promise<BSBigUnitAmount> {
    const feeStats = await this._sorobanServer.getFeeStats()
    const feePerOperation = new BSBigUnitAmount(feeStats.sorobanInclusionFee.min, this.feeToken.decimals)

    return feePerOperation.multipliedBy(length)
  }

  async _ensureAccountOnChain(address: string): Promise<stellarSDK.Account> {
    try {
      return await this._sorobanServer.getAccount(address)
    } catch (error) {
      throw new BSError(
        `Address ${address} does not exist on the Stellar network. Please fund the account before sending tokens.`,
        'ADDRESS_NOT_FOUND',
        error
      )
    }
  }

  async _signTransaction(transaction: stellarSDK.Transaction, senderAccount: TBSAccount<TBSStellarName>) {
    // A passkey only signs auth entries: the envelope still needs a relayer, so the result would not be submittable
    if (senderAccount.type === 'smart') {
      throw new BSError('Smart accounts cannot sign transactions', 'METHOD_NOT_SUPPORTED')
    }

    if (senderAccount.type === 'hardware') {
      if (!this.ledgerService.getLedgerTransport) {
        throw new BSError(
          'You must provide getLedgerTransport function to use Ledger',
          'GET_LEDGER_TRANSPORT_NOT_FOUND'
        )
      }

      if (!senderAccount.bipPath) {
        throw new BSError('Account must have BIP path to use Ledger', 'BIP_PATH_NOT_FOUND')
      }

      const transport = await this.ledgerService.getLedgerTransport(senderAccount)

      return await this.ledgerService.signTransaction(transport, transaction, senderAccount)
    }

    const keypair = stellarSDK.Keypair.fromSecret(BSAccountHelper.getKey(senderAccount))

    transaction.sign(keypair)

    return transaction
  }

  _getTokenContract(tokenHash: string, tokenSymbol: string): string {
    if (stellarSDK.StrKey.isValidContract(tokenHash)) return tokenHash

    const asset = this.tokenService.isNativeToken(tokenHash)
      ? stellarSDK.Asset.native()
      : new stellarSDK.Asset(tokenSymbol, tokenHash)

    return asset.contractId(BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[this.network.id])
  }

  async #assertSenderTrustline(senderAccount: TBSAccount<TBSStellarName>, token: TBSToken) {
    if (this.tokenService.isNativeToken(token.hash)) return

    const hasTrustline = await this.trustlineService.hasTrustline({ address: senderAccount.address, token })

    if (!hasTrustline) {
      throw new BSError(
        `Sender account does not have a trustline for token ${token.symbol}. Please create a trustline before sending this token.`,
        'TRUSTLINE_NOT_FOUND'
      )
    }
  }

  // Classic payments can't move funds from or to a contract, so these transfers call the token contract instead
  #isContractTransfer({ senderAccount, intents }: TTransferParams<TBSStellarName>) {
    return (
      senderAccount.type === 'smart' ||
      intents.some(({ receiverAddress }) => stellarSDK.StrKey.isValidContract(receiverAddress))
    )
  }

  async #buildContractTransferTransaction({ intents, senderAccount, memo }: TTransferParams<TBSStellarName>) {
    // A Soroban transaction carries a single contract call
    if (intents.length !== 1) {
      throw new BSError(
        'Transfers from smart accounts or to contract addresses only support one transfer per transaction',
        'MULTI_TRANSFER_NOT_SUPPORTED'
      )
    }

    // Soroban transactions can't carry a memo, and the relayer only receives the host function and its auth
    if (memo) {
      throw new BSError(
        'Memo is not supported for transfers from smart accounts or to contract addresses',
        'MEMO_NOT_SUPPORTED'
      )
    }

    const [{ receiverAddress, token, amount }] = intents
    const isSmartAccount = senderAccount.type === 'smart'

    // A contract can't be a transaction source: the relayer supplies the real source and fee, and discards this envelope.
    // Contracts also hold token balances directly, so only classic senders need a trustline.
    let sourceAccount: stellarSDK.Account
    let fee: string

    if (isSmartAccount) {
      sourceAccount = new stellarSDK.Account(stellarSDK.contract.NULL_ACCOUNT, '0')
      fee = stellarSDK.BASE_FEE
    } else {
      await this.#assertSenderTrustline(senderAccount, token)

      sourceAccount = await this._ensureAccountOnChain(senderAccount.address)

      const feeBn = await this._getFeeEstimate(1)
      fee = feeBn.toString()
    }

    const transaction = new stellarSDK.TransactionBuilder(sourceAccount, {
      fee,
      networkPassphrase: BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[this.network.id],
    })
      .addOperation(
        stellarSDK.Operation.invokeContractFunction({
          contract: this._getTokenContract(token.hash, token.symbol),
          function: 'transfer',
          args: [
            stellarSDK.nativeToScVal(senderAccount.address, { type: 'address' }),
            stellarSDK.nativeToScVal(receiverAddress, { type: 'address' }),
            stellarSDK.nativeToScVal(BigInt(new BSBigHumanAmount(amount, token.decimals).toUnit().toFixed()), {
              type: 'i128',
            }),
          ],
        })
      )
      .setTimeout(30)
      .build()

    // Smart account auth is simulated when it's signed, once the signer is known
    if (isSmartAccount) return transaction

    try {
      // Simulation adds the resource fee and footprint; the sender is the source, so its auth needs no extra signature
      return await this._sorobanServer.prepareTransaction(transaction)
    } catch (error) {
      throw new BSError('Failed to simulate the transfer to the contract address', 'SIMULATION_FAILED', error)
    }
  }

  async #buildTransferTransaction(params: TTransferParams<TBSStellarName>) {
    if (this.#isContractTransfer(params)) {
      return await this.#buildContractTransferTransaction(params)
    }

    const { intents, senderAccount, memo } = params
    const sourceAccount = await this._ensureAccountOnChain(senderAccount.address)
    const feeBn = await this._getFeeEstimate(intents.length)

    const transaction = new stellarSDK.TransactionBuilder(sourceAccount, {
      fee: feeBn.toString(),
      networkPassphrase: BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[this.network.id],
    })

    if (memo) {
      if (!this.validateMemo(memo)) {
        throw new BSError(`Memo must be at most ${BSStellarConstants.MEMO_TEXT_MAX_BYTES} bytes`, 'INVALID_MEMO')
      }

      transaction.addMemo(stellarSDK.Memo.text(memo))
    }

    for (const intent of intents) {
      let accountExists: boolean

      try {
        await this._ensureAccountOnChain(intent.receiverAddress)

        accountExists = true
      } catch {
        accountExists = false
      }

      const isNativeToken = this.tokenService.isNativeToken(intent.token.hash)

      if (!isNativeToken) {
        if (!accountExists) {
          throw new BSError(
            `Receiver account ${intent.receiverAddress} does not exist on the Stellar network. Please fund it with at least ${this.amountToCreateAccount} XLM before sending tokens.`,
            'RECEIVER_ACCOUNT_NOT_FOUND'
          )
        }

        await this.#assertSenderTrustline(senderAccount, intent.token)

        transaction.addOperation(
          stellarSDK.Operation.payment({
            destination: intent.receiverAddress,
            asset: new stellarSDK.Asset(intent.token.symbol, intent.token.hash),
            amount: intent.amount,
          })
        )

        continue
      }

      if (accountExists) {
        transaction.addOperation(
          stellarSDK.Operation.payment({
            destination: intent.receiverAddress,
            asset: stellarSDK.Asset.native(),
            amount: intent.amount,
          })
        )

        continue
      }

      if (new BSBigHumanAmount(intent.amount).isLessThan(this.amountToCreateAccount)) {
        throw new BSError(
          `Receiver account does not exist on the Stellar network. Send at least ${this.amountToCreateAccount} XLM to create an account.`,
          'INSUFFICIENT_FUNDS_TO_CREATE_ACCOUNT'
        )
      }

      transaction.addOperation(
        stellarSDK.Operation.createAccount({
          destination: intent.receiverAddress,
          source: senderAccount.address,
          startingBalance: intent.amount,
        })
      )
    }

    return transaction.setTimeout(30).build()
  }

  setNetwork(network: TBSNetwork<TBSStellarNetworkId>) {
    const networkUrls = BSStellarConstants.RPC_LIST_BY_NETWORK_ID[network.id] || []
    const isValidNetwork = BSUtilsHelper.validateNetwork(network, this.availableNetworks, networkUrls)

    if (!isValidNetwork) {
      throw new BSError(`Network with id ${network.id} is not available for ${this.name}`, 'INVALID_NETWORK')
    }

    this.network = network
    this.networkUrls = networkUrls

    this._sorobanServer = new stellarSDK.rpc.Server(this.network.url)
    this._horizonServer = new stellarSDK.Horizon.Server(BSStellarConstants.HORIZON_URL_BY_NETWORK_ID[network.id])

    this.tokenService = new TokenServiceStellar(this)
    this.blockchainDataService = new HorizonBDSStellar(this)
    this.exchangeDataService = new DefiLlamaRpcEDSStellar(this)
    this.explorerService = new StellarChainESStellar(this)
    this.walletConnectService = new WalletConnectServiceStellar(this)
    this.trustlineService = new TrustlineServiceStellar(this)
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
        id: timeStart,
        method: 'getLatestLedger',
      },
      { timeout: 5000, signal: abortController.signal }
    )

    const latency = Date.now() - timeStart

    clearTimeout(timeout)

    return {
      latency,
      url,
      height: response.data.result.sequence,
    }
  }

  async generateAccountFromMnemonic(mnemonic: string, index: number): Promise<TBSAccount<TBSStellarName>> {
    const bipPath = BSKeychainHelper.getBipPath(this.bipDerivationPath, index)
    const key = BSKeychainHelper.generateEd25519KeyFromMnemonic(mnemonic, bipPath)
    const keypair = stellarSDK.Keypair.fromRawEd25519Seed(key)

    return {
      address: keypair.publicKey(),
      key: keypair.secret(),
      type: 'privateKey',
      blockchain: this.name,
      bipPath,
    }
  }

  async generateAccountFromKey(key: string): Promise<TBSAccount<TBSStellarName>> {
    const keypair = stellarSDK.Keypair.fromSecret(key)

    return {
      address: keypair.publicKey(),
      key: keypair.secret(),
      type: 'privateKey',
      blockchain: this.name,
    }
  }

  validateAddress(address: string): boolean {
    return stellarSDK.StrKey.isValidEd25519PublicKey(address) || stellarSDK.StrKey.isValidContract(address)
  }

  validateKey(key: string): boolean {
    return stellarSDK.StrKey.isValidEd25519SecretSeed(key)
  }

  validateMemo(memo: string): boolean {
    return new TextEncoder().encode(memo).length <= BSStellarConstants.MEMO_TEXT_MAX_BYTES
  }

  async calculateTransferFee(params: TTransferParams<TBSStellarName>): Promise<string> {
    // The relayer pays smart account fees
    if (params.senderAccount.type === 'smart') return '0'

    // Contract calls also pay a resource fee, which only simulation knows
    if (this.#isContractTransfer(params)) {
      const transaction = await this.#buildContractTransferTransaction(params)

      return new BSBigUnitAmount(transaction.fee, this.feeToken.decimals).toHuman().toFormatted()
    }

    const feeBn = await this._getFeeEstimate(params.intents.length)

    return feeBn.toHuman().toFormatted()
  }

  async #sendTransaction(transaction: stellarSDK.Transaction): Promise<string> {
    const response = await this._sorobanServer.sendTransaction(transaction)

    if (BSStellarConstants.INVALID_TRANSACTION_STATUS.includes(response.status)) {
      throw new BSError(`Transaction failed: ${response.errorResult?.result}`, 'TRANSACTION_FAILED')
    }

    return response.hash
  }

  async transfer(params: TTransferParams<TBSStellarName>): Promise<TTransactionDefault<TBSStellarName>[]> {
    const { senderAccount } = params
    const isSmartAccount = senderAccount.type === 'smart'

    const transaction = await this.#buildTransferTransaction(params)

    try {
      await this._horizonServer.checkMemoRequired(transaction)
    } catch (error) {
      if (error instanceof stellarSDK.AccountRequiresMemoError) {
        throw new BSError(`Receiver account ${error.accountId} requires a memo`, 'MEMO_REQUIRED', error)
      }

      throw error
    }

    const txId = isSmartAccount
      ? await this.smartAccountService._sendTransaction(
          await this.smartAccountService._signAuthEntries(transaction, senderAccount)
        )
      : await this.#sendTransaction(await this._signTransaction(transaction, senderAccount))

    const { address } = senderAccount

    return [
      {
        txId,
        txIdUrl: this.explorerService.buildTransactionUrl(txId),
        blockchain: this.name,
        isPending: true,
        date: new Date().toJSON(),
        // The relayer pays smart account fees
        networkFeeAmount: isSmartAccount
          ? '0'
          : new BSBigUnitAmount(transaction.fee, this.feeToken.decimals).toHuman().toFormatted(),
        relatedAddress: address,
        memo: params.memo,
        view: 'default',
        events: params.intents.map(({ amount, receiverAddress, token }, index) => ({
          eventType: 'token',
          amount,
          methodName: transaction.operations[index].type,
          from: address,
          fromUrl: this.explorerService.buildAddressUrl(address),
          to: receiverAddress,
          toUrl: this.explorerService.buildAddressUrl(receiverAddress),
          tokenUrl: this.explorerService.buildContractUrl(token.hash),
          token,
        })),
      },
    ]
  }

  async faucet(address: string): Promise<TTransaction<TBSStellarName>> {
    const response = await axios.get<TBSStellarFriendBotResponse>('https://friendbot.stellar.org', {
      params: { addr: address },
    })

    if (response.status !== 200 || !response.data.successful) {
      throw new BSError(`Failed to fund account: ${response.statusText}`, 'FUNDING_FAILED')
    }

    const transaction = stellarSDK.TransactionBuilder.fromXdr(
      response.data.envelope_xdr,
      BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[this.network.id]
    )

    const operation = transaction.operations[0] as stellarSDK.Operation.Payment
    const from = operation.source
    const to = operation.destination
    const txId = response.data.hash

    return {
      blockchain: this.name,
      isPending: true,
      relatedAddress: address,
      txId,
      txIdUrl: this.explorerService.buildTransactionUrl(txId),
      date: new Date().toJSON(),
      view: 'default',
      networkFeeAmount: new BSBigUnitAmount(transaction.fee, this.feeToken.decimals).toHuman().toFormatted(),
      events: [
        {
          eventType: 'token',
          methodName: 'payment',
          from,
          fromUrl: from ? this.explorerService.buildAddressUrl(from) : undefined,
          to,
          toUrl: to ? this.explorerService.buildAddressUrl(to) : undefined,
          token: BSStellarConstants.NATIVE_TOKEN,
          amount: operation.amount,
          tokenUrl: this.explorerService.buildContractUrl(BSStellarConstants.NATIVE_TOKEN.hash),
        },
      ],
    }
  }
}
