import {
  BSError,
  BSUtilsHelper,
  BSKeychainHelper,
  generateAccountForBlockchainService,
  type TBSAccount,
  type TLedgerServiceEmitter,
  type TGetLedgerTransport,
  type TUntilIndexRecord,
  type ILedgerService,
} from '@cityofzion/blockchain-service'
import LedgerSolanaApp from '@ledgerhq/hw-app-solana'
import EventEmitter from 'events'
import Transport from '@ledgerhq/hw-transport'
import type { IBSSolana, TBSSolanaName } from '../../types'
import * as solanaKit from '@solana/kit'

export class Web3LedgerServiceSolana implements ILedgerService<TBSSolanaName> {
  readonly #service: IBSSolana
  readonly getLedgerTransport?: TGetLedgerTransport<TBSSolanaName>

  emitter: TLedgerServiceEmitter = new EventEmitter() as TLedgerServiceEmitter

  constructor(blockchainService: IBSSolana, getLedgerTransport?: TGetLedgerTransport<TBSSolanaName>) {
    this.#service = blockchainService
    this.getLedgerTransport = getLedgerTransport
  }

  async getAccounts(
    transport: Transport,
    untilIndexByBlockchainService?: TUntilIndexRecord<TBSSolanaName>
  ): Promise<TBSAccount<TBSSolanaName>[]> {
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

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSSolanaName>> {
    const ledgerApp = new LedgerSolanaApp(transport)
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(bipPath)

    const address = await BSUtilsHelper.retry(async () => {
      const response = await ledgerApp.getAddress(bipPathWithoutMasterKey)

      return solanaKit.getBase58Decoder().decode(response.address)
    })

    return {
      address,
      key: address,
      type: 'publicKey',
      bipPath,
      isHardware: true,
      blockchain: this.#service.name,
    }
  }

  async signTransaction(
    transport: Transport,
    transaction: solanaKit.Transaction,
    account: TBSAccount<TBSSolanaName>
  ): Promise<solanaKit.Base64EncodedWireTransaction> {
    try {
      if (!account.bipPath) {
        throw new BSError('Account must have BIP path to sign with Ledger', 'BIP_PATH_NOT_FOUND')
      }

      const ledgerApp = new LedgerSolanaApp(transport)

      this.emitter?.emit('getSignatureStart')

      const bipPath = BSKeychainHelper.removeMasterKeyFromBipPath(account.bipPath)
      const { signature } = await ledgerApp.signTransaction(bipPath, Buffer.from(transaction.messageBytes))

      this.emitter?.emit('getSignatureEnd')

      const signedTransaction: solanaKit.Transaction = {
        ...transaction,
        signatures: {
          ...transaction.signatures,
          [account.address]: signature,
        },
      }

      return solanaKit.getBase64EncodedWireTransaction(signedTransaction)
    } catch (error) {
      this.emitter?.emit('getSignatureEnd')

      throw error
    }
  }
}
