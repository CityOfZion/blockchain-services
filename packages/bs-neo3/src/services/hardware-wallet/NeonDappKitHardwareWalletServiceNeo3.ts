import {
  BSError,
  generateAccountForBlockchainService,
  BSKeychainHelper,
  type TBSAccount,
  type THardwareWalletServiceGetTransport,
  type IHardwareWalletService,
  type THardwareWalletServiceEmitter,
  type TUntilIndexRecord,
} from '@cityofzion/blockchain-service'
import Transport from '@ledgerhq/hw-transport'
import EventEmitter from 'events'
import {
  ENeonDappKitHardwareWalletServiceNeo3Command,
  ENeonDappKitHardwareWalletServiceNeo3SecondParameter,
  ENeonDappKitHardwareWalletServiceNeo3Status,
  type IBSNeo3,
  type TBSNeo3Name,
} from '../../types'
import { api, BSNeo3NeonJsSingletonHelper } from '../../helpers/BSNeo3NeonJsSingletonHelper'
import { BSNeo3NeonDappKitSingletonHelper } from '../../helpers/BSNeo3NeonDappKitSingletonHelper'

export class NeonDappKitHardwareWalletServiceNeo3 implements IHardwareWalletService<TBSNeo3Name> {
  readonly #service: IBSNeo3
  readonly getTransport?: THardwareWalletServiceGetTransport<TBSNeo3Name>

  emitter: THardwareWalletServiceEmitter = new EventEmitter() as THardwareWalletServiceEmitter

  constructor(blockchainService: IBSNeo3, getTransport?: THardwareWalletServiceGetTransport<TBSNeo3Name>) {
    this.#service = blockchainService
    this.getTransport = getTransport
  }

