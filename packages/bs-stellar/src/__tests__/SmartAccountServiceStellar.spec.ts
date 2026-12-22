import crypto from 'node:crypto'
import * as stellarSDK from '@stellar/stellar-sdk'
import { BSError, type TBSAccount } from '@cityofzion/blockchain-service'
import { MemoryStorage } from 'smart-account-kit'
import { BSStellar } from '../BSStellar'
import { BSStellarConstants } from '../constants/BSStellarConstants'
import { SmartAccountServiceStellar } from '../services/smart-account/SmartAccountServiceStellar'
import type { TBSStellarName, TBSStellarSmartAccountNetworkConfig, TBSStellarWebAuthn } from '../types'

const RP_ID = 'neon.coz.io'
const RP_NAME = 'Neon Wallet'

type TSoftwareCredential = {
  id: string
  privateKey: crypto.KeyObject
  publicKey: crypto.KeyObject
}

/**
 * Software WebAuthn authenticator with a real P-256 key, so the full on-chain flow can run without a device.
 * It returns SPKI public keys and DER signatures, like the platform authenticators do.
 */
class SoftwareAuthenticator {
  readonly credentials: TSoftwareCredential[] = []
  rejectNext = false

  readonly webAuthn: TBSStellarWebAuthn = {
    startRegistration: async ({ optionsJSON }) => {
      this.#throwIfRejected()

      const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
      const id = crypto.randomBytes(16).toString('base64url')

      this.credentials.push({ id, privateKey, publicKey })

      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: 'webauthn.create', challenge: optionsJSON.challenge, origin: `https://${RP_ID}` })
      ).toString('base64url')

      return {
        id,
        rawId: id,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON,
          attestationObject: '',
          publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64url'),
          publicKeyAlgorithm: -7,
        },
      }
    },

    startAuthentication: async ({ optionsJSON }) => {
      this.#throwIfRejected()

      const allowedIds = optionsJSON.allowCredentials?.map(({ id }) => id)
      const credential = allowedIds
        ? this.credentials.find(({ id }) => allowedIds.includes(id))
        : this.credentials[this.credentials.length - 1]

      if (!credential) throw Object.assign(new Error('No credential available'), { name: 'NotAllowedError' })

      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: 'webauthn.get', challenge: optionsJSON.challenge, origin: `https://${RP_ID}` })
      )
      // rpIdHash || flags (user present + user verified) || sign counter
      const authenticatorData = Buffer.concat([
        crypto
          .createHash('sha256')
          .update(optionsJSON.rpId ?? RP_ID)
          .digest(),
        Buffer.from([0x05]),
        Buffer.alloc(4),
      ])
      const signature = crypto.sign(
        'sha256',
        Buffer.concat([authenticatorData, crypto.createHash('sha256').update(clientDataJSON).digest()]),
        credential.privateKey
      )

      return {
        id: credential.id,
        rawId: credential.id,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          authenticatorData: authenticatorData.toString('base64url'),
          clientDataJSON: clientDataJSON.toString('base64url'),
          signature: signature.toString('base64url'),
        },
      }
    },
  }

  #throwIfRejected() {
    if (!this.rejectNext) return

    this.rejectNext = false
    throw Object.assign(new Error('The operation was cancelled'), { name: 'NotAllowedError' })
  }
}

const getErrorCode = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (error) {
    return error instanceof BSError ? error.code : (error as Error).name
  }

  return undefined
}

// Smart accounts are only available on mainnet, so the tests stub a testnet config. stellar-accounts v0.8.0 deployment from the kit's docs.
const TESTNET_CONFIG: TBSStellarSmartAccountNetworkConfig = {
  accountWasmHash: 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1',
  webAuthnVerifierAddress: 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F',
  relayerUrl: 'https://channels.openzeppelin.com/testnet',
  relayerApiKey: process.env.TEST_STELLAR_RELAYER_API_KEY ?? '',
}

const getNetworkConfig = SmartAccountServiceStellar.prototype._getNetworkConfig

