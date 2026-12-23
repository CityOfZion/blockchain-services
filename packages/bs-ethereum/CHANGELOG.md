# Change Log - @cityofzion/bs-ethereum

This log was last generated on Wed, 23 Dec 2026 22:58:46 GMT and should not be manually modified.

## 3.1.26
Wed, 23 Dec 2026 22:58:46 GMT

### Updates

- Update license and libraries

## 3.1.25
Mon, 30 Nov 2026 15:25:08 GMT

_Version update only_

## 3.1.24
Wed, 11 Nov 2026 20:00:14 GMT

### Updates

- Use BSError instead of Error

## 3.1.23
Wed, 04 Nov 2026 18:44:15 GMT

### Updates

- Normalize string when importing mnemonic
- Use DefiLlama feature for prices

## 3.1.22
Sun, 25 Oct 2026 11:58:16 GMT

### Updates

- Add sendTransactionPayload to sign and broadcast raw transaction payloads

## 3.1.21
Wed, 07 Oct 2026 19:42:56 GMT

_Version update only_

## 3.1.20
Tue, 06 Oct 2026 16:52:58 GMT

_Version update only_

## 3.1.19
Fri, 10 Jul 2026 20:46:50 GMT

### Updates

- Standardize network names
- Update COZ API routes

## 3.1.18
Wed, 17 Jun 2026 19:38:28 GMT

### Updates

- Update libraries

## 3.1.17
Wed, 17 Jun 2026 19:15:32 GMT

_Version update only_

## 3.1.16
Mon, 01 Jun 2026 21:07:39 GMT

_Version update only_

## 3.1.15
Fri, 08 May 2026 20:39:57 GMT

_Version update only_

## 3.1.14
Tue, 28 Apr 2026 18:29:40 GMT

_Version update only_

## 3.1.13
Mon, 27 Apr 2026 20:18:15 GMT

### Updates

- Add CLAUDE.md
- Add Polygon zkEVM to Ethereum list

## 3.1.12
Tue, 21 Apr 2026 16:34:29 GMT

_Version update only_

## 3.1.11
Fri, 17 Apr 2026 00:42:16 GMT

### Updates

- Migrate from BSBigNumberHelper to BSBigNumber
- WalletConnectService rewritten with Zod validation to support new params validation

## 3.1.10
Wed, 15 Apr 2026 19:43:40 GMT

### Updates

- Replace GhostMarket with Moralis for NFT handling.
- Update Axios dependency

## 3.1.9
Thu, 09 Apr 2026 18:51:16 GMT

### Updates

- Add relatedAddress property to Transaction type

## 3.1.8
Wed, 08 Apr 2026 19:25:42 GMT

### Updates

- Add blockchain and isPending properties to Transaction type

## 3.1.7
Wed, 08 Apr 2026 13:56:56 GMT

_Version update only_

## 3.1.6
Wed, 01 Apr 2026 15:09:44 GMT

### Updates

- Add wait for nonce

## 3.1.5
Tue, 31 Mar 2026 18:49:48 GMT

### Updates

- Add nonce in Ethereum transfer

## 3.1.4
Thu, 26 Mar 2026 19:08:54 GMT

### Updates

- Prefix internal methods with underscore and remove tokenType/type from transaction events
- Make TokenServiceEthereum generic and re-enable skipped tests
- Improve service name typings

## 3.1.3
Mon, 23 Mar 2026 16:17:33 GMT

_Version update only_

## 3.1.2
Mon, 23 Mar 2026 12:43:32 GMT

### Updates

- Fix contract hash URL

## 3.1.1
Fri, 20 Mar 2026 19:51:05 GMT

### Updates

- Fix the contract length on buildContractUrl

## 3.1.0
Thu, 19 Mar 2026 16:35:03 GMT

### Updates

- Adapt transaction interfaces
- Update ESLint version
- Apply new transfer, transaction and explorer interfaces and types
- Implement new NFT event type
- Remove tokenHash in NFT event
- Remove contractHash and rename contractHashUrl to tokenUrl from token event type

## 3.0.6
Mon, 02 Mar 2026 14:32:56 GMT

### Updates

- Adjust implementations to fit the updated blockchain service interfaces that now support Bitcoin
- Fix nonce resolution of WalletConnect request

## 3.0.5
Sat, 21 Feb 2026 18:56:12 GMT

### Updates

- Update classes to align with the new generateAccount's function interface
- Replace jest to vitest

## 3.0.4
Fri, 13 Feb 2026 22:47:31 GMT

### Updates

- Fix transaction amount format

## 3.0.3
Wed, 11 Feb 2026 21:38:14 GMT

_Version update only_

