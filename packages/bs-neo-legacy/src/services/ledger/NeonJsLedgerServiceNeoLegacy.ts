import {
  BSError,
  BSKeychainHelper,
  generateAccountForBlockchainService,
  type TBSAccount,
  type TGetLedgerTransport,
  type ILedgerService,
  type TLedgerServiceEmitter,
  type TUntilIndexRecord,
} from '@cityofzion/blockchain-service'
import EventEmitter from 'events'
import Transport from '@ledgerhq/hw-transport'
import {
  ENeonJsLedgerServiceNeoLegacyCommand,
  ENeonJsLedgerServiceNeoLegacyParameter,
  ENeonJsLedgerServiceNeoLegacyStatus,
  type IBSNeoLegacy,
  type TBSNeoLegacyName,
} from '../../types'
import { BSNeoLegacyNeonJsSingletonHelper } from '../../helpers/BSNeoLegacyNeonJsSingletonHelper'

export class NeonJsLedgerServiceNeoLegacy implements ILedgerService<TBSNeoLegacyName> {
  readonly #service: IBSNeoLegacy
  readonly getLedgerTransport?: TGetLedgerTransport<TBSNeoLegacyName>
  emitter: TLedgerServiceEmitter = new EventEmitter() as TLedgerServiceEmitter

  constructor(blockchainService: IBSNeoLegacy, getLedgerTransport?: TGetLedgerTransport<TBSNeoLegacyName>) {
    this.#service = blockchainService
    this.getLedgerTransport = getLedgerTransport
  }

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSNeoLegacyName>> {
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathHex = this.#bipPathToHex(bipPath)

    const result = await this.#sendChunk(
      transport,
      ENeonJsLedgerServiceNeoLegacyCommand.GET_PUBLIC_KEY,
      ENeonJsLedgerServiceNeoLegacyParameter.LAST_DATA,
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
      isHardware: true,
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
          throw new BSError('Account must have BIP path to sign with Ledger', 'BIP_PATH_NOT_FOUND')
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
            ENeonJsLedgerServiceNeoLegacyCommand.SIGN,
            ENeonJsLedgerServiceNeoLegacyParameter.MORE_DATA,
            chunks[i]
          )
        }

        // Send the last chunk signaling that it is the last one and get the signature
        const response = await this.#sendChunk(
          transport,
          ENeonJsLedgerServiceNeoLegacyCommand.SIGN,
          ENeonJsLedgerServiceNeoLegacyParameter.LAST_DATA,
          chunks[chunks.length - 1]
        )

        if (response.readUIntBE(0, 2) === ENeonJsLedgerServiceNeoLegacyStatus.OK) {
          throw new BSError('No more data but Ledger did not return signature!', 'INVALID_LEDGER_SIGNATURE')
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
    command: ENeonJsLedgerServiceNeoLegacyCommand,
    parameter: ENeonJsLedgerServiceNeoLegacyParameter,
    chunk: string
  ) {
    return transport.send(0x80, command, parameter, 0x00, Buffer.from(chunk, 'hex'), [
      ENeonJsLedgerServiceNeoLegacyStatus.OK,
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
    const integers = [r, s].map(i => {
      if (i.length < 64) {
        i = '0'.repeat(i.length - 64) + i
      }
      if (i.length > 64) {
        i = i.substr(-64)
      }
      return i
    })

    return integers.join('')
  }
}