describe('SmartAccountServiceStellar', () => {
  beforeAll(() => {
    vi.spyOn(SmartAccountServiceStellar.prototype, '_getNetworkConfig').mockReturnValue(TESTNET_CONFIG)
  })

  afterAll(() => {
    vi.restoreAllMocks()
  })

  describe('Without network', () => {
    let authenticator: SoftwareAuthenticator
    let bsStellar: BSStellar

    beforeEach(() => {
      authenticator = new SoftwareAuthenticator()
      bsStellar = new BSStellar(BSStellarConstants.TESTNET_NETWORK, undefined, {
        webAuthn: authenticator.webAuthn,
        rpId: RP_ID,
        rpName: RP_NAME,
        storage: new MemoryStorage(),
      })
    })

    it('Should keep the WebAuthn options passed to BSStellar', () => {
      expect(bsStellar.smartAccountService.webAuthn).toBe(authenticator.webAuthn)
      expect(bsStellar.smartAccountService.rpId).toBe(RP_ID)
      expect(bsStellar.smartAccountService.rpName).toBe(RP_NAME)
    })

    it('Should throw WEBAUTHN_NOT_FOUND when the WebAuthn options are missing', async () => {
      const service = new BSStellar(BSStellarConstants.TESTNET_NETWORK)

      expect(await getErrorCode(service.smartAccountService.createAccount({ userName: 'test' }))).toBe(
        'WEBAUTHN_NOT_FOUND'
      )
      expect(await getErrorCode(service.smartAccountService.getAccount())).toBe('WEBAUTHN_NOT_FOUND')
    })

    it('Should have a smart account config on mainnet', () => {
      bsStellar.setNetwork(BSStellarConstants.MAINNET_NETWORK)

      expect(getNetworkConfig.call(bsStellar.smartAccountService)).toEqual({
        accountWasmHash: BSStellarConstants.SMART_ACCOUNT_WASM_HASH,
        webAuthnVerifierAddress: BSStellarConstants.SMART_ACCOUNT_WEBAUTHN_VERIFIER_ADDRESS,
        relayerUrl: BSStellarConstants.SMART_ACCOUNT_RELAYER_URL,
        relayerApiKey: BSStellarConstants.SMART_ACCOUNT_RELAYER_API_KEY,
      })
    })

    it('Should throw INVALID_NETWORK outside mainnet', async () => {
      expect(
        await getErrorCode(Promise.resolve().then(() => getNetworkConfig.call(bsStellar.smartAccountService)))
      ).toBe('INVALID_NETWORK')
    })

    it('Should throw the passkey error when the passkey prompt is rejected', async () => {
      authenticator.rejectNext = true

      expect(await getErrorCode(bsStellar.smartAccountService.getAccount())).toBe('NotAllowedError')
    })

    it('Should resolve the SAC address for native and classic tokens', () => {
      const service = bsStellar
      const passphrase = stellarSDK.Networks.TESTNET
      const issuer = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'
      const contract = stellarSDK.Asset.native().contractId(passphrase)

      expect(service._getTokenContract(BSStellarConstants.NATIVE_TOKEN.hash, 'XLM')).toBe(contract)
      expect(service._getTokenContract(issuer, 'BTC')).toBe(new stellarSDK.Asset('BTC', issuer).contractId(passphrase))
      expect(service._getTokenContract(contract, 'ANY')).toBe(contract)
    })

    it('Should not transfer with a memo, because the relayer would drop it', async () => {
      const account: TBSAccount<TBSStellarName> = {
        type: 'smart',
        key: crypto.randomBytes(16).toString('base64url'),
        address: stellarSDK.StrKey.encodeContract(crypto.randomBytes(32)),
        blockchain: 'stellar',
      }

      const transfer = bsStellar.transfer({
        senderAccount: account,
        memo: 'memo',
        intents: [{ receiverAddress: account.address, amount: '1', token: BSStellarConstants.NATIVE_TOKEN }],
      })

      expect(await getErrorCode(transfer)).toBe('MEMO_NOT_SUPPORTED')
    })

    it('Should not transfer more than one intent in the same transaction', async () => {
      const account: TBSAccount<TBSStellarName> = {
        type: 'smart',
        key: crypto.randomBytes(16).toString('base64url'),
        address: stellarSDK.StrKey.encodeContract(crypto.randomBytes(32)),
        blockchain: 'stellar',
      }
      const intent = { receiverAddress: account.address, amount: '1', token: BSStellarConstants.NATIVE_TOKEN }

      expect(await getErrorCode(bsStellar.transfer({ senderAccount: account, intents: [intent, intent] }))).toBe(
        'MULTI_TRANSFER_NOT_SUPPORTED'
      )
      expect(await getErrorCode(bsStellar.transfer({ senderAccount: account, intents: [] }))).toBe(
        'MULTI_TRANSFER_NOT_SUPPORTED'
      )
    })

    it('Should not sign a whole transaction or WalletConnect requests that need a keypair with a smart account', async () => {
      const account: TBSAccount<TBSStellarName> = {
        type: 'smart',
        key: crypto.randomBytes(16).toString('base64url'),
        address: stellarSDK.StrKey.encodeContract(crypto.randomBytes(32)),
        blockchain: 'stellar',
      }
      const source = new stellarSDK.Account(stellarSDK.Keypair.random().publicKey(), '0')
      const transaction = new stellarSDK.TransactionBuilder(source, {
        fee: stellarSDK.BASE_FEE,
        networkPassphrase: stellarSDK.Networks.TESTNET,
      })
        .addOperation(stellarSDK.Operation.manageData({ name: 'test', value: 'test' }))
        .setTimeout(0)
        .build()
      const xdr = transaction.toXdr()
      const { handlers } = bsStellar.walletConnectService

      expect(await getErrorCode(bsStellar._signTransaction(transaction, account))).toBe('METHOD_NOT_SUPPORTED')
      expect(
        await getErrorCode(handlers.stellar_signXDR.process({ account, params: { xdr }, method: 'stellar_signXDR' }))
      ).toBe('METHOD_NOT_SUPPORTED')
      expect(
        await getErrorCode(
          handlers.stellar_signMessage.process({ account, params: { message: 'test' }, method: 'stellar_signMessage' })
        )
      ).toBe('METHOD_NOT_SUPPORTED')
      expect(
        await getErrorCode(
          handlers.stellar_signAuthEntry.process({ account, params: { xdr }, method: 'stellar_signAuthEntry' })
        )
      ).toBe('METHOD_NOT_SUPPORTED')
    })

    it('Should only sign transactions with one invokeHostFunction operation', () => {
      const source = new stellarSDK.Account(stellarSDK.Keypair.random().publicKey(), '0')
      const transaction = new stellarSDK.TransactionBuilder(source, {
        fee: stellarSDK.BASE_FEE,
        networkPassphrase: stellarSDK.Networks.TESTNET,
      })
        .addOperation(stellarSDK.Operation.manageData({ name: 'test', value: 'test' }))
        .setTimeout(0)
        .build()

      expect(() => SmartAccountServiceStellar._getHostFunction(transaction)).toThrow(BSError)
    })
  })

  // Runs against testnet: deploys a real smart account through the relayer, funds it and transfers from it
  describe('On testnet', () => {
    const authenticator = new SoftwareAuthenticator()
    // Stands in for the app's persistent storage, shared across "restarts"
    const storage = new MemoryStorage()
    const bsStellar = new BSStellar(BSStellarConstants.TESTNET_NETWORK, undefined, {
      webAuthn: authenticator.webAuthn,
      rpId: RP_ID,
      rpName: RP_NAME,
      storage,
    })
    const funder = stellarSDK.Keypair.random()
    const xlmContract = stellarSDK.Asset.native().contractId(stellarSDK.Networks.TESTNET)

    let account: TBSAccount<TBSStellarName>

    const expectTransactionSuccess = async (hash: string) => {
      const result = await bsStellar._sorobanServer.pollTransaction(hash, { attempts: 30 })
      expect(result.status).toBe(stellarSDK.rpc.Api.GetTransactionStatus.SUCCESS)
    }

    const getXlmBalance = async (address: string) => {
      const transaction = new stellarSDK.TransactionBuilder(new stellarSDK.Account(funder.publicKey(), '0'), {
        fee: stellarSDK.BASE_FEE,
        networkPassphrase: stellarSDK.Networks.TESTNET,
      })
        .addOperation(
          stellarSDK.Operation.invokeContractFunction({
            contract: xlmContract,
            function: 'balance',
            args: [stellarSDK.nativeToScVal(address, { type: 'address' })],
          })
        )
        .setTimeout(30)
        .build()

      const simulation = await bsStellar._sorobanServer.simulateTransaction(transaction)
      if (!stellarSDK.rpc.Api.isSimulationSuccess(simulation)) throw new Error('Balance simulation failed')

      return BigInt(stellarSDK.scValToNative(simulation.result!.retval))
    }

    beforeAll(async () => {
      await bsStellar.faucet(funder.publicKey())
    })

    it('Should create and deploy a smart account', async () => {
      account = await bsStellar.smartAccountService.createAccount({ userName: 'test' })

      expect(account).toEqual({
        type: 'smart',
        key: authenticator.credentials[0].id,
        address: expect.any(String),
        blockchain: 'stellar',
      })
      expect(stellarSDK.StrKey.isValidContract(account.address)).toBe(true)
    })

    it('Should get the same smart account from its passkey', async () => {
      const fetchedAccount = await bsStellar.smartAccountService.getAccount()

      expect(fetchedAccount).toEqual(account)
    })

    it('Should not get an account for a passkey without a deployed contract', async () => {
      const otherAuthenticator = new SoftwareAuthenticator()
      const otherService = new BSStellar(BSStellarConstants.TESTNET_NETWORK, undefined, {
        webAuthn: otherAuthenticator.webAuthn,
        rpId: RP_ID,
        rpName: RP_NAME,
        storage: new MemoryStorage(),
      })

      await otherAuthenticator.webAuthn.startRegistration({
        optionsJSON: {
          challenge: 'AAAA',
          rp: { id: RP_ID, name: RP_NAME },
          user: { id: 'AAAA', name: 'test', displayName: 'test' },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
        },
      })

      expect(await getErrorCode(otherService.smartAccountService.getAccount())).toBe('ACCOUNT_NOT_FOUND')
    })

    it('Should transfer XLM from the smart account', async () => {
      // Fund the smart account with a classic transfer to its C address
      const funderAccount = await bsStellar.generateAccountFromKey(funder.secret())
      const fundParams = {
        senderAccount: funderAccount,
        intents: [{ receiverAddress: account.address, amount: '100', token: BSStellarConstants.NATIVE_TOKEN }],
      }

      expect(await getErrorCode(bsStellar.transfer({ ...fundParams, memo: 'fund' }))).toBe('MEMO_NOT_SUPPORTED')

      const fee = await bsStellar.calculateTransferFee(fundParams)
      expect(Number(fee)).toBeGreaterThan(0)

      const [fundTransaction] = await bsStellar.transfer(fundParams)
      await expectTransactionSuccess(fundTransaction.txId)

      const balanceBefore = await getXlmBalance(account.address)
      expect(balanceBefore).toBe(100_0000000n)
      expect(await bsStellar.blockchainDataService.getBalance(account.address)).toEqual([
        { token: BSStellarConstants.NATIVE_TOKEN, amount: '100' },
      ])

      const [transaction] = await bsStellar.transfer({
        senderAccount: account,
        intents: [{ receiverAddress: funder.publicKey(), amount: '1.5', token: BSStellarConstants.NATIVE_TOKEN }],
      })

      expect(transaction).toEqual(
        expect.objectContaining({
          txId: expect.any(String),
          isPending: true,
          relatedAddress: account.address,
          blockchain: 'stellar',
        })
      )
      await expectTransactionSuccess(transaction.txId)
      expect(await getXlmBalance(account.address)).toBe(balanceBefore - 1_5000000n)
    })

    it('Should transfer XLM from the smart account to a contract address', async () => {
      const receiverAddress = TESTNET_CONFIG.webAuthnVerifierAddress
      const receiverBalanceBefore = await getXlmBalance(receiverAddress)

      expect(await bsStellar.calculateTransferFee({ senderAccount: account, intents: [] })).toBe('0')

      const [transaction] = await bsStellar.transfer({
        senderAccount: account,
        intents: [{ receiverAddress, amount: '0.1', token: BSStellarConstants.NATIVE_TOKEN }],
      })

      await expectTransactionSuccess(transaction.txId)
      expect(await getXlmBalance(receiverAddress)).toBe(receiverBalanceBefore + 1000000n)
    })

    it('Should throw when getting the smart account transactions', async () => {
      await expect(
        bsStellar.blockchainDataService.getTransactionsByAddress({ address: account.address })
      ).rejects.toMatchObject({ code: 'METHOD_NOT_SUPPORTED' })
    })

    it('Should transfer from a new instance with the same storage, like after an app restart', async () => {
      // New BSStellar, so a new kit that isn't connected yet: it reconnects from the stored credential before signing.
      // With empty storage the kit would need the indexer's birth claim, which the testnet indexer doesn't provide.
      const restartedService = new BSStellar(BSStellarConstants.TESTNET_NETWORK, undefined, {
        webAuthn: authenticator.webAuthn,
        rpId: RP_ID,
        rpName: RP_NAME,
        storage,
      })

      const balanceBefore = await getXlmBalance(account.address)

      const [transaction] = await restartedService.transfer({
        senderAccount: account,
        intents: [{ receiverAddress: funder.publicKey(), amount: '0.25', token: BSStellarConstants.NATIVE_TOKEN }],
      })

      expect(transaction.txId).toEqual(expect.any(String))
      await expectTransactionSuccess(transaction.txId)
      expect(await getXlmBalance(account.address)).toBe(balanceBefore - 2500000n)
    })
  })
})