## 3.0.2
Tue, 10 Feb 2026 14:48:23 GMT

_Version update only_

## 3.0.1
Fri, 06 Feb 2026 15:34:13 GMT

### Updates

- New version policy to align with other blockchain packages.
- Fit into the new NFT interfaces

## 2.17.0
Thu, 29 Jan 2026 15:41:42 GMT

### Minor changes

- Adapt to new interfaces

## 2.16.0
Tue, 27 Jan 2026 18:42:09 GMT

### Minor changes

- Change the implementations to fit new blockchain-service interfaces
- Unify transaction interface

## 2.15.1
Fri, 09 Jan 2026 18:51:04 GMT

### Patches

- Update libraries

## 2.15.0
Fri, 02 Jan 2026 18:27:28 GMT

### Minor changes

- Improve the WC's resolveParams and change the visibility of some methods

## 2.14.8
Fri, 26 Dec 2025 16:54:17 GMT

### Patches

- Change buildTransferParams visibility

## 2.14.7
Fri, 28 Nov 2025 14:03:41 GMT

_Version update only_

## 2.14.6
Mon, 17 Nov 2025 15:12:54 GMT

### Patches

- Update Dora TS SDK and create COZ_API_URL variable

## 2.14.5
Thu, 06 Nov 2025 11:54:56 GMT

### Patches

- Update ethers packages to 5.8.0

## 2.14.4
Mon, 03 Nov 2025 20:56:35 GMT

### Patches

- Update Dora TS SDK

## 2.14.3
Mon, 27 Oct 2025 14:12:54 GMT

### Patches

- Insert explorerUri to NFT response

## 2.14.2
Fri, 24 Oct 2025 22:41:54 GMT

_Version update only_

## 2.14.1
Fri, 10 Oct 2025 12:24:59 GMT

### Patches

- Implement pingNode function

## 2.14.0
Fri, 10 Oct 2025 01:36:19 GMT

### Minor changes

- Add WalletConnect support

### Patches

- General improvements
- Bump dependencies version

## 2.13.4
Mon, 06 Oct 2025 15:10:01 GMT

### Patches

- Fix getTokenPrices parameters

## 2.13.3
Wed, 01 Oct 2025 23:44:28 GMT

_Version update only_

## 2.13.2
Mon, 08 Sep 2025 19:38:54 GMT

### Patches

- Predicates should return a boolean

## 2.13.1
Tue, 02 Sep 2025 22:47:47 GMT

### Patches

- Add Solana initial implementation

## 2.13.0
Mon, 01 Sep 2025 18:24:15 GMT

### Minor changes

- Add type in transactions and remove method shared with Neo X

## 2.12.8
Tue, 19 Aug 2025 15:03:33 GMT

_Version update only_

## 2.12.7
Tue, 12 Aug 2025 18:55:01 GMT

### Patches

- Update libs

## 2.12.6
Tue, 15 Jul 2025 16:42:01 GMT

### Patches

- Improve validations for getTokenPrices

## 2.12.5
Thu, 26 Jun 2025 13:37:50 GMT

### Patches

- Fix retry validation on Ledger

## 2.12.4
Tue, 24 Jun 2025 16:33:10 GMT

_Version update only_

## 2.12.3
Tue, 10 Jun 2025 20:47:03 GMT

### Patches

- Refactor code to use new helpers

## 2.12.2
Sat, 31 May 2025 13:37:40 GMT

### Patches

- Improve formatNumber method

## 2.12.1
Thu, 29 May 2025 19:24:38 GMT

### Patches

- Update Dora TS (SDK)

## 2.12.0
Thu, 22 May 2025 23:10:38 GMT

### Minor changes

- Create the exportFullTransactionsByAddress method

### Patches

- Add pageSize param for getFullTransactionsByAddress

## 2.11.0
Tue, 06 May 2025 15:11:09 GMT

### Minor changes

- Create the getFullTransactionsByAddress method, use constants file and update Axios

## 2.10.0
Tue, 29 Apr 2025 20:48:08 GMT

### Minor changes

- Add pricing for GAS and NEO in Neo X chain, and extend FlamingoForthewinEDS to FlamingoForthewinEDSNeox

## 2.9.9
Tue, 22 Apr 2025 15:15:25 GMT

### Patches

- Change MATIC to POL native token

## 2.9.8
Wed, 16 Apr 2025 20:44:43 GMT

### Patches

- Update license
- Change default node for Polygon

## 2.9.7
Wed, 09 Apr 2025 20:52:04 GMT

### Patches

- Add ownersChains parameter in NFT requests

## 2.9.6
Fri, 28 Mar 2025 21:07:26 GMT

_Version update only_

## 2.9.5
Wed, 26 Mar 2025 18:20:32 GMT

