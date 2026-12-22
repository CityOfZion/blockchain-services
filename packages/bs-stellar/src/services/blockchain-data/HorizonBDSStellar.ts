import {
  BSError,
  BSBigHumanAmount,
  type TContractResponse,
  type IBlockchainDataService,
  type TBalanceResponse,
  type TBSToken,
  type TGetTransactionsByAddressParams,
  type TGetTransactionsByAddressResponse,
  type TTransactionDefault,
  type TTransactionDefaultEvent,
  BSBigUnitAmount,
} from '@cityofzion/blockchain-service'
import type { IBSStellar, TBSStellarName } from '../../types'
import * as stellarSDK from '@stellar/stellar-sdk'
import { BSStellarConstants } from '../../constants/BSStellarConstants'

export class HorizonBDSStellar implements IBlockchainDataService<TBSStellarName> {
  maxTimeToConfirmTransactionInMs: number = 60 * 1000 // 1 minute

  #service: IBSStellar

  constructor(service: IBSStellar) {
    this.#service = service
  }

  #getEventFromCreateAccount(operation: stellarSDK.Horizon.ServerApi.OperationRecord): TTransactionDefaultEvent {
    const castOperation = operation as stellarSDK.Horizon.ServerApi.CreateAccountOperationRecord

    const token = BSStellarConstants.NATIVE_TOKEN

