import {
  BSAccountHelper,
  BSError,
  type TBSAccount,
  type TSmartAccountCreateAccountParams,
} from '@cityofzion/blockchain-service'
import * as stellarSDK from '@stellar/stellar-sdk'
import type { RelayerClient, SmartAccountKit, StorageAdapter } from 'smart-account-kit'
import { BSStellarConstants } from '../../constants/BSStellarConstants'
import type {
  IBSStellar,
  ISmartAccountServiceStellar,
  TBSStellarName,
  TBSStellarSmartAccountNetworkConfig,
  TBSStellarSmartAccountOptions,
  TBSStellarWebAuthn,
} from '../../types'
import { SmartAccountRelayerClientStellar } from './SmartAccountRelayerClientStellar'

type TSmartAccountKitModule = typeof import('smart-account-kit')

export class SmartAccountServiceStellar implements ISmartAccountServiceStellar {
  static readonly TIMEOUT_IN_SECONDS = 30

  webAuthn?: TBSStellarWebAuthn
  rpId?: string
  rpName?: string
  storage?: StorageAdapter
  allowedOrigins?: string[]

  readonly #service: IBSStellar
  // One kit per network: the kit is bound to one RPC and passphrase
  readonly #kitByNetwork = new Map<string, SmartAccountKit>()

  constructor(service: IBSStellar, options?: TBSStellarSmartAccountOptions) {
    this.#service = service
    this.webAuthn = options?.webAuthn
    this.rpId = options?.rpId
    this.rpName = options?.rpName
    this.storage = options?.storage
    this.allowedOrigins = options?.allowedOrigins
  }

  get #networkPassphrase() {
    return BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[this.#service.network.id]
  }

  async createAccount({ userName }: TSmartAccountCreateAccountParams): Promise<TBSAccount<TBSStellarName>> {
    const { rpName } = this._getWebAuthn()
    const kit = await this._getKit()

    const result = await SmartAccountServiceStellar.#wrapKitError(
      () => kit.createWallet(rpName, userName, { autoSubmit: true }),
      'Failed to create the smart account'
    )

    if (!result.submitResult?.success) {
      throw new BSError(
        `Failed to deploy the smart account: ${result.submitResult?.error.message ?? 'not submitted'}`,
        'TRANSACTION_FAILED',
        result.submitResult?.error
      )
    }

