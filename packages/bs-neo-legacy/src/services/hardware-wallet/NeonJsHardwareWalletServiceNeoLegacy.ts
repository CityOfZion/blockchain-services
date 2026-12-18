import {
  BSError,
  BSKeychainHelper,
  generateAccountForBlockchainService,
  type TBSAccount,
  type THardwareWalletServiceGetTransport,
  type IHardwareWalletService,
  type THardwareWalletServiceEmitter,
  type TUntilIndexRecord,
} from '@cityofzion/blockchain-service'
import EventEmitter from 'events'
import Transport from '@ledgerhq/hw-transport'
import {
  ENeonJsHardwareWalletServiceNeoLegacyCommand,
  ENeonJsHardwareWalletServiceNeoLegacyParameter,
  ENeonJsHardwareWalletServiceNeoLegacyStatus,
  type IBSNeoLegacy,
  type TBSNeoLegacyName,
} from '../../types'
import { BSNeoLegacyNeonJsSingletonHelper } from '../../helpers/BSNeoLegacyNeonJsSingletonHelper'

export class NeonJsHardwareWalletServiceNeoLegacy implements IHardwareWalletService<TBSNeoLegacyName> {
  readonly #service: IBSNeoLegacy
  readonly getTransport?: THardwareWalletServiceGetTransport<TBSNeoLegacyName>

  emitter: THardwareWalletServiceEmitter = new EventEmitter() as THardwareWalletServiceEmitter

  constructor(blockchainService: IBSNeoLegacy, getTransport?: THardwareWalletServiceGetTransport<TBSNeoLegacyName>) {
    this.#service = blockchainService
    this.getTransport = getTransport
  }

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSNeoLegacyName>> {
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathHex = this.#bipPathToHex(bipPath)

    const result = await this.#sendChunk(
      transport,
      ENeonJsHardwareWalletServiceNeoLegacyCommand.GET_PUBLIC_KEY,
      ENeonJsHardwareWalletServiceNeoLegacyParameter.LAST_DATA,
      bipPathHex
    )

    const publicKey = result.toString('hex').substring(0, 130)

    const { wallet } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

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
    untilIndexByBlockchainService?: TUntilIndexRecord<TBSNeoLegacyName>
  ): Promise<TBSAccount<TBSNeoLegacyName>[]> {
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

  getSigningCallback(
    transport: Transport,
    account: TBSAccount<TBSNeoLegacyName>
  ): (transaction: string, publicKey: string) => Promise<string | string[]> {
    return async (transaction, publicKey) => {
      try {
        this.emitter.emit('getSignatureStart')

        if (!account.bipPath) {
          throw new BSError('Account must have BIP path to sign with hardware wallet', 'BIP_PATH_NOT_FOUND')
        }

        const { wallet, tx } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

        const neonJsAccount = new wallet.Account(account.key)

        const witnessScriptHash = wallet.getScriptHashFromPublicKey(publicKey)

        if (neonJsAccount.scriptHash !== witnessScriptHash) {
          throw new BSError('Public key does not match the account key', 'PUBLIC_KEY_MISMATCH')
        }

        const bipPathHex = this.#bipPathToHex(account.bipPath)
        const payload = transaction + bipPathHex

        // Split the serialized transaction into chunks of 510 bytes
        const chunks = payload.match(/.{1,510}/g) || []

        // Send all chunks except the last one
        for (let i = 0; i < chunks.length - 1; i++) {
          await this.#sendChunk(
            transport,
            ENeonJsHardwareWalletServiceNeoLegacyCommand.SIGN,
            ENeonJsHardwareWalletServiceNeoLegacyParameter.MORE_DATA,
            chunks[i]
          )
        }

        // Send the last chunk signaling that it is the last one and get the signature
        const response = await this.#sendChunk(
          transport,
          ENeonJsHardwareWalletServiceNeoLegacyCommand.SIGN,
          ENeonJsHardwareWalletServiceNeoLegacyParameter.LAST_DATA,
          chunks[chunks.length - 1]
        )

        if (response.readUIntBE(0, 2) === ENeonJsHardwareWalletServiceNeoLegacyStatus.OK) {
          throw new BSError(
            'No more data but hardware wallet did not return signature!',
            'INVALID_HARDWARE_WALLET_SIGNATURE'
          )
        }

        const signature = this.#derSignatureToHex(response.toString('hex'))
        const witness = tx.Witness.fromSignature(signature, publicKey)

        this.emitter.emit('getSignatureEnd')

        return witness.serialize()
      } catch (error) {
        this.emitter.emit('getSignatureEnd')

        throw error
      }
    }
  }

  #sendChunk(
    transport: Transport,
    command: ENeonJsHardwareWalletServiceNeoLegacyCommand,
    parameter: ENeonJsHardwareWalletServiceNeoLegacyParameter,
    chunk: string
  ) {
    return transport.send(0x80, command, parameter, 0x00, Buffer.from(chunk, 'hex'), [
      ENeonJsHardwareWalletServiceNeoLegacyStatus.OK,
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
    const { u } = BSNeoLegacyNeonJsSingletonHelper.getInstance()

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
