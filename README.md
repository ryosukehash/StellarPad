# StellarPad

StellarPad is a privacy-first fundraising dApp built on Zama's FHEVM. Campaigns accept confidential wETH contributions,
keep per-contributor and total amounts encrypted, and let campaign owners end fundraising at any time to withdraw the
accumulated wETH.

## Project Goals

- Let creators launch fundraising campaigns with a name, goal, and end time.
- Keep contribution amounts private using fully homomorphic encryption (FHE).
- Provide encrypted per-user and total statistics without revealing plaintext on-chain.
- Allow campaign owners to end fundraising whenever they choose and withdraw all wETH.

## The Problem StellarPad Solves

Fundraising on public blockchains exposes contributor amounts, enabling copy-trading, social pressure, and competitive
targeting. Projects that require confidentiality cannot safely accept funds in public without leaking sensitive signals.
StellarPad solves this by encrypting all contribution amounts on-chain while still enabling aggregate accounting and
secure transfers.

## Key Advantages

- **Confidentiality by default**: Contribution amounts remain encrypted end-to-end.
- **Auditable flow**: Transfers happen on-chain with encrypted accounting, preserving auditability of the process.
- **Simple contributor experience**: Contributors only need to authorize a campaign as a token operator once.
- **Owner-controlled finalization**: The owner can end a campaign at any time to withdraw funds.
- **Composable token standard**: Uses ERC7984 confidential token standard for interoperability.

## Core Features

- **Create campaigns** with a name, goal amount (uint64), and end time (uint48 unix timestamp).
- **Confidential contributions** using encrypted wETH transfers.
- **Encrypted per-user totals** stored on-chain.
- **Encrypted campaign totals** stored on-chain.
- **Owner withdrawal** of all wETH at any time via `endAndWithdraw`.
- **Demo faucet** for minting wETH on testnets.

## Privacy Model and Data Visibility

What is public:
- Campaign metadata: name, goal amount, end time, owner.
- Contributor addresses and contributor count.
- Campaign state flags (`ended`, `isActive`).
- Ciphertext handles for contributions and totals.

What is confidential:
- Individual contribution amounts.
- Per-user totals.
- Total campaign contributions.

Encrypted values are `euint64` and require explicit permissions to decrypt. The contract grants access to contributors
for their own totals and to the campaign owner for the aggregate total.

## Contracts

### `contracts/WrappedETH.sol`

- Confidential ERC7984 token used for contributions.
- Demo faucet for testnets: `faucet(uint64 amount)` and `mint(address to, uint64 amount)`.
- 18 decimals, amounts are stored as encrypted `euint64`.

### `contracts/StellarPadFactory.sol`

- Creates campaigns and keeps a list of deployed campaign addresses.
- Emits `CampaignCreated` with metadata.

### `contracts/StellarPadCampaign.sol`

- Accepts confidential contributions via `confidentialTransferFrom`.
- Requires contributors to call `setOperator` on wETH before contributing.
- Tracks encrypted `contributedOf(address)` and `totalContributed()`.
- Allows the owner to call `endAndWithdraw()` at any time (not gated by end time).
- `goalAmount` is informational only; it does not enforce a cap on contributions.

### Other Contracts

`contracts/FHECounter.sol` is a template sample kept for reference and tests; it is not part of the StellarPad flow.

## Frontend

The UI lives in `ui/` and is built with:
- React + Vite
- RainbowKit + wagmi for wallet connection
- viem for contract reads
- ethers for contract writes
- @zama-fhe/relayer-sdk for encryption and user decryption

Important UI constraints:
- The UI targets Sepolia only (chain id 11155111).
- No frontend environment variables.
- No localstorage usage.
- ABI and addresses are generated from Sepolia deployments into a TypeScript config file.

## Repository Layout

```
contracts/              Solidity contracts
deploy/                 Hardhat deploy scripts
tasks/                  Hardhat tasks (addresses, mint, contribute, sync UI, etc.)
test/                   Contract tests
docs/                   Zama documentation references
ui/                     React + Vite frontend
```

## Prerequisites

- Node.js 20+
- npm 7+
- A Sepolia wallet funded with test ETH
- A private key for deployment (use `PRIVATE_KEY`, not a mnemonic)

## Install

```bash
npm install
cd ui && npm install
```

## Environment Variables (Hardhat)

Create a `.env` in the repo root:

```
PRIVATE_KEY=your_private_key_here
INFURA_API_KEY=your_infura_key_here
ETHERSCAN_API_KEY=optional_key_for_verification
```

Notes:
- Only `PRIVATE_KEY` is supported for deployment.
- `INFURA_API_KEY` is used in `hardhat.config.ts` to build the Sepolia RPC URL.

## Build and Test

```bash
npm run compile
npm run test
```

Sepolia test run:

```bash
npm run test:sepolia
```

## Local Deployment Flow (Contracts Only)

1) Start a local FHEVM-ready node:

```bash
npm run chain
```

2) Deploy contracts:

```bash
npm run deploy:localhost
```

## Sepolia Deployment Flow (Recommended Order)

1) Run tasks and tests locally.
2) Deploy to Sepolia:

```bash
npm run deploy:sepolia
```

3) Sync Sepolia addresses + ABI into the UI (auto-runs during deploy, can be re-run manually):

```bash
npx hardhat task:stellarpad:sync-ui
```

4) (Optional) Verify contracts:

```bash
npm run verify:sepolia <CONTRACT_ADDRESS>
```

## UI Development

```bash
cd ui
npm run dev
```

The UI reads from Sepolia and expects `ui/src/config/contracts.ts` to be updated after deployment.

## Hardhat Tasks (StellarPad)

Print deployed addresses:

```bash
npx hardhat task:stellarpad:addresses
```

Mint test wETH (uint64 smallest units):

```bash
npx hardhat task:stellarpad:mint --amount 1000000000000000000 --to 0xYourAddress
```

Create a campaign:

```bash
npx hardhat task:stellarpad:create-campaign --name "My Campaign" --goal 1000000000000000000 --end 1750000000
```

Authorize campaign as operator:

```bash
npx hardhat task:stellarpad:set-operator --campaign 0xCampaign --until 1750000000
```

Contribute with encryption:

```bash
npx hardhat task:stellarpad:contribute --campaign 0xCampaign --amount 100000000000000000
```

Decrypt an encrypted handle (owner or contributor):

```bash
npx hardhat task:stellarpad:decrypt --handle 0xHandle --contract 0xCampaign
```

## Usage Walkthrough

1) **Mint wETH** via the faucet (UI or Hardhat task).
2) **Create a campaign** with a goal and end time.
3) **Authorize** the campaign as a token operator.
4) **Contribute** with encrypted wETH.
5) **Decrypt** your own contribution handle (optional).
6) **Owner ends and withdraws** when ready.

## Design Constraints and Assumptions

- Contribution amounts are encrypted as `euint64`.
- Goal amount is informational only; contributions can exceed the goal.
- Owner can end the campaign at any time, regardless of end time.
- Contributor addresses are public on-chain.
- The demo wETH token is intended for testnets and demos.

## Future Roadmap

- Refund logic for unsuccessful campaigns.
- Milestone-based or streamed withdrawals.
- Multi-token campaigns beyond wETH.
- On-chain campaign discovery and indexing improvements.
- Private contributor lists (not just private amounts).
- Governance modules for community-managed funds.
- Cross-chain fundraising and rollup deployments.
- Better analytics and dashboards for creators and contributors.

## License

BSD-3-Clause-Clear. See `LICENSE` for details.