### Patches

- Export native tokens

## 2.9.4
Fri, 14 Mar 2025 20:31:57 GMT

_Version update only_

## 2.9.3
Tue, 11 Mar 2025 18:24:06 GMT

_Version update only_

## 2.9.2
Fri, 07 Mar 2025 18:13:11 GMT

_Version update only_

## 2.9.1
Tue, 25 Feb 2025 17:58:55 GMT

### Patches

- Change untilIndex to untilIndexByBlockchainService record

## 2.9.0
Mon, 24 Feb 2025 21:18:54 GMT

### Minor changes

- Add functionality to generate address until a specific index

## 2.8.5
Wed, 05 Feb 2025 14:28:06 GMT

### Patches

- Remove the getWrappedNativeToken request and just query it locally

## 2.8.4
Tue, 04 Feb 2025 18:10:03 GMT

### Patches

- Change the Wallet to HDNode

## 2.8.3
Thu, 23 Jan 2025 18:41:17 GMT

### Patches

- Throw last error if no transfer is successful
- Add support for the chains that Ghostamarket suports

## 2.8.2
Mon, 13 Jan 2025 20:30:41 GMT

_Version update only_

## 2.8.1
Thu, 09 Jan 2025 13:28:41 GMT

_Version update only_

## 2.8.0
Tue, 07 Jan 2025 14:34:40 GMT

### Minor changes

- Add getAddressTemplateUrl and getTxTemplateUrl methods

## 2.7.11
Mon, 06 Jan 2025 15:08:15 GMT

### Patches

- Fix bug where EthersLedgerSigner's signTransaction method did not sign some transaction fields

## 2.7.10
Thu, 19 Dec 2024 22:15:45 GMT

### Patches

- Update Moralis URL
- Enhance failure handling for native token hash fetching

## 2.7.9
Wed, 18 Dec 2024 11:11:37 GMT

_Version update only_

## 2.7.8
Mon, 16 Dec 2024 19:45:17 GMT

_Version update only_

## 2.7.7
Sat, 14 Dec 2024 02:14:48 GMT

_Version update only_

## 2.7.6
Fri, 13 Dec 2024 17:18:59 GMT

_Version update only_

## 2.7.5
Wed, 04 Dec 2024 13:53:09 GMT

### Patches

- Update Linea RPC URL

## 2.7.4
Tue, 03 Dec 2024 17:21:13 GMT

### Patches

- Update RPC list

## 2.7.3
Tue, 19 Nov 2024 20:13:09 GMT

_Version update only_

## 2.7.2
Mon, 11 Nov 2024 22:23:41 GMT

_Version update only_

## 2.7.1
Thu, 07 Nov 2024 20:52:20 GMT

_Version update only_

## 2.7.0
Mon, 04 Nov 2024 22:49:56 GMT

### Minor changes

- Adjust interfaces to support account blockchain

## 2.6.2
Fri, 11 Oct 2024 19:26:03 GMT

### Updates

- Adjust integration tests

## 2.6.1
Wed, 09 Oct 2024 18:36:56 GMT

### Patches

- Fix imageId of Ghostmarket IPFS image and add new tests for it

## 2.6.0
Wed, 09 Oct 2024 13:15:36 GMT

### Minor changes

- Implement Neo X support for NFTs

## 2.5.0
Tue, 01 Oct 2024 20:21:36 GMT

### Minor changes

- Implement testNetwork method

## 2.4.0
Tue, 01 Oct 2024 16:41:24 GMT

### Minor changes

- Implement clone self method

### Patches

- Fix issue where the array returned by transfer method is inconsistent

## 2.3.0
Mon, 09 Sep 2024 15:52:55 GMT

### Minor changes

- Add to support ledger multi account
- Add support to send in bulk

## 2.2.13
Mon, 02 Sep 2024 16:05:12 GMT

### Patches

- Added new explorer service to NeoX

## 2.2.12
Wed, 21 Aug 2024 16:07:49 GMT

_Version update only_

## 2.2.11
Tue, 20 Aug 2024 20:50:53 GMT

_Version update only_

## 2.2.10
Tue, 20 Aug 2024 17:24:34 GMT

_Version update only_

## 2.2.9
Thu, 15 Aug 2024 20:31:52 GMT

### Patches

- Change transaction transfer to type 2

## 2.2.8
Mon, 12 Aug 2024 21:13:30 GMT

### Patches

- Remove console.log

## 2.2.7
Mon, 12 Aug 2024 20:59:02 GMT

### Patches

- Fix balance error when there is ERC721 and transactions by address not returning all transfers

## 2.2.6
Fri, 09 Aug 2024 20:04:44 GMT

### Patches

