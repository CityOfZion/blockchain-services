import Transport from '@ledgerhq/hw-transport'

import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import { HardwareWalletServiceStellar } from '../services/hardware-wallet/HardwareWalletServiceStellar'
import { BSStellar } from '../BSStellar'
import { BSStellarConstants } from '../constants/BSStellarConstants'
import { BSKeychainHelper } from '@cityofzion/blockchain-service'
import * as stellarSDK from '@stellar/stellar-sdk'

let bsStellar: BSStellar
let transport: Transport
let hardwareWalletService: HardwareWalletServiceStellar
const network = BSStellarConstants.TESTNET_NETWORK

describe.skip('HardwareWalletServiceStellar', () => {
  beforeAll(async () => {
    bsStellar = new BSStellar(network)
    transport = await TransportNodeHid.create()
    hardwareWalletService = new HardwareWalletServiceStellar(bsStellar, async () => transport)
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
          bipPath: BSKeychainHelper.getBipPath(bsStellar.bipDerivationPath, index),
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
        bipPath: BSKeychainHelper.getBipPath(bsStellar.bipDerivationPath, 0),
      })
    )
  })

  it('Should be able to sign transaction', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const sorobanServer = new stellarSDK.rpc.Server(bsStellar.network.url)
    const sourceAccount = await sorobanServer.getAccount(account.address)

    const transaction = new stellarSDK.TransactionBuilder(sourceAccount, {
      fee: '100',
      networkPassphrase: BSStellarConstants.NETWORK_PASSPHRASE_BY_NETWORK_ID[bsStellar.network.id],
    })

    transaction.addOperation(
      stellarSDK.Operation.payment({
        destination: account.address,
        asset: stellarSDK.Asset.native(),
        amount: '1',
      })
    )

    const builtTransaction = transaction.setTimeout(30).build()
    const signedTransaction = await hardwareWalletService.signTransaction(transport, builtTransaction, account)

    expect(signedTransaction).toBeDefined()
    expect(signedTransaction.signatures.length).toBeGreaterThan(0)
  })
})
