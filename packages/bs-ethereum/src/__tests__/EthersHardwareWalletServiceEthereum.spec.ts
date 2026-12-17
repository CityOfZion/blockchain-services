import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import { Transaction, TransactionLike, verifyTypedData } from 'ethers'
import { EthersHardwareWalletServiceEthereum } from '../services/hardware-wallet/EthersHardwareWalletServiceEthereum'
import Transport from '@ledgerhq/hw-transport'
import { BSEthereum } from '../BSEthereum'
import { BSEthereumConstants } from '../constants/BSEthereumConstants'
import { BSKeychainHelper } from '@cityofzion/blockchain-service'

let bsEthereum: BSEthereum<'ethereum'>
let transport: Transport
let hardwareWalletService: EthersHardwareWalletServiceEthereum<'ethereum'>

describe.skip('EthersHardwareWalletServiceEthereum', () => {
  beforeAll(async () => {
    const network = BSEthereumConstants.NETWORKS_BY_EVM.ethereum.find(network => network.type === 'testnet')!

    bsEthereum = new BSEthereum('ethereum', network)
    transport = await TransportNodeHid.create()
    hardwareWalletService = new EthersHardwareWalletServiceEthereum(bsEthereum, async () => transport)
  })

  it('Should be able to get address', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const signer = hardwareWalletService.getSigner(transport, account.bipPath!)
    const address = await signer.getAddress()

    expect(address).toBeDefined()
  })

  it('Should be able to sign a message', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const signer = hardwareWalletService.getSigner(transport, account.bipPath!)
    const message = 'Hello, World!'
    const signedMessage = await signer.signMessage(message)

    expect(signedMessage).toBeDefined()
  })

  it('Should be able to sign a transaction', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const signer = hardwareWalletService.getSigner(transport, account.bipPath!)

    const transactionRecord: TransactionLike = {
      to: '0xD833aBAa9fF467A1Ea1b999316F0b33117df08Fc',
      data: '0x',
      nonce: 9,
      gasPrice: '0x05c21c',
      gasLimit: '0x5208',
      value: '0x00',
      chainId: parseInt(bsEthereum.network.id),
    }

    const transaction = Transaction.from(transactionRecord)
    const firstSignedTransaction = await signer.signTransaction(transaction)
    const secondSignedTransaction = await signer.signTransaction(transactionRecord)

    expect(firstSignedTransaction).toBeDefined()
    expect(secondSignedTransaction).toBeDefined()
  })

  it('Should be able to sign a typed data', async () => {
    const account = await hardwareWalletService.getAccount(transport, 0)
    const signer = hardwareWalletService.getSigner(transport, account.bipPath!)

    const typedData = {
      types: {
        Person: [
          {
            name: 'name',
            type: 'string',
          },
          {
            name: 'wallet',
            type: 'address',
          },
        ],
        Mail: [
          {
            name: 'from',
            type: 'Person',
          },
          {
            name: 'to',
            type: 'Person',
          },
          {
            name: 'contents',
            type: 'string',
          },
        ],
      },
      primaryType: 'Mail',
      domain: {
        name: 'Ether Mail',
        version: '1',
        chainId: 1,
        verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC',
      },
      message: {
        from: {
          name: 'Cow',
          wallet: '0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826',
        },
        to: {
          name: 'Bob',
          wallet: '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB',
        },
        contents: 'Hello, Bob!',
        oiiir: 'dsadsada',
      },
    }

    const signature = await signer.signTypedData(typedData.domain, typedData.types, typedData.message)
    const signatureAddress = verifyTypedData(typedData.domain, typedData.types, typedData.message, signature)
    const address = await signer.getAddress()

    expect(signatureAddress).toEqual(address)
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
          bipPath: BSKeychainHelper.getBipPath(bsEthereum.bipDerivationPath, index),
        })
      )
    )
  })

  it('Should be able to get all accounts until index', async () => {
    const firstAccount = await hardwareWalletService.getAccount(transport, 0)

    const accounts = await hardwareWalletService.getAccounts(transport, {
      ethereum: {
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
          bipPath: BSKeychainHelper.getBipPath(bsEthereum.bipDerivationPath, index),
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
        bipPath: BSKeychainHelper.getBipPath(bsEthereum.bipDerivationPath, 0),
      })
    )
  })
})