    const { credentialId, contractId } = result
    return this.#toAccount(credentialId, contractId)
  }

  async getAccount(): Promise<TBSAccount<TBSStellarName>> {
    const kit = await this._getKit()

    // fresh: always ask for the passkey, even if the kit has a stored session
    const result = await SmartAccountServiceStellar.#wrapKitError(
      () => kit.connectWallet({ fresh: true }),
      'No smart account found for this passkey',
      'ACCOUNT_NOT_FOUND'
    )

    if (!result) {
      throw new BSError('No smart account found for this passkey', 'ACCOUNT_NOT_FOUND')
    }

    return this.#toAccount(result.credentialId, result.contractId)
  }

  async _signAuthEntries(transaction: stellarSDK.Transaction, account: TBSAccount<TBSStellarName>) {
    const kit = await this._getConnectedKit(account)
    const { resimulateAndAssemble } = await this._loadKit()
    const kitSDK = await this._loadKitStellarSDK()

    // Everything handed to the kit is rebuilt on its SDK instance, and its result is brought back to ours (see _loadKitStellarSDK)
    const kitTransaction = kitSDK.TransactionBuilder.fromXDR(transaction.toXDR(), this.#networkPassphrase)
    const hostFunction = SmartAccountServiceStellar._getHostFunction(kitTransaction as stellarSDK.Transaction)

    if (hostFunction.type !== 'hostFunctionTypeInvokeContract') {
      throw new BSError('Smart accounts only sign contract calls', 'METHOD_NOT_SUPPORTED')
    }

    const { contractAddress, functionName } = hostFunction.invokeContract

    // kit.sign resolves which context rule each entry is signed under, so it needs an AssembledTransaction.
    // Built from the host function alone: a prepared transaction already carries unsigned auth entries,
    // which the RPC would enforce (Error(Auth, InvalidAction)) instead of recording them for signing.
    const assembled = await SmartAccountServiceStellar.#wrapKitError(
      () =>
        kitSDK.contract.AssembledTransaction.buildWithOp(
          kitSDK.Operation.invokeHostFunction({ func: hostFunction, auth: [] }),
          {
            contractId: kitSDK.Address.fromScAddress(contractAddress).toString(),
            method: functionName.toString(),
            networkPassphrase: this.#networkPassphrase,
            rpcUrl: this.#service.network.url,
            server: kit.rpc,
            timeoutInSeconds: SmartAccountServiceStellar.TIMEOUT_IN_SECONDS,
            parseResultXdr: value => value,
          }
        ),
      'Transaction simulation failed',
      'SIMULATION_FAILED'
    )

    await SmartAccountServiceStellar.#wrapKitError(
      () => kit.sign(assembled, { credentialId: BSAccountHelper.getKey(account) }),
      'Failed to sign the authorization'
    )

    const [signedOperation] = assembled.built?.operations ?? []

    if (signedOperation?.type !== 'invokeHostFunction') {
      throw new BSError('Failed to sign the authorization', 'TRANSACTION_FAILED')
    }

    // The relayer supplies the real source and fees, so any source works for the resimulation
    const signedTransaction = await SmartAccountServiceStellar.#wrapKitError(
      () =>
        resimulateAndAssemble(
          {
            rpc: kit.rpc,
            networkPassphrase: this.#networkPassphrase,
            timeoutInSeconds: SmartAccountServiceStellar.TIMEOUT_IN_SECONDS,
          },
          new kitSDK.Account(transaction.source, '0'),
          hostFunction,
          signedOperation.auth ?? []
        ),
      'Transaction simulation failed',
      'SIMULATION_FAILED'
    )

    return stellarSDK.TransactionBuilder.fromXDR(
      signedTransaction.toXDR(),
      this.#networkPassphrase
    ) as stellarSDK.Transaction
  }

  async _sendTransaction(transaction: stellarSDK.Transaction): Promise<string> {
    const operation = transaction.operations[0]

    if (transaction.operations.length !== 1 || operation.type !== 'invokeHostFunction') {
      throw new BSError('The relayer only sends one invokeHostFunction operation', 'METHOD_NOT_SUPPORTED')
    }

    const response = await this._getRelayerClient().submit({
      func: operation.func.toXDR('base64'),
      auth: (operation.auth ?? []).map(entry => entry.toXDR('base64')),
    })

    const txId = response.hash?.trim()

    if (!response.success || !txId) {
      throw new BSError(`Relayer submission failed: ${response.error ?? 'no transaction hash'}`, 'TRANSACTION_FAILED', {
        response,
      })
    }

    // The relayer already waited for confirmation, but the result stays pending like the classic flow's
    return txId
  }

  _getRelayerClient(): SmartAccountRelayerClientStellar {
    const { relayerUrl, relayerApiKey } = this._getNetworkConfig()
    return new SmartAccountRelayerClientStellar(relayerUrl, relayerApiKey)
  }

  _getWebAuthn(): TBSStellarWebAuthn & { rpId: string; rpName: string; storage: StorageAdapter } {
    if (!this.webAuthn || !this.rpId || !this.rpName || !this.storage) {
      throw new BSError(
        'You must provide webAuthn, rpId, rpName and storage to use smart accounts',
        'WEBAUTHN_NOT_FOUND'
      )
    }

    return { ...this.webAuthn, rpId: this.rpId, rpName: this.rpName, storage: this.storage }
  }

  /** One kit per network, because a kit instance is bound to its network */
  async _getKit(): Promise<SmartAccountKit> {
    const { id, url } = this.#service.network
    const networkKey = `${id}|${url}`
    const cached = this.#kitByNetwork.get(networkKey)
    if (cached) return cached

    const config = this._getNetworkConfig()
    const { rpId, rpName, storage, startRegistration, startAuthentication } = this._getWebAuthn()
    const kitModule = await this._loadKit()

    const kit = new kitModule.SmartAccountKit({
      rpcUrl: url,
      networkPassphrase: this.#networkPassphrase,
      accountWasmHash: config.accountWasmHash,
      webauthnVerifierAddress: config.webAuthnVerifierAddress,
      rpId,
      rpName,
      // The main process has no location to derive origins from. Native WebAuthn reports https://<rpId>.
      allowedOrigins: this.allowedOrigins ?? [`https://${rpId}`],
      webAuthn: { startRegistration, startAuthentication },
      storage,
      timeoutInSeconds: SmartAccountServiceStellar.TIMEOUT_IN_SECONDS,
      // Makes the kit submit through the relayer; the client is replaced right after with one that authenticates
      relayerUrl: config.relayerUrl,
    })

    // readonly in the kit's types, but only set by its constructor
    ;(kit as { relayer: RelayerClient | null }).relayer = this._getRelayerClient().toKitRelayerClient(kitModule)

    this.#kitByNetwork.set(networkKey, kit)

    return kit
  }

  /** Connects the kit to the account when it isn't already. May ask for the passkey if the kit doesn't know it. */
  async _getConnectedKit(account: TBSAccount<TBSStellarName>): Promise<SmartAccountKit> {
    const kit = await this._getKit()

    if (kit.contractId === account.address && kit.credentialId === account.key) return kit

    await SmartAccountServiceStellar.#wrapKitError(
      () => kit.connectWallet({ credentialId: BSAccountHelper.getKey(account), contractId: account.address }),
      `Failed to connect to smart account ${account.address}`,
      'ACCOUNT_NOT_FOUND'
    )

    return kit
  }

  // smart-account-kit is ESM-only (no "require" export), so the CommonJS build loads it with a dynamic import
  async _loadKit(): Promise<TSmartAccountKitModule> {
    return await import('smart-account-kit')
  }

  // @stellar/stellar-sdk ships separate CommonJS and ESM builds. The CommonJS build of this package requires one and the
  // ESM-only kit imports the other, so in Node (Electron main) they are two instances whose XDR classes don't recognize
  // each other's objects ("expected string, Uint8Array, or XdrString", "No auth entries for public key"). Objects the
  // kit works on must come from its instance, which this dynamic import loads.
  async _loadKitStellarSDK(): Promise<typeof stellarSDK> {
    return await import('@stellar/stellar-sdk')
  }

  _getNetworkConfig(): TBSStellarSmartAccountNetworkConfig {
    if (this.#service.network.id !== 'pubnet') {
      throw new BSError(`Smart accounts are not available on network ${this.#service.network.id}`, 'INVALID_NETWORK')
    }

    return {
      accountWasmHash: BSStellarConstants.SMART_ACCOUNT_WASM_HASH,
      webAuthnVerifierAddress: BSStellarConstants.SMART_ACCOUNT_WEBAUTHN_VERIFIER_ADDRESS,
      relayerUrl: BSStellarConstants.SMART_ACCOUNT_RELAYER_URL,
      relayerApiKey: BSStellarConstants.SMART_ACCOUNT_RELAYER_API_KEY,
    }
  }

  #toAccount(credentialId: string, contractId: string): TBSAccount<TBSStellarName> {
    return { type: 'smart', key: credentialId, address: contractId, blockchain: this.#service.name }
  }

  static _getHostFunction(transaction: stellarSDK.Transaction) {
    const [operation] = transaction.operations

    if (transaction.operations.length !== 1 || operation.type !== 'invokeHostFunction') {
      throw new BSError(
        'Smart accounts only sign transactions with one invokeHostFunction operation',
        'METHOD_NOT_SUPPORTED'
      )
    }

    return operation.func
  }

  /** Rethrows kit errors as BSError, keeping WebAuthn cancellations (NotAllowedError...) untouched for the app */
  static async #wrapKitError<T>(fn: () => Promise<T>, message: string, code = 'TRANSACTION_FAILED'): Promise<T> {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof BSError) throw error

      const errorName = (error as Error)?.name
      if (errorName === 'NotAllowedError' || errorName === 'AbortError') throw error

      throw new BSError(`${message}: ${(error as Error)?.message ?? error}`, code, error)
    }
  }
}