  // This verification is necessary because the Neo Legacy Ledger app also detects Neo 3
  async verifyAppName(transport: Transport): Promise<boolean> {
    try {
      const response = await this.#sendChunk(
        transport,
        ENeonDappKitHardwareWalletServiceNeo3Command.GET_APP_NAME,
        0x00,
        ENeonDappKitHardwareWalletServiceNeo3SecondParameter.LAST_DATA,
        undefined
      )

      const version = response.toString('ascii')
      const appName = version.substring(0, version.length - 2)

      return appName === 'NEO N3'
    } catch {
      return false
    }
  }

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSNeo3Name>> {
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathHex = this.#bipPathToHex(bipPath)
    const isNeoN3App = await this.verifyAppName(transport)

    if (!isNeoN3App) throw new BSError('App is not NEO N3', 'INVALID_HARDWARE_WALLET_APP')

    const result = await this.#sendChunk(
      transport,
      ENeonDappKitHardwareWalletServiceNeo3Command.GET_PUBLIC_KEY,
      0x00,
      ENeonDappKitHardwareWalletServiceNeo3SecondParameter.LAST_DATA,
      bipPathHex
    )

    const publicKey = result.toString('hex').substring(0, 130)
    const { wallet } = BSNeo3NeonJsSingletonHelper.getInstance()
    const { address } = new wallet.Account(publicKey)

    return {
      address,
      key: publicKey,
      type: 'publicKey',
      bipPath,
      blockchain: this.#service.name,
      isHardwareWallet: true,
    }
  }

  async getAccounts(
    transport: Transport,
    untilIndexByBlockchainService?: TUntilIndexRecord<TBSNeo3Name>
  ): Promise<TBSAccount<TBSNeo3Name>[]> {
    const accountsByBlockchainService = await generateAccountForBlockchainService(
      [this.#service],
      async (_service, index) => {
        return this.getAccount(transport, index)
      },
      untilIndexByBlockchainService
    )

    const accounts = accountsByBlockchainService.get(this.#service.name)
    return accounts ?? []
  }

  getSigningCallback(transport: Transport, account: TBSAccount<TBSNeo3Name>): api.SigningFunction {
    return async (transaction, { witnessIndex, network }) => {
      try {
        const isNeoN3App = await this.verifyAppName(transport)
        if (!isNeoN3App) throw new BSError('App is not NEO N3', 'INVALID_HARDWARE_WALLET_APP')

        this.emitter.emit('getSignatureStart')

        if (!account.bipPath) {
          throw new BSError('Account must have BIP path to sign with hardware wallet', 'BIP_PATH_NOT_FOUND')
        }

        const { wallet } = BSNeo3NeonJsSingletonHelper.getInstance()

        const neonJsAccount = new wallet.Account(account.key)

        const witnessScriptHash = wallet.getScriptHashFromVerificationScript(
          transaction.witnesses[witnessIndex].verificationScript.toString()
        )

        if (neonJsAccount.scriptHash !== witnessScriptHash) {
          throw new BSError('Invalid witness script hash', 'INVALID_WITNESS_SCRIPT_HASH')
        }

        const bipPathHex = this.#bipPathToHex(account.bipPath)

        // Send the BIP path account as first chunk
        await this.#sendChunk(
          transport,
          ENeonDappKitHardwareWalletServiceNeo3Command.SIGN,
          0,
          ENeonDappKitHardwareWalletServiceNeo3SecondParameter.MORE_DATA,
          bipPathHex
        )

        const { NeonParser } = BSNeo3NeonDappKitSingletonHelper.getInstance()

        // Send the network magic as second chunk
        await this.#sendChunk(
          transport,
          ENeonDappKitHardwareWalletServiceNeo3Command.SIGN,
          1,
          ENeonDappKitHardwareWalletServiceNeo3SecondParameter.MORE_DATA,
          NeonParser.numToHex(network, 4, true)
        )

        const serializedTransaction = transaction.serialize(false)

        // Split the serialized transaction into chunks of 510 bytes
        const chunks = serializedTransaction.match(/.{1,510}/g) || []

        // Send all chunks except the last one
        for (let i = 0; i < chunks.length - 1; i++) {
          // We plus 2 because we already sent 2 chunks before
          const commandIndex = 2 + i
          await this.#sendChunk(
            transport,
            ENeonDappKitHardwareWalletServiceNeo3Command.SIGN,
            commandIndex,
            ENeonDappKitHardwareWalletServiceNeo3SecondParameter.MORE_DATA,
            chunks[i]
          )
        }

        // Again, we plus 2 because we already sent 2 chunks before getting the chunks
        const lastChunkIndex = 2 + chunks.length

        // Send the last chunk signaling that it is the last one and get the signature
        const response = await this.#sendChunk(
          transport,
          ENeonDappKitHardwareWalletServiceNeo3Command.SIGN,
          lastChunkIndex,
          ENeonDappKitHardwareWalletServiceNeo3SecondParameter.LAST_DATA,
          chunks[chunks.length - 1]
        )

        if (response.length <= 2) {
          throw new BSError('Invalid signature returned from hardware wallet', 'INVALID_HARDWARE_WALLET_SIGNATURE')
        }

        this.emitter.emit('getSignatureEnd')

        return this.#derSignatureToHex(response.toString('hex'))
      } catch (error) {
        this.emitter.emit('getSignatureEnd')
        throw error
      }
    }
  }

  #sendChunk(
    transport: Transport,
    command: ENeonDappKitHardwareWalletServiceNeo3Command,
    commandIndex: number,
    secondParameter: ENeonDappKitHardwareWalletServiceNeo3SecondParameter,
    chunk?: string
  ) {
    return transport.send(0x80, command, commandIndex, secondParameter, chunk ? Buffer.from(chunk, 'hex') : undefined, [
      ENeonDappKitHardwareWalletServiceNeo3Status.OK,
    ])
  }

  #bipPathToHex(path: string): string {
    let result = ''
    const components = path.split('/')

    components.forEach(element => {
      let number = parseInt(element, 10)

      if (isNaN(number)) {
        return
      }

      if (element.length > 1 && element[element.length - 1] === "'") {
        number += 0x80000000
      }

      result += number.toString(16).padStart(8, '0')
    })

    return result
  }

  #derSignatureToHex(response: string): string {
    const { u } = BSNeo3NeonJsSingletonHelper.getInstance()

    const ss = new u.StringStream(response)
    // The first byte is format. It is usually 0x30 (SEQ) or 0x31 (SET)
    // The second byte represents the total length of the DER module.
    ss.read(2)
    // Now we read each field off
    // Each field is encoded with a type byte, length byte followed by the data itself
    ss.read(1) // Read and drop the type
    const r = ss.readVarBytes()
    ss.read(1)
    const s = ss.readVarBytes()

    // We will need to ensure both integers are 32 bytes long
    const integers = [r, s].map(integer => {
      if (integer.length < 64) {
        integer = '0'.repeat(integer.length - 64) + integer
      }

      if (integer.length > 64) {
        integer = integer.slice(-64)
      }

      return integer
    })

    return integers.join('')
  }
}
