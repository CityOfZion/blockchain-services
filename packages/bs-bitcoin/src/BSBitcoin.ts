import {
  BSError,
  BSKeychainHelper,
  BSUtilsHelper,
  type IExchangeDataService,
  type IExplorerService,
  type INftDataService,
  type ITokenService,
  type TBSAccount,
  type TBSNetwork,
  type THardwareWalletServiceGetTransport,
  type TPingNetworkResponse,
  type TTransferParams,
  type TTransferIntent,
  type TTransactionUtxo,
  BSBigHumanAmount,
  BSBigUnitAmount,
  BSBigNumber,
} from '@cityofzion/blockchain-service'
import { TatumBDSBitcoin } from './services/blockchain-data/TatumBDSBitcoin'
import { DefiLlamaMoralisEDSBitcoin } from './services/exchange-data/DefiLlamaMoralisEDSBitcoin'
import { MempoolESBitcoin } from './services/explorer/MempoolESBitcoin'
import { HardwareWalletServiceBitcoin } from './services/hardware-wallet/HardwareWalletServiceBitcoin'
import { XverseNDSBitcoin } from './services/nft-data/XverseNDSBitcoin'
import { BSBitcoinConstants } from './constants/BSBitcoinConstants'
import { TokenServiceBitcoin } from './services/token/TokenServiceBitcoin'
import { WalletConnectServiceBitcoin } from './services/wallet-connect/WalletConnectServiceBitcoin'
import type {
  IBSBitcoin,
  TBSBitcoinName,
  TBSBitcoinNetworkId,
  TBnsNameResponse,
  TBnsZonefileResponse,
  TGetTransferDataParams,
  TSignTransactionParams,
  TTatumBroadcastResponse,
  TTatumFeesResponse,
  TTatumUtxo,
  TTatumUtxosResponse,
} from './types'
import { BSBitcoinBnsHelper } from './helpers/BSBitcoinBnsHelper'
import { BSBitcoinTatumHelper } from './helpers/BSBitcoinTatumHelper'
import { BSBitcoinBIP32SingletonHelper } from './helpers/BSBitcoinBIP32SingletonHelper'
import { BSBitcoinECPairSingletonHelper } from './helpers/BSBitcoinECPairSingletonHelper'
import { AxiosInstance, AxiosRequestConfig } from 'axios'
import * as bitcoinjs from 'bitcoinjs-lib'
import type { ECPairInterface } from 'ecpair'
import * as bip39 from 'bip39'
import * as bip38 from 'bip38'
import * as wif from 'wif'
import * as secp256k1 from '@bitcoinerlab/secp256k1'
import { c32addressDecode } from 'c32check'

export class BSBitcoin implements IBSBitcoin {
  readonly #bnsApi = BSBitcoinBnsHelper.getApi()

  readonly name = 'bitcoin'
  readonly nativeTokens = [BSBitcoinConstants.NATIVE_TOKEN]
  readonly tokens = this.nativeTokens
  readonly feeToken = BSBitcoinConstants.NATIVE_TOKEN
  readonly defaultNetwork: TBSNetwork<TBSBitcoinNetworkId>
  readonly availableNetworks: TBSNetwork<TBSBitcoinNetworkId>[]
  readonly isCustomNetworkSupported = false
  readonly isMultiTransferSupported = true

  #tatumApi!: AxiosInstance

  _bitcoinjsNetwork!: bitcoinjs.Network
  bipDerivationPath!: string
  network!: TBSNetwork<TBSBitcoinNetworkId>
  networkUrls!: string[]
  blockchainDataService!: TatumBDSBitcoin
  walletConnectService!: WalletConnectServiceBitcoin
  hardwareWalletService: HardwareWalletServiceBitcoin
  tokenService: ITokenService = new TokenServiceBitcoin(this)
  explorerService: IExplorerService = new MempoolESBitcoin(this)
  exchangeDataService: IExchangeDataService = new DefiLlamaMoralisEDSBitcoin(this)
  nftDataService: INftDataService = new XverseNDSBitcoin(this)

