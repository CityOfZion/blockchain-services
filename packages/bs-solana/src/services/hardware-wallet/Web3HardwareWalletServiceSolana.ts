import {
  BSError,
  BSUtilsHelper,
  BSKeychainHelper,
  generateAccountForBlockchainService,
  type TBSAccount,
  type THardwareWalletServiceEmitter,
  type THardwareWalletServiceGetTransport,
  type TUntilIndexRecord,
  type IHardwareWalletService,
} from '@cityofzion/blockchain-service'
import LedgerSolanaApp from '@ledgerhq/hw-app-solana'
import EventEmitter from 'events'
import Transport from '@ledgerhq/hw-transport'
import type { IBSSolana, TBSSolanaName } from '../../types'
import * as solanaKit from '@solana/kit'

export class Web3HardwareWalletServiceSolana implements IHardwareWalletService<TBSSolanaName> {
  readonly #service: IBSSolana
  readonly getTransport?: THardwareWalletServiceGetTransport<TBSSolanaName>

  emitter: THardwareWalletServiceEmitter = new EventEmitter() as THardwareWalletServiceEmitter

  constructor(blockchainService: IBSSolana, getTransport?: THardwareWalletServiceGetTransport<TBSSolanaName>) {
    this.#service = blockchainService
    this.getTransport = getTransport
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
    const app = new LedgerSolanaApp(transport)
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(bipPath)

    const address = await BSUtilsHelper.retry(async () => {
      const response = await app.getAddress(bipPathWithoutMasterKey)

      return solanaKit.getBase58Decoder().decode(response.address)
    })

    return {
      address,
      key: address,
      type: 'publicKey',
      bipPath,
      isHardwareWallet: true,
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
        throw new BSError('Account must have BIP path to sign with hardware wallet', 'BIP_PATH_NOT_FOUND')
      }

      const app = new LedgerSolanaApp(transport)

      this.emitter?.emit('getSignatureStart')

      const bipPath = BSKeychainHelper.removeMasterKeyFromBipPath(account.bipPath)
      const { signature } = await app.signTransaction(bipPath, Buffer.from(transaction.messageBytes))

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
