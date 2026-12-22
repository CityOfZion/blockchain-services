import type * as stellarSDK from '@stellar/stellar-sdk'
import type { RelayerClient, RelayerResponse } from 'smart-account-kit'

type TSmartAccountKitModule = typeof import('smart-account-kit')

/** `func` + `auth` for a contract call the relayer wraps in its own envelope, or a signed `xdr` it fee-bumps */
export type TSmartAccountRelayerClientStellarParams = { func: string; auth: string[] } | { xdr: string }

type TRelayerResponseBody = {
  success: boolean
  error?: string
  data?: { hash?: string; status?: string; transactionId?: string; code?: string; details?: unknown }
}

/**
 * Client for OpenZeppelin Channels, which pays the fees. It answers once the transaction is confirmed: with skipWait
 * it would answer sooner, but without the hash.
 */
export class SmartAccountRelayerClientStellar {
  readonly #url: string
  readonly #apiKey: string

  constructor(url: string, apiKey: string) {
    this.#url = url
    this.#apiKey = apiKey
  }

  /** Returns the kit's relayer response shape and never throws, as the kit expects from its relayer */
  async submit(params: TSmartAccountRelayerClientStellarParams): Promise<RelayerResponse> {
    try {
      const response = await fetch(this.#url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.#apiKey}` },
        body: JSON.stringify({ params }),
      })

      const body: TRelayerResponseBody | undefined = await response.json().catch(() => undefined)

      if (!response.ok || !body?.success) {
        return {
          success: false,
          error: body?.error ?? `Relayer request failed with status ${response.status}`,
          errorCode: body?.data?.code,
          details: body,
        }
      }

      return {
        success: true,
        hash: body.data?.hash,
        transactionId: body.data?.transactionId,
        status: body.data?.status,
      }
    } catch (error) {
      return { success: false, error: (error as Error)?.message ?? 'Relayer request failed', details: error }
    }
  }

  /**
   * The kit's RelayerClient posts to a proxy that holds the API key, without auth. The returned one sends through this
   * client, so the kit's own submissions (the deployment in createWallet) reach OpenZeppelin too.
   * The kit's class has private members, so only a subclass fits; it extends the class of the kit module loaded at
   * runtime, because the kit is ESM-only.
   */
  toKitRelayerClient(kitModule: TSmartAccountKitModule): RelayerClient {
    const submit = this.submit.bind(this)

    return new (class extends kitModule.RelayerClient {
      override async send(func: string, auth: string[]) {
        return await submit({ func, auth })
      }

      override async sendXdr(transaction: string | stellarSDK.Transaction) {
        return await submit({ xdr: typeof transaction === 'string' ? transaction : transaction.toXDR() })
      }
    })(this.#url)
  }
}