  constructor(
    network?: TBSNetwork<TBSBitcoinNetworkId>,
    getTransport?: THardwareWalletServiceGetTransport<TBSBitcoinName>
  ) {
    bitcoinjs.initEccLib(secp256k1)

    this.hardwareWalletService = new HardwareWalletServiceBitcoin(this, getTransport)

    if (!network) network = BSBitcoinConstants.MAINNET_NETWORK

    this.defaultNetwork = network
    this.availableNetworks = [network]

    this.setNetwork(network)
  }

  // P2WPKH (SegWit): starts with bc1 (mainnet) or tb1 (testnet)
  _isP2WPKHAddress(address: string) {
    const lowercaseAddress = address.toLowerCase()

    return lowercaseAddress.startsWith('bc1') || lowercaseAddress.startsWith('tb1')
  }

  // P2PKH (legacy): starts with 1 (mainnet) or m/n (testnet)
  _isP2PKHAddress(address: string) {
    const lowercaseAddress = address.toLowerCase()

    return lowercaseAddress.startsWith('1') || lowercaseAddress.startsWith('m') || lowercaseAddress.startsWith('n')
  }

  // P2SH: starts with 3 (mainnet) or 2 (testnet)
  _isP2SHAddress(address: string) {
    return address.startsWith('3') || address.startsWith('2')
  }

  _getKeyPair(key: string): ECPairInterface {
    const ecpair = BSBitcoinECPairSingletonHelper.getInstance()

    return ecpair.fromWIF(key, this._bitcoinjsNetwork)
  }

  async _getBlockHeight(config?: AxiosRequestConfig): Promise<number> {
    const { data } = await this.#tatumApi.get<number>('/v4/data/blockchains/block/current', config)

    return data
  }

  async _getTransport(account: TBSAccount<TBSBitcoinName>) {
    if (!this.hardwareWalletService.getTransport) {
      throw new BSError('You must provide getTransport function to use hardware wallet', 'GET_TRANSPORT_NOT_FOUND')
    }

    if (!account.bipPath) {
      throw new BSError('Account must have BIP path to use hardware wallet', 'BIP_PATH_NOT_FOUND')
    }

    return await this.hardwareWalletService.getTransport(account)
  }

  async _signTransaction({ psbt, account, signInputs }: TSignTransactionParams) {
    if (account.isHardwareWallet) {
      const transport = await this._getTransport(account)

      await this.hardwareWalletService.signTransaction({ psbt, account, transport, signInputs })

      return
    }

    const keyPair = this._getKeyPair(account.key)
    const defaultSighashTypes = [bitcoinjs.Transaction.SIGHASH_ALL]

    if (signInputs && signInputs.length > 0) {
      for (const { index, address, sighashTypes } of signInputs) {
        if (typeof index !== 'number' || isNaN(index) || index < 0) {
          throw new BSError('Invalid index', 'INVALID_INDEX')
        }

        if (!address) {
          throw new BSError('Address not found', 'ADDRESS_NOT_FOUND')
        }

        await psbt.signInputAsync(index, keyPair, sighashTypes || defaultSighashTypes)
      }

      return
    }

    await psbt.signAllInputsAsync(keyPair, defaultSighashTypes)
  }

