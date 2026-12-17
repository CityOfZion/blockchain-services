import {
  BSKeychainHelper,
  BSUtilsHelper,
  generateAccountForBlockchainService,
  type IHardwareWalletService,
  type TBSAccount,
  type THardwareWalletServiceGetTransport,
  type THardwareWalletServiceEmitter,
  type TUntilIndexRecord,
} from '@cityofzion/blockchain-service'
import BitcoinLedgerApp from '@ledgerhq/hw-app-btc'
import type {
  IBSBitcoin,
  TBSBitcoinName,
  THardwareWalletServiceBitcoinGetTransactionHexParams,
  THardwareWalletServiceBitcoinSignMessageParams,
  THardwareWalletServiceBitcoinSignMessageResponse,
  THardwareWalletServiceBitcoinSignTransactionParams,
} from '../../types'
import EventEmitter from 'events'
import Transport from '@ledgerhq/hw-transport'
import type { Transaction } from '@ledgerhq/hw-app-btc/types'
import * as bitcoinjs from 'bitcoinjs-lib'
import * as bitcoinjsMessage from 'bitcoinjs-message'

export class HardwareWalletServiceBitcoin implements IHardwareWalletService<TBSBitcoinName> {
  readonly #service: IBSBitcoin
  readonly getTransport?: THardwareWalletServiceGetTransport<TBSBitcoinName>

  emitter: THardwareWalletServiceEmitter = new EventEmitter() as THardwareWalletServiceEmitter

  constructor(service: IBSBitcoin, getTransport?: THardwareWalletServiceGetTransport<TBSBitcoinName>) {
    this.#service = service
    this.getTransport = getTransport
  }

  #getApp(transport: Transport) {
    return new BitcoinLedgerApp({
      transport,
      currency: this.#service.network.type === 'mainnet' ? 'bitcoin' : 'bitcoin_testnet',
    })
  }

  async #getTransactionHex({
    hash,
    nonWitnessUtxo,
  }: THardwareWalletServiceBitcoinGetTransactionHexParams): Promise<string> {
    if (nonWitnessUtxo) {
      return Buffer.from(nonWitnessUtxo).toString('hex')
    } else {
      const transactionId = Buffer.from(hash).reverse().toString('hex')
      const transaction = await this.#service.blockchainDataService.getTransaction(transactionId)

      return transaction.hex
    }
  }

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSBitcoinName>> {
    const app = this.#getApp(transport)
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(bipPath)

    const { bitcoinAddress } = await BSUtilsHelper.retry(
      () => app.getWalletPublicKey(bipPathWithoutMasterKey, { format: 'bech32' }),
      {
        retries: 10,
        delay: 500,
        shouldRetry: (error: any) => ['TransportStatusError', 'LockedDeviceError'].includes(error?.name),
      }
    )

    return {
      address: bitcoinAddress,
      key: bitcoinAddress,
      type: 'publicKey',
      bipPath,
      isHardwareWallet: true,
      blockchain: this.#service.name,
    }
  }

  async getAccounts(
    transport: Transport,
    untilIndexByBlockchainService?: TUntilIndexRecord<TBSBitcoinName>
  ): Promise<TBSAccount<TBSBitcoinName>[]> {
    const accountsByBlockchainServices = await generateAccountForBlockchainService(
      [this.#service],
      (_service, index) => this.getAccount(transport, index),
      untilIndexByBlockchainService
    )

    return accountsByBlockchainServices.get(this.#service.name) || []
  }

  async signTransaction({
    psbt,
    account,
    transport,
    signInputs,
  }: THardwareWalletServiceBitcoinSignTransactionParams): Promise<void> {
    try {
      const app = this.#getApp(transport)
      const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(account.bipPath!)
      const psbtInputs = psbt.data.inputs
      const inputs: [Transaction, number, null, null][] = []
      let promises: Promise<void>[]

      if (signInputs && signInputs.length > 0) {
        promises = signInputs.map(async (input, index) => {
          const inputIndex = input.index
          const transactionInput = psbt.txInputs[inputIndex]
          const { nonWitnessUtxo } = psbtInputs[inputIndex]
          const transactionHex = await this.#getTransactionHex({ hash: transactionInput.hash, nonWitnessUtxo })
          const splitTransaction = app.splitTransaction(transactionHex, true)

          inputs.splice(index, 0, [splitTransaction, transactionInput.index, null, null])
        })
      } else {
        promises = psbtInputs.map(async (input, index) => {
          const transactionInput = psbt.txInputs[index]
          const { nonWitnessUtxo } = input
          const transactionHex = await this.#getTransactionHex({ hash: transactionInput.hash, nonWitnessUtxo })
          const splitTransaction = app.splitTransaction(transactionHex, true)

          inputs.splice(index, 0, [splitTransaction, transactionInput.index, null, null])
        })
      }

      await Promise.allSettled(promises)

      const transaction = bitcoinjs.Transaction.fromBuffer(psbt.data.globalMap.unsignedTx.toBuffer())
      const splitTransaction = app.splitTransaction(transaction.toHex(), true)
      const outputScriptHex = app.serializeTransactionOutputs(splitTransaction).toString('hex')

      this.emitter.emit('getSignatureStart')

      const signedTransactionHex = await app.createPaymentTransaction({
        inputs,
        associatedKeysets: new Array(inputs.length).fill(bipPathWithoutMasterKey),
        outputScriptHex,
        segwit: true,
        additionals: ['bech32'],
      })

      const signedTransaction = bitcoinjs.Transaction.fromHex(signedTransactionHex)

      inputs.forEach((_, index) => {
        const [signature, pubkey] = signedTransaction.ins[index].witness

        if (signature && pubkey) {
          psbt.updateInput(index, { partialSig: [{ pubkey, signature }] })
        }
      })

      this.emitter.emit('getSignatureEnd')
    } catch (error) {
      this.emitter.emit('getSignatureEnd')

      throw error
    }
  }

  async signMessage({
    message,
    account,
    transport,
  }: THardwareWalletServiceBitcoinSignMessageParams): Promise<THardwareWalletServiceBitcoinSignMessageResponse> {
    try {
      const app = this.#getApp(transport)
      const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(account.bipPath!)
      const messageBuffer = Buffer.from(message, BSUtilsHelper.isBase64(message) ? 'base64' : 'utf8')
      const messageHex = messageBuffer.toString('hex')

      this.emitter.emit('getSignatureStart')

      const { v, r, s } = await app.signMessage(bipPathWithoutMasterKey, messageHex)
      const { address } = account
      const isP2WPKHAddress = this.#service._isP2WPKHAddress(address)
      const messageHash = bitcoinjsMessage.magicHash(messageBuffer)

      const signature = Buffer.concat([
        Buffer.from([v + (isP2WPKHAddress ? 31 : 27)]),
        Buffer.from(r, 'hex'),
        Buffer.from(s, 'hex'),
      ])

      bitcoinjsMessage.verify(messageBuffer, address, signature, undefined, isP2WPKHAddress)

      this.emitter.emit('getSignatureEnd')

      return {
        signature: signature.toString('hex'),
        messageHash: messageHash.toString('hex'),
      }
    } catch (error) {
      this.emitter.emit('getSignatureEnd')

      throw error
    }
  }
}
