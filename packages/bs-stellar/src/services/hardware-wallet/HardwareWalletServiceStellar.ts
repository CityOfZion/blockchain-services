import {
  BSError,
  BSKeychainHelper,
  BSUtilsHelper,
  generateAccountForBlockchainService,
  type IHardwareWalletService,
  type TBSAccount,
  type THardwareWalletServiceGetTransport,
  type THardwareWalletServiceEmitter,
  type TUntilIndexRecord,
} from '@cityofzion/blockchain-service'
import EventEmitter from 'events'
import type { IBSStellar, TBSStellarName } from '../../types'
import Transport from '@ledgerhq/hw-transport'
import LedgerStellarApp from '@ledgerhq/hw-app-str'
import * as stellarSDK from '@stellar/stellar-sdk'

export class HardwareWalletServiceStellar implements IHardwareWalletService<TBSStellarName> {
  readonly emitter: THardwareWalletServiceEmitter = new EventEmitter() as THardwareWalletServiceEmitter

  getTransport?: THardwareWalletServiceGetTransport<TBSStellarName> | undefined

  readonly #service: IBSStellar

  constructor(service: IBSStellar, getTransport?: THardwareWalletServiceGetTransport<TBSStellarName>) {
    this.#service = service
    this.getTransport = getTransport
  }

  async getAccounts(
    transport: Transport,
    untilIndexByBlockchainService?: TUntilIndexRecord<TBSStellarName>
  ): Promise<TBSAccount<TBSStellarName>[]> {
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

  async getAccount(transport: Transport, index: number): Promise<TBSAccount<TBSStellarName>> {
    const app = new LedgerStellarApp(transport)
    const bipPath = BSKeychainHelper.getBipPath(this.#service.bipDerivationPath, index)
    const bipPathWithoutMasterKey = BSKeychainHelper.removeMasterKeyFromBipPath(bipPath)

    const publicKeychain = await BSUtilsHelper.retry(async () => {
      const { rawPublicKey } = await app.getPublicKey(bipPathWithoutMasterKey)
      const publicKeyStr = stellarSDK.StrKey.encodeEd25519PublicKey(rawPublicKey)
      return stellarSDK.Keypair.fromPublicKey(publicKeyStr)
    })

    const publicKey = publicKeychain.publicKey()

    return {
      address: publicKey,
      key: publicKey,
      type: 'publicKey',
      bipPath,
      isHardwareWallet: true,
      blockchain: this.#service.name,
    }
  }

  async signTransaction(
    transport: Transport,
    transaction: stellarSDK.Transaction,
    account: TBSAccount<TBSStellarName>
  ) {
    try {
      if (!account.bipPath) {
        throw new BSError('Account must have BIP path to sign with hardware wallet', 'INVALID_HARDWARE_ACCOUNT')
      }

      const app = new LedgerStellarApp(transport)
      const signatureBase = transaction.signatureBase()

      this.emitter?.emit('getSignatureStart')

      const { signature } = await app.signTransaction(
        BSKeychainHelper.removeMasterKeyFromBipPath(account.bipPath),
        signatureBase
      )

      this.emitter?.emit('getSignatureEnd')

      transaction.addSignature(account.address, signature.toString('base64'))

      return transaction
    } catch (error) {
      this.emitter?.emit('getSignatureEnd')
      throw error
    }
  }
}
