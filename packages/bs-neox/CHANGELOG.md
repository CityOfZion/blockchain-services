# Change Log - @cityofzion/bs-neox

This log was last generated on Wed, 23 Dec 2026 22:58:46 GMT and should not be manually modified.

## 3.1.26
Wed, 23 Dec 2026 22:58:46 GMT

### Updates

- Remove Neo Legacy blockchain
- Update license and libraries

## 3.1.25
Mon, 30 Nov 2026 15:25:08 GMT

_Version update only_

## 3.1.24
Wed, 11 Nov 2026 20:00:14 GMT

### Updates

- Improve getNeoToken method
- Use BSError instead of Error

## 3.1.23
Wed, 04 Nov 2026 18:44:15 GMT

### Updates

- Use DefiLlama feature for prices

## 3.1.22
Sun, 25 Oct 2026 11:58:16 GMT

### Updates

- Throw error when memo is passed since it is not supported

## 3.1.21
Wed, 07 Oct 2026 19:42:56 GMT

_Version update only_

## 3.1.20
Tue, 06 Oct 2026 16:52:58 GMT

### Updates

- Add xGAS price
- Update stage API domain

## 3.1.19
Fri, 10 Jul 2026 20:46:50 GMT

### Updates

- Standardize network names and fix lint

## 3.1.18
Wed, 17 Jun 2026 19:38:28 GMT

### Updates

- Update libraries

## 3.1.17
Wed, 17 Jun 2026 19:15:32 GMT

### Updates

- Consume bridge data object in activity history

## 3.1.16
Mon, 01 Jun 2026 21:07:39 GMT

_Version update only_

## 3.1.15
Fri, 08 May 2026 20:39:57 GMT

### Updates

- Get bridge fee by contract

## 3.1.14
Tue, 28 Apr 2026 18:29:40 GMT

_Version update only_

## 3.1.13
Mon, 27 Apr 2026 20:18:15 GMT

### Updates

- Add CLAUDE.md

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

_Version update only_

## 3.1.5
Tue, 31 Mar 2026 18:49:48 GMT

_Version update only_

## 3.1.4
Thu, 26 Mar 2026 19:08:54 GMT

### Updates

- Move bridge data extraction into Neo3NeoXBridgeService with dedicated getTransactionData
- Prefix internal methods with underscore and remove legacy transaction type fields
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

_Version update only_

## 3.1.0
Thu, 19 Mar 2026 16:35:03 GMT

### Updates

- Adapt transaction interfaces
- Fix interfaces, types and update ESLint version
- Apply new transfer, transaction and explorer interfaces and types
- Implement new NFT event type
- Remove tokenHash in NFT event
- Remove contractHash and rename contractHashUrl to tokenUrl from token event type

## 3.0.6
Mon, 02 Mar 2026 14:32:56 GMT

### Updates

- Adjust implementations to fit the updated blockchain service interfaces that now support Bitcoin
- Add test to ensure Blockscout's TestNet is up to date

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

## 1.9.0
Thu, 29 Jan 2026 15:41:42 GMT

### Minor changes

- Adapt to new interfaces

## 1.8.0
Tue, 27 Jan 2026 18:42:09 GMT

### Minor changes

- Change the implementations to fit new blockchain-service interfaces
- Unify transaction interface

## 1.7.0
Fri, 09 Jan 2026 18:51:04 GMT

### Minor changes

- Add bridge using Anti-MEV

## 1.6.0
Fri, 02 Jan 2026 18:27:28 GMT

### Minor changes

- Add eth_sendTransaction and eth_sendRawTransaction in WC and add tests for NEO token using Ledger

## 1.5.1
Fri, 26 Dec 2025 21:11:11 GMT

### Patches

- Add polyfill for _self

## 1.5.0
Fri, 26 Dec 2025 16:54:17 GMT

### Minor changes

- Add Anti-MEV protection

## 1.4.7
Fri, 28 Nov 2025 14:03:41 GMT

_Version update only_

## 1.4.6
Mon, 17 Nov 2025 15:12:54 GMT

### Patches

- Update Dora TS SDK and create COZ_API_URL variable

## 1.4.5
Thu, 06 Nov 2025 11:54:56 GMT

_Version update only_

## 1.4.4
Mon, 03 Nov 2025 20:56:35 GMT

### Patches

- Update Dora TS SDK

## 1.4.3
Mon, 27 Oct 2025 14:12:54 GMT

_Version update only_

## 1.4.2
Fri, 24 Oct 2025 22:41:54 GMT

_Version update only_

## 1.4.1
Fri, 10 Oct 2025 12:24:59 GMT

_Version update only_

## 1.4.0
Fri, 10 Oct 2025 01:36:19 GMT

### Minor changes

- Add WalletConnect support

### Patches

- General improvements
- Improve neon-js import time and Bump dependencies version

## 1.3.5
Mon, 06 Oct 2025 15:10:01 GMT

_Version update only_

## 1.3.4
Wed, 01 Oct 2025 23:44:28 GMT

_Version update only_

## 1.3.3
Mon, 08 Sep 2025 19:38:54 GMT

### Patches

- Predicates should return a boolean

## 1.3.2
Thu, 04 Sep 2025 17:32:30 GMT

### Patches

- Calculate bridge value minus fee

## 1.3.1
Tue, 02 Sep 2025 22:47:47 GMT

### Patches

- Add Solana initial implementation
- Change Token to BridgeToken type

## 1.3.0
Mon, 01 Sep 2025 18:24:15 GMT

### Minor changes

- Identify bridge type in transactions

## 1.2.5
Tue, 19 Aug 2025 15:03:33 GMT

### Patches

- Fix bridge bugs

## 1.2.4
Tue, 12 Aug 2025 18:55:01 GMT

### Patches

- Refactor Neo3NeoXBridgeService class

## 1.2.3
Tue, 15 Jul 2025 16:42:01 GMT

_Version update only_

## 1.2.2
Thu, 26 Jun 2025 13:37:50 GMT

_Version update only_

## 1.2.1
Tue, 24 Jun 2025 16:33:10 GMT

_Version update only_

## 1.2.0
Tue, 10 Jun 2025 20:47:03 GMT

### Minor changes

- Add Neo3NeoXBridge feature and refactor code to use new helpers

## 1.1.3
Sat, 31 May 2025 13:37:40 GMT

### Patches

- Improve formatNumber method

## 1.1.2
Thu, 29 May 2025 19:24:38 GMT

### Patches

- Update Dora TS (SDK)

## 1.1.1
Fri, 23 May 2025 14:32:57 GMT

### Patches

- Change Mainnet and Testnet names

## 1.1.0
Thu, 22 May 2025 23:10:38 GMT

### Minor changes

- Project bootstrap and create the exportFullTransactionsByAddress method

### Patches

- Add pageSize param for getFullTransactionsByAddress

