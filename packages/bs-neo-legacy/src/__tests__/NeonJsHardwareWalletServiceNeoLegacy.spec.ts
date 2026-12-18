import Transport from '@ledgerhq/hw-transport'
import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import { NeonJsHardwareWalletServiceNeoLegacy } from '../services/hardware-wallet/NeonJsHardwareWalletServiceNeoLegacy'
import { BSNeoLegacyConstants } from '../constants/BSNeoLegacyConstants'
import { BSNeoLegacy } from '../BSNeoLegacy'
import { BSKeychainHelper } from '@cityofzion/blockchain-service'

let bsNeoLegacy: BSNeoLegacy
let transport: Transport
let hardwareWalletService: NeonJsHardwareWalletServiceNeoLegacy

describe.skip('NeonJsHardwareWalletServiceNeoLegacy', () => {
  beforeAll(async () => {
    bsNeoLegacy = new BSNeoLegacy(BSNeoLegacyConstants.TESTNET_NETWORK)
    transport = await TransportNodeHid.create()
    hardwareWalletService = new NeonJsHardwareWalletServiceNeoLegacy(bsNeoLegacy, async () => transport)
  })

  it('Should be able to get all accounts automatically', async () => {
    const accounts = await hardwareWalletService.getAccounts(transport)

    expect(accounts.length).toBeGreaterThan(1)
    expect(accounts).toEqual(
      accounts.map((_, index) =>
        expect.objectContaining({
          address: expect.any(String),
          key: expect.any(String),
          type: 'publicKey',
          bipPath: BSKeychainHelper.getBipPath(bsNeoLegacy.bipDerivationPath, index),
        })
      )
    )
  })

  it('Should be able to get all accounts until index', async () => {
    const firstAccount = await hardwareWalletService.getAccount(transport, 0)
    const accounts = await hardwareWalletService.getAccounts(transport, {
      neoLegacy: {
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
          bipPath: BSKeychainHelper.getBipPath(bsNeoLegacy.bipDerivationPath, index),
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
        bipPath: BSKeychainHelper.getBipPath(bsNeoLegacy.bipDerivationPath, 0),
      })
    )
  })
})