  async _broadcastTransaction(transactionHex: string): Promise<string> {
    const { data } = await this.#tatumApi.post<TTatumBroadcastResponse>('/v3/bitcoin/broadcast', {
      txData: transactionHex,
    })

    const transactionId = data?.txId

    if (!transactionId) {
      throw new BSError('Transaction failed', 'TRANSACTION_FAILED')
    }

    return transactionId
  }

  async #getBnsZonefileAddress(domain: string): Promise<string | undefined> {
    try {
      const { data } = await this.#bnsApi.get<TBnsZonefileResponse>(`/zonefile/${encodeURIComponent(domain)}/raw`)
      const { zonefile } = data

      if (!zonefile) return

      const paymentAddresses = (zonefile.addresses || [])
        .filter(({ type }) => type === 'payment')
        .map(({ address }) => address)

      return [zonefile.btc, ...paymentAddresses].find(
        (address): address is string => !!address && this.validateAddress(address)
      )
    } catch {
      return
    }
  }

  #getInputSize(address: string) {
    if (this._isP2WPKHAddress(address)) {
      return BSBitcoinConstants.P2WPKH_INPUT_SIZE
    }

    if (this._isP2PKHAddress(address)) {
      return BSBitcoinConstants.P2PKH_INPUT_SIZE
    }

    if (this._isP2SHAddress(address)) {
      return BSBitcoinConstants.P2SH_INPUT_SIZE
    }

    throw new BSError('Invalid address', 'INVALID_ADDRESS')
  }

  #getOutputSize(address: string) {
    if (this._isP2WPKHAddress(address)) {
      return BSBitcoinConstants.P2WPKH_OUTPUT_SIZE
    }

    if (this._isP2PKHAddress(address)) {
      return BSBitcoinConstants.P2PKH_OUTPUT_SIZE
    }

    if (this._isP2SHAddress(address)) {
      return BSBitcoinConstants.P2SH_OUTPUT_SIZE
    }

    throw new BSError('Invalid address', 'INVALID_ADDRESS')
  }

  #getMemoOutputSize(memo: string) {
    const dataSize = new TextEncoder().encode(memo).length

    // OP_RETURN + push opcode (OP_PUSHDATA1 + length byte when data is bigger than 75 bytes)
    const scriptSize = 1 + (dataSize > 75 ? 2 : 1) + dataSize

    // Value (8 bytes) + script length (1 byte) + script
    return 8 + 1 + scriptSize
  }

  #getEstimatedSize(address: string, intents: TTransferIntent[], inputsQuantity: number, memo?: string) {
    const inputSize = this.#getInputSize(address)
    const inputsSizeBn = new BSBigNumber(inputSize).multipliedBy(inputsQuantity)

    // Payments and change
    let outputsSizeBn = intents.reduce(
      (accumulator, intent) => accumulator.plus(this.#getOutputSize(intent.receiverAddress)),
      new BSBigNumber(this.#getOutputSize(address))
    )

    if (memo) {
      outputsSizeBn = outputsSizeBn.plus(this.#getMemoOutputSize(memo))
    }

    return inputsSizeBn.plus(outputsSizeBn).plus(BSBitcoinConstants.OVERHEAD_SIZE)
  }

  async #getTransferData({ senderAccount, intents, memo, shouldValidate = true }: TGetTransferDataParams) {
    if (intents.some(({ token }) => !this.tokenService.predicate(token, BSBitcoinConstants.NATIVE_TOKEN))) {
      throw new BSError("BRC-20 tokens aren't supported yet", 'BRC20_NOT_SUPPORTED')
    }

    if (memo && !this.validateMemo(memo)) {
      throw new BSError(`Memo must be at most ${BSBitcoinConstants.MEMO_MAX_BYTES} bytes`, 'INVALID_MEMO')
    }

    const { address } = senderAccount

    const [utxoResponse, feeResponse] = await Promise.all([
      // Get the most out of UTXOs
      this.#tatumApi.get<TTatumUtxosResponse>('/v4/data/utxos', { params: { address, totalValue: 1000_0000_0000 } }),
      this.#tatumApi.get<TTatumFeesResponse>(`/v3/blockchain/fee/${BSBitcoinConstants.NATIVE_TOKEN.symbol}`),
    ])

    if (utxoResponse.data.length === 0) {
      throw new BSError('No UTXO available', 'NO_UTXO_AVAILABLE')
    }

    const sortedUtxos = utxoResponse.data.sort((a, b) => a.value - b.value)

    const selectedUtxos: TTatumUtxo[] = []
    let utxosAmountBn = new BSBigHumanAmount(0, BSBitcoinConstants.NATIVE_TOKEN.decimals)
    let feeBn: BSBigHumanAmount | undefined

    let amountBn = intents.reduce(
      (accumulator, intent) => accumulator.plus(intent.amount),
      new BSBigHumanAmount(0, BSBitcoinConstants.NATIVE_TOKEN.decimals)
    )

    for (const utxo of sortedUtxos) {
      selectedUtxos.push(utxo)

      utxosAmountBn = utxosAmountBn.plus(utxo.value)

      const estimatedSizeBn = this.#getEstimatedSize(address, intents, selectedUtxos.length, memo)

      feeBn = new BSBigUnitAmount(
        estimatedSizeBn.multipliedBy(feeResponse.data.medium).integerValue(BSBigNumber.ROUND_CEIL),
        BSBitcoinConstants.NATIVE_TOKEN.decimals
      ).toHuman()

      if (utxosAmountBn.isGreaterThanOrEqualTo(shouldValidate ? amountBn.plus(feeBn) : amountBn)) {
        break
      }
    }

    if (!feeBn) {
      throw new BSError("Fee can't be calculated", 'FEE_CALCULATION_FAILED')
    }

    if (selectedUtxos.length === 0) {
      throw new BSError('No UTXOs to pay the transaction', 'NO_UTXO_PAY_TRANSACTION')
    }

    if (utxosAmountBn.minus(amountBn).isLessThan(0)) {
      throw new BSError('Insufficient funds', 'INSUFFICIENT_FUNDS')
    }

    amountBn = amountBn.plus(feeBn)

    let changeBn = utxosAmountBn.minus(amountBn)

    if (shouldValidate) {
      if (changeBn.isLessThan(0)) {
        throw new BSError('Insufficient funds', 'INSUFFICIENT_FUNDS')
      }

      if (amountBn.isLessThan(BSBitcoinConstants.AMOUNT_DUST_LIMIT_BN)) {
        throw new BSError('Amount is lower than the dust', 'DUST_ERROR')
      }
    }

    // Reset the change
    if (changeBn.isLessThan(BSBitcoinConstants.AMOUNT_DUST_LIMIT_BN)) {
      changeBn = new BSBigHumanAmount(0, BSBitcoinConstants.NATIVE_TOKEN.decimals)
    }

    return {
      selectedUtxos,
      feeBn,
      changeBn,
    }
  }

  setNetwork(network: TBSNetwork<TBSBitcoinNetworkId>) {
    const isMainnetNetwork = network.type === 'mainnet'

    if (!isMainnetNetwork && network.type !== 'testnet') {
      throw new BSError('Only mainnet and testnet are supported', 'INVALID_NETWORK')
    }

    const networkUrl = BSBitcoinConstants.API_URLS_BY_NETWORK_ID[network.id]
    const networkUrls = networkUrl ? [networkUrl] : []
    const isValidNetwork = BSUtilsHelper.validateNetwork(network, this.availableNetworks, networkUrls)

    if (!isValidNetwork) {
      throw new BSError("Network isn't compatible with current network", 'NETWORK_NOT_COMPATIBLE')
    }

    this.network = network
    this.networkUrls = networkUrls
    this.#tatumApi = BSBitcoinTatumHelper.getApi(this.network)
    this.bipDerivationPath = BSBitcoinConstants.BIP_DERIVATION_PATHS_BY_NETWORK_ID[this.network.id]
    this._bitcoinjsNetwork = isMainnetNetwork ? bitcoinjs.networks.bitcoin : bitcoinjs.networks.testnet
    this.blockchainDataService = new TatumBDSBitcoin(this)
    this.walletConnectService = new WalletConnectServiceBitcoin(this)
  }

  async pingNetwork(): Promise<TPingNetworkResponse> {
    const abortController = new AbortController()
    const timeout = 5000

    const timeoutId = setTimeout(() => {
      abortController.abort()
    }, timeout)

    const timeStart = Date.now()

    const height = await this._getBlockHeight({
      timeout,
      signal: abortController.signal,
    })

    const latency = Date.now() - timeStart

    clearTimeout(timeoutId)

    return { url: this.network.url, height, latency }
  }

  validateAddress(address: string): boolean {
    try {
      bitcoinjs.address.toOutputScript(address, this._bitcoinjsNetwork)

      return true
    } catch {
      return false
    }
  }

  validateKey(key: string): boolean {
    try {
      this._getKeyPair(key)

      return true
    } catch {
      /* empty */
    }

    try {
      const buffer = Buffer.from(key, 'hex')

      if (buffer.length !== 32) return false

      const ecpair = BSBitcoinECPairSingletonHelper.getInstance()

      ecpair.fromPrivateKey(buffer, { network: this._bitcoinjsNetwork })

      return true
    } catch {
      /* empty */
    }

    return false
  }

  validateEncrypted(encryptedKey: string): boolean {
    try {
      if (!encryptedKey.startsWith('6P') || encryptedKey.length !== 58) return false

      const decoded = BSKeychainHelper.decodeBase58Check(encryptedKey)

      if (decoded.length !== 39) return false

      const prefix = decoded.readUInt16BE(0)

      return prefix === 0x0142 || prefix === 0x0143
    } catch {
      return false
    }
  }

  validateMemo(memo: string): boolean {
    return new TextEncoder().encode(memo).length <= BSBitcoinConstants.MEMO_MAX_BYTES
  }

  validateNameServiceDomainFormat(domainName: string): boolean {
    return domainName.endsWith('.btc')
  }

  async generateAccountFromMnemonic(mnemonic: string[] | string, index: number): Promise<TBSAccount<TBSBitcoinName>> {
    if (!BSKeychainHelper.isValidMnemonic(mnemonic)) {
      throw new BSError('Invalid mnemonic', 'INVALID_MNEMONIC')
    }

    const mnemonicText = BSKeychainHelper.normalizeMnemonic(mnemonic)
    const seed = bip39.mnemonicToSeedSync(mnemonicText)
    const bip32 = BSBitcoinBIP32SingletonHelper.getInstance()
    const root = bip32.fromSeed(seed, this._bitcoinjsNetwork)
    const bipPath = BSKeychainHelper.getBipPath(this.bipDerivationPath, index)
    const derivedPath = root.derivePath(bipPath)
    const key = derivedPath.toWIF()
    const keyPair = this._getKeyPair(key)
    const { address } = bitcoinjs.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this._bitcoinjsNetwork })

    if (!address) {
      throw new BSError("Address can't be found", 'ADDRESS_NOT_FOUND')
    }

    return {
      address,
      key,
      type: 'wif',
      bipPath,
      blockchain: this.name,
    }
  }

  async generateAccountFromPublicKey(publicKey: string): Promise<TBSAccount<TBSBitcoinName>> {
    if (!this.validateAddress(publicKey)) {
      throw new BSError('Invalid public key', 'INVALID_PUBLIC_KEY')
    }

    return {
      address: publicKey,
      key: publicKey,
      type: 'publicKey',
      blockchain: this.name,
    }
  }

  async generateAccountFromKey(key: string): Promise<TBSAccount<TBSBitcoinName>> {
    const keyPair = this._getKeyPair(key)

    // Generate P2WPKH address
    const { address } = bitcoinjs.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this._bitcoinjsNetwork })

    if (!address) {
      throw new BSError("Address can't be found", 'ADDRESS_NOT_FOUND')
    }

    return { address, key, type: 'wif', blockchain: this.name }
  }

  async decrypt(encryptedKey: string, password: string): Promise<TBSAccount<TBSBitcoinName>> {
    const decryptedKey = bip38.decrypt(encryptedKey, password)
    const ecpair = BSBitcoinECPairSingletonHelper.getInstance()

    const keyPair = ecpair.fromPrivateKey(decryptedKey.privateKey, {
      compressed: decryptedKey.compressed,
      network: this._bitcoinjsNetwork,
    })

    const key = keyPair.toWIF()

    return await this.generateAccountFromKey(key)
  }

  async encrypt(key: string, password: string) {
    const decoded = wif.decode(key)
    const buffer = Buffer.from(decoded.privateKey)

    return bip38.encrypt(buffer, decoded.compressed, password)
  }

  async calculateTransferFee(params: TTransferParams<TBSBitcoinName>) {
    const { feeBn } = await this.#getTransferData({ ...params, shouldValidate: false })

    return feeBn.toFormatted()
  }

  async resolveNameServiceDomain(domain: string) {
    if (this.network.type !== 'mainnet') {
      throw new BSError('Only Mainnet is supported', 'INVALID_NETWORK')
    }

    if (!this.validateNameServiceDomainFormat(domain)) {
      throw new BSError('Invalid domain', 'INVALID_DOMAIN')
    }

    let response: TBnsNameResponse

    try {
      const { data } = await this.#bnsApi.get<TBnsNameResponse>(`/names/${encodeURIComponent(domain)}`)

      response = data
    } catch (error) {
      throw new BSError('Domain not found', 'DOMAIN_NOT_FOUND', error)
    }

    const { status, data } = response

    if (status !== 'active' || data.revoked || !data.is_valid) {
      throw new BSError("Domain isn't active", 'INACTIVE_DOMAIN')
    }

    const zonefileAddress = await this.#getBnsZonefileAddress(domain)

    if (zonefileAddress) return zonefileAddress

    const [version, hash160] = c32addressDecode(data.owner)

    if (version !== 22) {
      throw new BSError("Domain isn't from Mainnet", 'INVALID_DOMAIN')
    }

    const { address } = bitcoinjs.payments.p2wpkh({
      hash: Buffer.from(hash160, 'hex'),
      network: this._bitcoinjsNetwork,
    })

    if (!address) {
      throw new BSError("Address can't be found", 'ADDRESS_NOT_FOUND')
    }

    return address
  }

  async transfer(params: TTransferParams<TBSBitcoinName>): Promise<TTransactionUtxo<TBSBitcoinName>[]> {
    const { selectedUtxos, feeBn, changeBn } = await this.#getTransferData(params)
    const { senderAccount, intents, memo } = params
    const { address, isHardwareWallet } = senderAccount
    const psbt = new bitcoinjs.Psbt({ network: this._bitcoinjsNetwork })
    const isP2PKHAddress = this._isP2PKHAddress(address)
    const isP2SHAddress = this._isP2SHAddress(address)
    const keyPair: ECPairInterface | undefined = isP2SHAddress ? this._getKeyPair(senderAccount.key) : undefined

    let redeemScript: Uint8Array<ArrayBufferLike> | undefined

    if (keyPair) {
      redeemScript = bitcoinjs.payments.p2wpkh({
        pubkey: keyPair.publicKey,
        network: this._bitcoinjsNetwork,
      }).output
    }

    for (const selectedUtxo of selectedUtxos) {
      const { txHash, index, value } = selectedUtxo
      const { hex } = await this.blockchainDataService.getTransaction(txHash)
      const transaction = bitcoinjs.Transaction.fromHex(hex)
      const output = transaction.outs[index]
      const valueBigInt = new BSBigHumanAmount(value, BSBitcoinConstants.NATIVE_TOKEN.decimals).toUnit().toBigInt()

      const input: Parameters<bitcoinjs.Psbt['addInput']>[0] = {
        hash: txHash,
        index,
        witnessUtxo: { script: output.script, value: valueBigInt },
      }

      if (redeemScript) input.redeemScript = redeemScript
      if (isP2PKHAddress || isHardwareWallet) input.nonWitnessUtxo = Buffer.from(hex, 'hex')

      psbt.addInput(input)
    }

    for (const intent of intents) {
      const valueBigInt = new BSBigHumanAmount(intent.amount, BSBitcoinConstants.NATIVE_TOKEN.decimals)
        .toUnit()
        .toBigInt()

      psbt.addOutput({ address: intent.receiverAddress, value: valueBigInt })
    }

    if (memo) {
      const { output } = bitcoinjs.payments.embed({ data: [new TextEncoder().encode(memo)] })

      if (output) {
        psbt.addOutput({ script: output, value: 0n })
      }
    }

    const hasChange = changeBn.isGreaterThan(0)

    if (hasChange) {
      psbt.addOutput({ address, value: changeBn.toUnit().toBigInt() })
    }

    await this._signTransaction({ psbt, account: senderAccount })

    const ecpair = BSBitcoinECPairSingletonHelper.getInstance()

    const areSignaturesValid = psbt.validateSignaturesOfAllInputs(
      (publicKey: Uint8Array, messageHash: Uint8Array, signature: Uint8Array) => {
        return ecpair.fromPublicKey(publicKey).verify(messageHash, signature)
      }
    )

    if (!areSignaturesValid) {
      throw new BSError('Invalid signatures', 'INVALID_SIGNATURES')
    }

    psbt.finalizeAllInputs()

    const transaction = psbt.extractTransaction()
    const transactionHex = transaction.toHex()
    const transactionHash = transaction.getId()

    try {
      const transactionId = await this._broadcastTransaction(transactionHex)

      if (transactionHash !== transactionId) {
        throw new BSError('Invalid transaction hash', 'INVALID_TRANSACTION_HASH')
      }

      const addressUrl = this.explorerService.buildAddressUrl(address)
      let totalAmountBn = new BSBigHumanAmount(0, BSBitcoinConstants.NATIVE_TOKEN.decimals)

      const outputs = intents.map(({ amount, receiverAddress, token }) => {
        totalAmountBn = totalAmountBn.plus(amount)

        return {
          address: receiverAddress,
          addressUrl: this.explorerService.buildAddressUrl(receiverAddress),
          amount,
          token,
        }
      })

      if (memo) {
        outputs.push({
          address,
          addressUrl,
          amount: '0',
          token: BSBitcoinConstants.NATIVE_TOKEN,
        })
      }

      if (hasChange) {
        totalAmountBn = totalAmountBn.plus(changeBn)

        outputs.push({
          address,
          addressUrl,
          amount: changeBn.toFormatted(),
          token: BSBitcoinConstants.NATIVE_TOKEN,
        })
      }

      return [
        {
          isPending: true,
          relatedAddress: address,
          blockchain: this.name,
          txId: transactionHash,
          txIdUrl: this.explorerService.buildTransactionUrl(transactionHash),
          hex: transactionHex,
          date: new Date().toJSON(),
          networkFeeAmount: feeBn.toFormatted(),
          totalAmount: totalAmountBn.toFormatted(),
          memo,
          view: 'utxo',
          nfts: [],
          inputs: selectedUtxos.map(utxo => ({
            address,
            addressUrl,
            amount: new BSBigHumanAmount(utxo.value, BSBitcoinConstants.NATIVE_TOKEN.decimals).toFormatted(),
            token: BSBitcoinConstants.NATIVE_TOKEN,
          })),
          outputs,
        },
      ]
    } catch (error: any) {
      if (error instanceof BSError) {
        throw error
      }

      if (error?.response?.data?.cause === 'dust') {
        throw new BSError('Amount is lower than the dust', 'DUST_ERROR')
      }

      throw new BSError('Transaction failed', 'TRANSACTION_FAILED', error)
    }
  }
}
