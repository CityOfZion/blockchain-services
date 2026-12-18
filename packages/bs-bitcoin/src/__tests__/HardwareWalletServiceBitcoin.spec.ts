import Transport from '@ledgerhq/hw-transport'
import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import type { IBSBitcoin, TBSBitcoinName, TTatumUtxosResponse } from '../types'
import {
  BSBigHumanAmount,
  BSKeychainHelper,
  type THardwareWalletServiceGetTransport,
} from '@cityofzion/blockchain-service'
import { BSBitcoinConstants } from '../constants/BSBitcoinConstants'
import { BSBitcoin } from '../BSBitcoin'
import { HardwareWalletServiceBitcoin } from '../services/hardware-wallet/HardwareWalletServiceBitcoin'
import * as bitcoinjs from 'bitcoinjs-lib'
import { BSBitcoinTatumHelper } from '../helpers/BSBitcoinTatumHelper'

let service: IBSBitcoin
let transport: Transport
let hardwareWalletService: HardwareWalletServiceBitcoin
let getTransport: THardwareWalletServiceGetTransport<TBSBitcoinName>

describe.skip('HardwareWalletServiceBitcoin', () => {
  beforeEach(async () => {
    if (transport) await transport.close()

    transport = await TransportNodeHid.create()

    getTransport = async () => transport

    service = new BSBitcoin(undefined, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)
  })

  it.skip('Should be able to get all accounts automatically', async () => {
    const accounts = await hardwareWalletService.getAccounts(transport)

    expect(accounts.length).toBeGreaterThan(1)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, index),
          isHardwareWallet: true,
          blockchain: 'bitcoin',
        })
      )
    )
  })

  it.skip('Should be able to get all accounts until index', async () => {
    const firstAccount = await hardwareWalletService.getAccount(transport, 0)
    const accounts = await hardwareWalletService.getAccounts(transport, {
      bitcoin: {
        [firstAccount.address]: 6,
      },
    })

    expect(accounts.length).toBe(7)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, index),
          isHardwareWallet: true,
          blockchain: 'bitcoin',
        })
      )
    )
  })

  it.skip('Should be able to get account', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)

    expect(account).toEqual({
      address: expect.any(String),
      key: expect.any(String),
      type: 'publicKey',
      bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, 0),
      isHardwareWallet: true,
      blockchain: 'bitcoin',
    })
  })

  it.skip('Should be able to sign message', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const response = await hardwareWalletService.signMessage({ message: 'My message', account, transport })

    expect(response).toEqual({
      signature: expect.any(String),
      messageHash: expect.any(String),
    })
  })

  it.skip('Should be able to get all accounts automatically using Testnet', async () => {
    service = new BSBitcoin(BSBitcoinConstants.TESTNET_NETWORK, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)

    const accounts = await hardwareWalletService.getAccounts(transport)

    expect(accounts.length).toBeGreaterThan(1)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, index),
          isHardwareWallet: true,
          blockchain: 'bitcoin',
        })
      )
    )
  })

  it.skip('Should be able to get all accounts until index using Testnet', async () => {
    service = new BSBitcoin(BSBitcoinConstants.TESTNET_NETWORK, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)

    const firstAccount = await hardwareWalletService.getAccount(transport, 0)
    const accounts = await hardwareWalletService.getAccounts(transport, {
      bitcoin: {
        [firstAccount.address]: 6,
      },
    })

    expect(accounts.length).toBe(7)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, index),
          isHardwareWallet: true,
          blockchain: 'bitcoin',
        })
      )
    )
  })

  it.skip('Should be able to get account using Testnet', async () => {
    service = new BSBitcoin(BSBitcoinConstants.TESTNET_NETWORK, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)

    const account = await hardwareWalletService.getAccount(transport, 0)

    expect(account).toEqual({
      address: expect.any(String),
      key: expect.any(String),
      type: 'publicKey',
      bipPath: BSKeychainHelper.getBipPath(service.bipDerivationPath, 0),
      isHardwareWallet: true,
      blockchain: 'bitcoin',
    })
  })

  it.skip('Should be able to sign transaction using Testnet', async () => {
    const network = BSBitcoinConstants.TESTNET_NETWORK

    service = new BSBitcoin(network, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)

    const account = await hardwareWalletService.getAccount(transport, 0)
    const tatumApi = BSBitcoinTatumHelper.getApi(network)
    const psbt = new bitcoinjs.Psbt({ network: bitcoinjs.networks.testnet })

    const utxosResponse = await tatumApi.get<TTatumUtxosResponse>('/v4/data/utxos', {
      params: {
        address: account.address,
        totalValue: 1_0000,
      },
    })

    for (const utxo of utxosResponse.data) {
      const { txHash, index, value } = utxo
      const { hex } = await service.blockchainDataService.getTransaction(txHash)
      const transaction = bitcoinjs.Transaction.fromHex(hex)
      const output = transaction.outs[index]

      const input: Parameters<bitcoinjs.Psbt['addInput']>[0] = {
        hash: txHash,
        index,
        nonWitnessUtxo: Buffer.from(hex, 'hex'),
        witnessUtxo: {
          script: output.script,
          value: new BSBigHumanAmount(value, BSBitcoinConstants.NATIVE_TOKEN.decimals).toUnit().toBigInt(),
        },
      }

      psbt.addInput(input)
    }

    await expect(hardwareWalletService.signTransaction({ psbt, account, transport })).resolves.not.toThrow()
  })

  it.skip('Should be able to sign message using Testnet', async () => {
    const network = BSBitcoinConstants.TESTNET_NETWORK

    service = new BSBitcoin(network, getTransport)
    hardwareWalletService = new HardwareWalletServiceBitcoin(service, getTransport)

    const account = await hardwareWalletService.getAccount(transport, 0)
    const response = await hardwareWalletService.signMessage({ message: 'My message', account, transport })

    expect(response).toEqual({
      signature: expect.any(String),
      messageHash: expect.any(String),
    })
  })
})