    return {
      eventType: 'token',
      amount: new BSBigHumanAmount(castOperation.starting_balance, token.decimals).toFormatted(),
      methodName: operation.type,
      from: castOperation.funder,
      fromUrl: this.#service.explorerService.buildAddressUrl(castOperation.funder),
      to: castOperation.account,
      toUrl: this.#service.explorerService.buildAddressUrl(castOperation.account),
      tokenUrl: this.#service.explorerService.buildContractUrl(token.hash),
      token,
    }
  }

  #getEventFromPayment(operation: stellarSDK.Horizon.ServerApi.OperationRecord): TTransactionDefaultEvent | undefined {
    const castOperation = operation as
      | stellarSDK.Horizon.ServerApi.PaymentOperationRecord
      | stellarSDK.Horizon.ServerApi.PathPaymentOperationRecord
      | stellarSDK.Horizon.ServerApi.PathPaymentStrictSendOperationRecord

    let token: TBSToken
    let amount: string
    let to: string
    let from: string

    if (castOperation.asset_type === 'native') {
      token = BSStellarConstants.NATIVE_TOKEN

      amount = castOperation.amount
      to = castOperation.to
      from = castOperation.from
    } else if (
      (castOperation.asset_type === 'credit_alphanum4' || castOperation.asset_type === 'credit_alphanum12') &&
      castOperation.asset_code &&
      castOperation.asset_issuer
    ) {
      token = {
        hash: castOperation.asset_issuer,
        name: castOperation.asset_code,
        symbol: castOperation.asset_code,
        decimals: BSStellarConstants.SAC_TOKEN_DECIMALS,
      }
      amount = castOperation.amount
      to = castOperation.to
      from = castOperation.from
    } else {
      // TODO: implement support for NFT
      return
    }

    return {
      eventType: 'token',
      amount: new BSBigHumanAmount(amount, token.decimals).toFormatted(),
      methodName: castOperation.type,
      from,
      fromUrl: this.#service.explorerService.buildAddressUrl(from),
      to,
      toUrl: this.#service.explorerService.buildAddressUrl(to),
      tokenUrl: this.#service.explorerService.buildContractUrl(token.hash),
      token,
    }
  }

  #getEventFromChangeTrust(operation: stellarSDK.Horizon.ServerApi.OperationRecord): TTransactionDefaultEvent {
    const castOperation = operation as stellarSDK.Horizon.ServerApi.ChangeTrustOperationRecord

    return {
      eventType: 'generic',
      from: castOperation.source_account,
      fromUrl: this.#service.explorerService.buildAddressUrl(castOperation.source_account),
      methodName: castOperation.type,
      data: {
        limit: castOperation.limit,
        token: castOperation.asset_code,
      },
    }
  }

  #getTokenFromAsset(asset: { asset_type: string; asset_code?: string; asset_issuer?: string }): TBSToken | undefined {
    if (asset.asset_type === 'native') return BSStellarConstants.NATIVE_TOKEN

    if (
      (asset.asset_type === 'credit_alphanum4' || asset.asset_type === 'credit_alphanum12') &&
      asset.asset_code &&
      asset.asset_issuer
    ) {
      return {
        hash: asset.asset_issuer,
        name: asset.asset_code,
        symbol: asset.asset_code,
        decimals: BSStellarConstants.SAC_TOKEN_DECIMALS,
      }
    }
  }

  // Contract transfers (smart accounts, C… recipients) are host function calls: Horizon reports their SAC movements in asset_balance_changes
  #getEventsFromInvokeHostFunction(
    operation: stellarSDK.Horizon.ServerApi.OperationRecord
  ): TTransactionDefaultEvent[] {
    const castOperation = operation as stellarSDK.Horizon.ServerApi.InvokeHostFunctionOperationRecord

    const events: TTransactionDefaultEvent[] = []

    castOperation.asset_balance_changes?.forEach(change => {
      const token = this.#getTokenFromAsset(change)
      if (change.type !== 'transfer' || !token) return

      events.push({
        eventType: 'token',
        amount: new BSBigHumanAmount(change.amount, token.decimals).toFormatted(),
        methodName: castOperation.type,
        from: change.from,
        fromUrl: this.#service.explorerService.buildAddressUrl(change.from),
        to: change.to,
        toUrl: this.#service.explorerService.buildAddressUrl(change.to),
        tokenUrl: this.#service.explorerService.buildContractUrl(token.hash),
        token,
      })
    })

    return events
  }

  async #parseTransaction(
    transaction: stellarSDK.Horizon.ServerApi.TransactionRecord,
    relatedAddress?: string
  ): Promise<TTransactionDefault<TBSStellarName>> {
    const operations = await this.#service._horizonServer.operations().forTransaction(transaction.hash).call()

    const getEventsFnByOperationType: Record<
      string,
      (
        operation: stellarSDK.Horizon.ServerApi.OperationRecord
      ) => TTransactionDefaultEvent | TTransactionDefaultEvent[] | undefined
    > = {
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.createAccount]: this.#getEventFromCreateAccount.bind(this),
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.payment]: this.#getEventFromPayment.bind(this),
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.pathPayment]: this.#getEventFromPayment.bind(this),
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.pathPaymentStrictSend]: this.#getEventFromPayment.bind(this),
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.changeTrust]: this.#getEventFromChangeTrust.bind(this),
      [stellarSDK.Horizon.HorizonApi.OperationResponseType.invokeHostFunction]:
        this.#getEventsFromInvokeHostFunction.bind(this),
    }

    const events = operations.records.flatMap(
      operation => getEventsFnByOperationType[operation.type]?.(operation) ?? []
    )

    const txId = transaction.hash
    const txIdUrl = this.#service.explorerService.buildTransactionUrl(txId)

    return {
      blockchain: this.#service.name,
      isPending: false,
      relatedAddress,
      txId,
      txIdUrl,
      block: transaction.ledger_attr,
      date: new Date(transaction.created_at).toJSON(),
      networkFeeAmount: new BSBigUnitAmount(transaction.fee_charged, this.#service.feeToken.decimals)
        .toHuman()
        .toFormatted(),
      // hash and return memos are binary (base64), so only text and id memos are exposed
      memo: transaction.memo_type === 'text' || transaction.memo_type === 'id' ? transaction.memo : undefined,
      view: 'default',
      events,
    }
  }

  async getTransaction(txid: string): Promise<TTransactionDefault<TBSStellarName>> {
    const transaction = await this.#service._horizonServer.transactions().transaction(txid).call()
    return this.#parseTransaction(transaction)
  }

  async getTransactionsByAddress(
    params: TGetTransactionsByAddressParams
  ): Promise<TGetTransactionsByAddressResponse<TBSStellarName, TTransactionDefault<TBSStellarName>>> {
    // Horizon only indexes classic accounts, so a contract's history needs an indexer
    if (stellarSDK.StrKey.isValidContract(params.address))
      throw new BSError('Transaction history is not supported for contract addresses', 'METHOD_NOT_SUPPORTED')

    const query = this.#service._horizonServer
      .transactions()
      .forAccount(params.address)
      .limit(BSStellarConstants.TRANSACTIONS_PAGE_SIZE)
      .order('desc')

    if (params.nextPageParams) {
      query.cursor(params.nextPageParams)
    }

    const response = await query.call()

    const nextPageParams =
      response.records.length > 0 ? response.records[response.records.length - 1].paging_token : undefined

    const results = await Promise.allSettled(
      response.records.map(record => this.#parseTransaction(record, params.address))
    )
    const transactions = results.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []))

    return { transactions, nextPageParams }
  }

  async getContract(_contractHash: string): Promise<TContractResponse> {
    throw new BSError('Method not supported', 'METHOD_NOT_SUPPORTED')
  }

  async getTokenInfo(tokenHash: string): Promise<TBSToken> {
    if (this.#service.tokenService.predicateByHash(tokenHash, BSStellarConstants.NATIVE_TOKEN.hash)) {
      return BSStellarConstants.NATIVE_TOKEN
    }

    const response = await this.#service._horizonServer.assets().forIssuer(tokenHash).limit(1).call()
    const { asset_code: code, asset_issuer: issuer } = response.records[0] || {}

    if (!code || !issuer) {
      throw new BSError(`Token not found: ${tokenHash}`, 'TOKEN_NOT_FOUND')
    }

    return {
      hash: tokenHash,
      name: code,
      symbol: code,
      decimals: BSStellarConstants.SAC_TOKEN_DECIMALS,
    }
  }

  // Horizon only indexes classic accounts, so a contract's balances are read from each known token contract's storage.
  // Tokens a contract holds can't be listed on chain, so only the service's known tokens are checked.
  // Only SAC tokens are supported: other SEP-41 contracts store balances in their own format.
  async #getContractBalance(address: string): Promise<TBalanceResponse[]> {
    const balanceKey = stellarSDK.xdr.ScVal.scvVec([
      stellarSDK.xdr.ScVal.scvSymbol('Balance'),
      stellarSDK.Address.fromString(address).toScVal(),
    ])

    const tokenByLedgerKey = new Map<string, TBSToken>()
    const ledgerKeys = this.#service.tokens.map(token => {
      const ledgerKey = stellarSDK.xdr.LedgerKey.contractData(
        new stellarSDK.xdr.LedgerKeyContractData({
          contract: stellarSDK.Address.fromString(
            this.#service._getTokenContract(token.hash, token.symbol)
          ).toScAddress(),
          key: balanceKey,
          durability: stellarSDK.xdr.ContractDataDurability.persistent,
        })
      )

      tokenByLedgerKey.set(ledgerKey.toXDR('base64'), token)
      return ledgerKey
    })

    const balances: TBalanceResponse[] = []

    for (let index = 0; index < ledgerKeys.length; index += BSStellarConstants.MAX_LEDGER_ENTRIES_PER_REQUEST) {
      const { entries } = await this.#service._sorobanServer.getLedgerEntries(
        ...ledgerKeys.slice(index, index + BSStellarConstants.MAX_LEDGER_ENTRIES_PER_REQUEST)
      )

      entries.forEach(entry => {
        const token = tokenByLedgerKey.get(entry.key.toXdr('base64'))
        if (!token || entry.val.type !== 'contractData') return

        // SAC balance entries hold { amount: i128, authorized: bool, clawback: bool }
        const { amount } = stellarSDK.scValToNative(entry.val.contractData.val)

        balances.push({
          token,
          amount: new BSBigUnitAmount(String(amount), token.decimals).toHuman().toFormatted(),
        })
      })
    }

    // A contract that never received XLM has no balance entry, but XLM is always shown, as for classic accounts
    if (!balances.some(balance => this.#service.tokenService.isNativeToken(balance.token.hash))) {
      balances.unshift({ token: this.#service.feeToken, amount: '0' })
    }

    return balances
  }

  async getBalance(address: string): Promise<TBalanceResponse[]> {
    if (stellarSDK.StrKey.isValidContract(address)) return this.#getContractBalance(address)

    const account = await this.#service._horizonServer.loadAccount(address)

    const balances: TBalanceResponse[] = []

    const promises = account.balances.map(async balance => {
      if (balance.asset_type === 'native') {
        balances.push({ token: this.#service.feeToken, amount: balance.balance })
      } else if (balance.asset_type === 'credit_alphanum4' || balance.asset_type === 'credit_alphanum12') {
        balances.push({
          token: {
            decimals: BSStellarConstants.SAC_TOKEN_DECIMALS,
            hash: balance.asset_issuer,
            name: balance.asset_code,
            symbol: balance.asset_code,
          },
          amount: new BSBigHumanAmount(balance.balance, BSStellarConstants.SAC_TOKEN_DECIMALS).toFormatted(),
        })
      }
    })

    await Promise.all(promises)

    return balances
  }

  async getBlockHeight(): Promise<number> {
    const response = await this.#service._sorobanServer.getLatestLedger()
    return response.sequence
  }
}