- Fix error when making a transaction with NeoX on TestNet

## 2.2.5
Wed, 07 Aug 2024 19:36:45 GMT

### Patches

- Adapt BlockscoutNeoXBDSEthereum to expect errors to be responded to with status code 200

## 2.2.4
Wed, 07 Aug 2024 16:51:33 GMT

### Patches

- Fix error when making a transaction with NeoX on TestNet

## 2.2.3
Wed, 07 Aug 2024 14:42:22 GMT

### Patches

- Fix time format

## 2.2.2
Tue, 06 Aug 2024 00:34:36 GMT

### Patches

- Fix getTokenPrices method wrong slice

## 2.2.1
Mon, 05 Aug 2024 21:00:40 GMT

### Patches

- Fixes for token prices

## 2.2.0
Fri, 02 Aug 2024 15:38:35 GMT

### Minor changes

- Implement new BlockchainDataService for NeoX using Blockscout

## 2.1.2
Tue, 30 Jul 2024 18:09:30 GMT

### Patches

- Fix GhostMarket IPFS NFT image

## 2.1.1
Mon, 29 Jul 2024 14:31:19 GMT

### Patches

- Converting Moralis values and Fix normalization hash issues

## 2.1.0
Tue, 23 Jul 2024 21:44:02 GMT

### Minor changes

- Moralis support

## 2.0.3
Thu, 18 Jul 2024 00:45:56 GMT

### Patches

- Fix for EthersLedgerSigner instantiation

## 2.0.2
Wed, 17 Jul 2024 16:13:43 GMT

### Patches

- Refactor related to multi network

## 2.0.1
Mon, 15 Jul 2024 18:05:28 GMT

### Patches

- Adapt constants to work with multi chain

## 2.0.0
Fri, 12 Jul 2024 00:06:10 GMT

### Breaking changes

- Add support to EVM

## 1.4.3
Thu, 27 Jun 2024 21:15:08 GMT

_Version update only_

## 1.4.2
Thu, 20 Jun 2024 20:15:18 GMT

### Patches

- Pass this.emitter when creating LedgerSigner within the connect method

## 1.4.1
Thu, 20 Jun 2024 16:23:59 GMT

### Patches

- Emit "getSignatureEnd" when throws an error and fix errors when try to invoke some methods

## 1.4.0
Wed, 19 Jun 2024 15:40:02 GMT

### Minor changes

- Add emitter in LedgerServiceNeo3

## 1.3.0
Wed, 19 Jun 2024 03:12:58 GMT

### Minor changes

- Create a new ethers Signer for Ledger

## 1.2.4
Tue, 11 Jun 2024 19:22:55 GMT

### Patches

- Added Has Token method
- Extend new CryptoCompareEDS class to get support to token price history

### Updates

- Added Has Token method interface

## 1.2.3
Thu, 06 Jun 2024 14:55:18 GMT

### Patches

-  Add new method to get rpc list

## 1.2.2
Fri, 26 Apr 2024 22:48:55 GMT

### Patches

- fix error to sign transaction when trying to transfer without ledger

## 1.2.1
Mon, 22 Apr 2024 21:49:50 GMT

### Patches

- Change Bitquery implementation to get information from mirror

## 1.2.0
Mon, 15 Apr 2024 20:14:54 GMT

### Minor changes

- Adaptation to work with the bs-electron package

## 1.1.0
Thu, 04 Apr 2024 19:52:20 GMT

### Minor changes

- Add ledger support

### Patches

- Change Goerli to Sepolia and call RPC using testnet instead of Bitquery

## 1.0.4
Mon, 04 Mar 2024 21:53:09 GMT

### Patches

- fix wrong calculated fee

## 1.0.3
Wed, 28 Feb 2024 17:43:01 GMT

### Patches

- Add creator infomations in nft methods return

## 1.0.2
Tue, 27 Feb 2024 20:29:09 GMT

### Patches

- Remove the mining wait in the transfer method to avoid long promises that take time to resolve.

## 1.0.1
Thu, 22 Feb 2024 16:49:56 GMT

### Patches

- Fix getTokenPrices that is returning a wrong price for ETH token address

## 1.0.0
Fri, 16 Feb 2024 16:13:22 GMT

### Breaking changes

- Change bitquery providers to receive apiKey on class initialization

## 0.9.1
Tue, 30 Jan 2024 18:26:00 GMT

### Patches

- Fixed bug with repeated ETH token in getBalance method

## 0.9.0
Tue, 05 Dec 2023 18:42:10 GMT

### Minor changes

- Inserted within the TokenPricesResponse type the token hash

### Patches

- Fixed issue with the getBalance method that returned negative numbers and the wrong ETH value

