import { BSSolana } from '../BSSolana'
import { BSSolanaConstants } from '../constants/BSSolanaConstants'
import TransportNodeHid from '@ledgerhq/hw-transport-node-hid'
import { BSKeychainHelper, BSUtilsHelper } from '@cityofzion/blockchain-service'
import * as solanaKit from '@solana/kit'

const mnemonic = process.env.TEST_MNEMONIC
let accountKeypair: { base58Key: string; base58Address: string }
let bsSolana: BSSolana

const splToken = {
  hash: 'Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr',
  name: 'Test SPL Token',
  symbol: 'TST',
  decimals: 6,
}

describe('BSSolana', () => {
  beforeEach(async () => {
    bsSolana = new BSSolana(BSSolanaConstants.TESTNET_NETWORK)

    await BSUtilsHelper.wait(2000) // Wait 2 seconds to avoid rate limit
  })

  beforeAll(async () => {
    const bipPath = BSKeychainHelper.getBipPath(BSSolanaConstants.DEFAULT_BIP_DERIVATION_PATH, 0)
    const keyBuffer = BSKeychainHelper.generateEd25519KeyFromMnemonic(mnemonic, bipPath)
    const signer = await solanaKit.createKeyPairSignerFromPrivateKeyBytes(keyBuffer)
    const publicKeyBytes = solanaKit.getBase58Encoder().encode(signer.address)
    const secretKey64 = new Uint8Array(64)

    secretKey64.set(keyBuffer, 0)
    secretKey64.set(publicKeyBytes, 32)

    const base58Key = solanaKit.getBase58Decoder().decode(secretKey64)

    accountKeypair = {
      base58Key,
      base58Address: signer.address,
    }
  })

  it('Should be able to validate an address', () => {
    const validAddress = accountKeypair.base58Address
    const invalidAddress = 'invalid address'
    const anotherInvalidAddress = '0x0000000000000000000000000000000000000000'

    expect(bsSolana.validateAddress(validAddress)).toBeTruthy()
    expect(bsSolana.validateAddress(invalidAddress)).toBeFalsy()
    expect(bsSolana.validateAddress(anotherInvalidAddress)).toBeFalsy()
  })

  it('Should be able to validate a key', () => {
    const validKey = accountKeypair.base58Key
    const invalidKey = 'invalid key'

    expect(bsSolana.validateKey(validKey)).toBeTruthy()
    expect(bsSolana.validateKey(invalidKey)).toBeFalsy()
  })

  it('Should be able to validate a memo', () => {
    expect(bsSolana.validateMemo('123456789')).toBeTruthy()
    expect(bsSolana.validateMemo('a'.repeat(BSSolanaConstants.MEMO_MAX_BYTES))).toBeTruthy()
    expect(bsSolana.validateMemo('a'.repeat(BSSolanaConstants.MEMO_MAX_BYTES + 1))).toBeFalsy()
    expect(bsSolana.validateMemo('é'.repeat(BSSolanaConstants.MEMO_MAX_BYTES / 2 + 1))).toBeFalsy()
  })

  it('Should be able to generate an account from mnemonic', async () => {
    const generatedAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 0)

    expect(generatedAccount.address).toEqual(accountKeypair.base58Address)
    expect(generatedAccount.key).toEqual(accountKeypair.base58Key)
  })

  it('Should be able to generate an account from key', async () => {
    const generatedAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)

    expect(generatedAccount.address).toEqual(accountKeypair.base58Address)
    expect(generatedAccount.key).toEqual(accountKeypair.base58Key)
  })

  it('Should be able to ping network', async () => {
    const response = await bsSolana.pingNetwork(BSSolanaConstants.MAINNET_NETWORK.url)

    expect(response).toEqual({
      latency: expect.any(Number),
      url: BSSolanaConstants.MAINNET_NETWORK.url,
      height: expect.any(Number),
    })
  })

  it('Should be able to calculate transfer fee of the native token', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)

    const fee = await bsSolana.calculateTransferFee({
      senderAccount,
      intents: [
        {
          amount: '0.1',
          receiverAddress: accountKeypair.base58Address,
          token: BSSolanaConstants.NATIVE_TOKEN,
        },
      ],
    })

    expect(fee).toMatch(/^0\.0\d*[1-9]$/)
  })

  it('Should be able to calculate transfer fee of the native token with memo', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)

    const fee = await bsSolana.calculateTransferFee({
      senderAccount,
      intents: [
        {
          amount: '0.1',
          receiverAddress: accountKeypair.base58Address,
          token: BSSolanaConstants.NATIVE_TOKEN,
        },
      ],
      memo: 'test memo',
    })

    expect(fee).toMatch(/^0\.0\d*[1-9]$/)
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it('Should be able to calculate transfer fee of a SPL token', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)

    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 1)

    const fee = await bsSolana.calculateTransferFee({
      senderAccount,
      intents: [
        {
          amount: '0.1',
          receiverAddress: receiverAccount.address,
          token: splToken,
        },
      ],
    })

    expect(fee).toMatch(/^0\.0\d*[1-9]$/)
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it('Should be able to calculate transfer fee for more than one intent', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)
    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 1)

    const fee = await bsSolana.calculateTransferFee({
      senderAccount,
      intents: [
        {
          amount: '0.1',
          receiverAddress: receiverAccount.address,
          token: BSSolanaConstants.NATIVE_TOKEN,
        },
        {
          amount: '0.1',
          receiverAddress: receiverAccount.address,
          token: splToken,
        },
      ],
    })

    expect(fee).toMatch(/^0\.0\d*[1-9]$/)
  })

  it.skip('Should be able to transfer the native token', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)
    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 1)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address
    const token = BSSolanaConstants.NATIVE_TOKEN

    const transactions = await bsSolana.transfer({
      senderAccount,
      intents: [{ amount, receiverAddress, token }],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transfer',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: undefined,
            token,
          },
        ],
      },
    ])
  })

  it.skip('Should be able to transfer the native token with memo', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)
    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 1)
    const memo = 'test memo'

    const [transaction] = await bsSolana.transfer({
      senderAccount,
      intents: [{ amount: '0.001', receiverAddress: receiverAccount.address, token: BSSolanaConstants.NATIVE_TOKEN }],
      memo,
    })

    expect(transaction.memo).toBe(memo)

    await BSUtilsHelper.wait(20000)

    const fetchedTransaction = await bsSolana.blockchainDataService.getTransaction(transaction.txId)

    expect(fetchedTransaction.memo).toBe(memo)
  })

  it('Should not be able to transfer with an invalid memo', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)

    await expect(
      bsSolana.transfer({
        senderAccount,
        intents: [
          { amount: '0.001', receiverAddress: accountKeypair.base58Address, token: BSSolanaConstants.NATIVE_TOKEN },
        ],
        memo: 'a'.repeat(BSSolanaConstants.MEMO_MAX_BYTES + 1),
      })
    ).rejects.toMatchObject({ code: 'INVALID_MEMO' })
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it.skip('Should be able to transfer a SPL token', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)
    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 1)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address

    const transactions = await bsSolana.transfer({
      senderAccount,
      intents: [{ amount, receiverAddress, token: splToken }],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transferChecked',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: expect.any(String),
            token: splToken,
          },
        ],
      },
    ])
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it.skip('Should be able to transfer more than one intent', async () => {
    const senderAccount = await bsSolana.generateAccountFromKey(accountKeypair.base58Key)
    const receiverAccount = await bsSolana.generateAccountFromMnemonic(mnemonic, 2)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address
    const token = BSSolanaConstants.NATIVE_TOKEN

    const transactions = await bsSolana.transfer({
      senderAccount,
      intents: [
        {
          amount,
          receiverAddress,
          token,
        },
        {
          amount,
          receiverAddress,
          token: splToken,
        },
      ],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transfer',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: undefined,
            token,
          },
          {
            eventType: 'token',
            amount,
            methodName: 'transferChecked',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: expect.any(String),
            token: splToken,
          },
        ],
      },
    ])
  })

  it('Should be able to validate an domain', () => {
    expect(bsSolana.validateNameServiceDomainFormat('bonfida.sol')).toBeTruthy()
    expect(bsSolana.validateNameServiceDomainFormat('bonfida.sns')).toBeTruthy()
    expect(bsSolana.validateNameServiceDomainFormat('invalid')).toBeFalsy()
  })

  it('Should be able to resolve a name service domain', async () => {
    const newBSSolana = new BSSolana(BSSolanaConstants.MAINNET_NETWORK)
    const address = 'Fw1ETanDZafof7xEULsnq9UY6o71Tpds89tNwPkWLb1v'
    const firstResponse = await newBSSolana.resolveNameServiceDomain('bonfida.sol')

    expect(firstResponse).toEqual(address)

    const secondResponse = await newBSSolana.resolveNameServiceDomain('bonfida.sns')

    expect(secondResponse).toEqual(address)
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it.skip('Should be able to calculate transfer fee for more than one intent using Ledger', async () => {
    const transport = await TransportNodeHid.create()
    const service = new BSSolana(BSSolanaConstants.TESTNET_NETWORK, async () => transport)
    const senderAccount = await service.hardwareWalletService.getAccount(transport, 0)
    const receiverAccount = await service.hardwareWalletService.getAccount(transport, 1)

    const fee = await service.calculateTransferFee({
      senderAccount,
      intents: [
        {
          amount: '0.1',
          receiverAddress: receiverAccount.address,
          token: BSSolanaConstants.NATIVE_TOKEN,
        },
        {
          amount: '0.1',
          receiverAddress: receiverAccount.address,
          token: splToken,
        },
      ],
    })

    expect(fee).toEqual(expect.any(String))
  })

  it.skip('Should be able to transfer the native token using Ledger', async () => {
    const transport = await TransportNodeHid.create()
    const service = new BSSolana(BSSolanaConstants.TESTNET_NETWORK, async () => transport)
    const senderAccount = await service.hardwareWalletService.getAccount(transport, 0)
    const receiverAccount = await service.hardwareWalletService.getAccount(transport, 1)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address
    const token = BSSolanaConstants.NATIVE_TOKEN

    const transactions = await service.transfer({
      senderAccount,
      intents: [{ amount, receiverAddress, token }],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transfer',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: undefined,
            token,
          },
        ],
      },
    ])
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it.skip('Should be able to transfer a SPL token using Ledger', async () => {
    const transport = await TransportNodeHid.create()
    const service = new BSSolana(BSSolanaConstants.TESTNET_NETWORK, async () => transport)
    const senderAccount = await service.hardwareWalletService.getAccount(transport, 0)
    const receiverAccount = await service.hardwareWalletService.getAccount(transport, 1)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address

    const transactions = await service.transfer({
      senderAccount,
      intents: [{ amount, receiverAddress, token: splToken }],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transferChecked',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: expect.any(String),
            token: splToken,
          },
        ],
      },
    ])
  })

  // Use https://spl-token-faucet.com to get some tokens to test this
  it.skip('Should be able to transfer more than one intent using Ledger', async () => {
    const transport = await TransportNodeHid.create()
    const service = new BSSolana(BSSolanaConstants.TESTNET_NETWORK, async () => transport)
    const senderAccount = await service.hardwareWalletService.getAccount(transport, 0)
    const receiverAccount = await service.hardwareWalletService.getAccount(transport, 1)
    const amount = '0.1'
    const receiverAddress = receiverAccount.address
    const token = BSSolanaConstants.NATIVE_TOKEN

    const transactions = await service.transfer({
      senderAccount,
      intents: [
        {
          amount,
          receiverAddress,
          token,
        },
        {
          amount,
          receiverAddress,
          token: splToken,
        },
      ],
    })

    expect(transactions).toEqual([
      {
        txId: expect.any(String),
        txIdUrl: expect.any(String),
        date: expect.any(String),
        blockchain: 'solana',
        isPending: true,
        relatedAddress: senderAccount.address,
        networkFeeAmount: expect.stringMatching(/^\d+(\.\d+)?$/),
        view: 'default',
        events: [
          {
            eventType: 'token',
            amount,
            methodName: 'transfer',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: undefined,
            token,
          },
          {
            eventType: 'token',
            amount,
            methodName: 'transferChecked',
            from: senderAccount.address,
            fromUrl: expect.any(String),
            to: receiverAddress,
            toUrl: expect.any(String),
            tokenUrl: expect.any(String),
            token: splToken,
          },
        ],
      },
    ])
  })
})
