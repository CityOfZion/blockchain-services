import Transport from '@ledgerhq/hw-transport'

import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import { Web3HardwareWalletServiceSolana } from '../services/hardware-wallet/Web3HardwareWalletServiceSolana'
import { BSSolana } from '../BSSolana'
import { BSSolanaConstants } from '../constants/BSSolanaConstants'
import { BSKeychainHelper } from '@cityofzion/blockchain-service'
import * as solanaKit from '@solana/kit'
import * as solanaSystem from '@solana-program/system'

let hardwareWalletService: Web3HardwareWalletServiceSolana
let transport: Transport
let bsSolana: BSSolana
const network = BSSolanaConstants.TESTNET_NETWORK

describe.skip('Web3HardwareWalletServiceSolana', () => {
  beforeAll(async () => {
    bsSolana = new BSSolana(network)
    transport = await TransportNodeHid.create()
    hardwareWalletService = new Web3HardwareWalletServiceSolana(bsSolana, async () => transport)
  })

  it('Should be able to get all accounts', async () => {
    const accounts = await hardwareWalletService.getAccounts(transport)

    expect(accounts.length).toBeGreaterThan(1)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(bsSolana.bipDerivationPath, index),
        })
      )
    )
  })

  it('Should be able to get account', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)

    expect(account).toEqual(
      expect.objectContaining({
        address: expect.any(String),
        key: expect.any(String),
        type: 'publicKey',
        bipPath: BSKeychainHelper.getBipPath(bsSolana.bipDerivationPath, 0),
      })
    )
  })

  it('Should be able to sign transaction', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const source = solanaKit.createNoopSigner(solanaKit.address(account.address))

    const { value: latestBlockhash } = await bsSolana._solanaKitRpc.getLatestBlockhash().send()

    const transactionMessage = solanaKit.pipe(
      solanaKit.createTransactionMessage({ version: 0 }),
      tx => solanaKit.setTransactionMessageFeePayer(source.address, tx),
      tx => solanaKit.setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
      tx =>
        solanaKit.appendTransactionMessageInstruction(
          solanaSystem.getTransferSolInstruction({
            source,
            destination: source.address,
            amount: 1n,
          }),
          tx
        )
    )

    const compiledTransaction = solanaKit.compileTransaction(transactionMessage)

    const serializedTransaction = await hardwareWalletService.signTransaction(transport, compiledTransaction, account)

    const transactionBytes = solanaKit.getBase64Encoder().encode(serializedTransaction)
    const transaction = solanaKit.getTransactionCodec().decode(transactionBytes)

    expect(serializedTransaction).toBeDefined()
    expect(transaction.signatures[source.address]).toBeDefined()
  })
})
