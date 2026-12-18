// Chain IDs and withdrawal domains come from the sogni-api domain configuration.
// Mainnet token addresses come from the docs.sogni.ai SOGNI token overview.
export const PERMIT_NETWORKS = {
  mainnet: {
    base: { chainId: 8453, token: '0xE014d2A4da6E450f21b5050120D291e63c8940FD' },
    etherlink: { chainId: 42793, token: '0x2767Fc1048cd0ae4fd952eeF09853301c9DC7173' }
  },
  testnet: {
    base: { chainId: 84532, token: undefined },
    etherlink: { chainId: 11155111, token: undefined }
  }
} as const;

export const WITHDRAW_DOMAINS = {
  mainnet: {
    name: 'Sogni AI',
    version: '1',
    verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC'
  },
  testnet: {
    name: 'Sogni-testnet',
    version: '1',
    verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC'
  }
} as const;

// Typed data field order matches the sogni-api permit endpoints.
export const WITHDRAW_FIELDS = [
  { name: 'walletAddress', type: 'address' },
  { name: 'amount', type: 'string' },
  { name: 'provider', type: 'string' },
  { name: 'nonce', type: 'string' }
];

// sogni-api issues approval permits that expire 7 days after they are requested. Accepting up
// to 30 days ahead leaves room for a client clock up to 23 days behind the API's clock.
export const APPROVE_MAX_DEADLINE_SECONDS = 30 * 86400;

export const APPROVE_FIELDS = [
  { name: 'owner', type: 'address' },
  { name: 'spender', type: 'address' },
  { name: 'value', type: 'uint256' },
  { name: 'nonce', type: 'uint256' },
  { name: 'deadline', type: 'uint256' }
];

/** The contracts one chain's first-change signatures may name. An absent one is not pinned. */
export interface FirstChangeChainContracts {
  /** The fund manager the SOGNI approval names as its spender. */
  fundManager: string;
  usdc?: string;
  /** The worker licence a licence transfer is sent to. Mainnet refuses a transfer when absent. */
  licence?: string;
  /**
   * The wallet registry the handover is signed for. Not deployed yet: fill in its mainnet address
   * at the deploy (a launch item). Until then mainnet refuses every handover; test networks allow it.
   */
  registry?: string;
}

// The contracts the first password change's signatures name: the fund managers from the contracts'
// address book (sogni-contracts deployments/<network>/addresses.json), USDC on mainnet, and the
// worker licences (Base: the Prospect worker licence proxy; Etherlink: SogniWorkerLicenseRemote,
// sogni-lz-oapp deployments/etherlink-mainnet).
export const FIRST_CHANGE_CONTRACTS: Record<
  'mainnet' | 'testnet',
  Record<'base' | 'etherlink', FirstChangeChainContracts>
> = {
  mainnet: {
    base: {
      fundManager: '0x65db0b330a85654441c204BB9671cA629024bFeA',
      usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      licence: '0x1B228dbB1989b96D6Fe989822EE25B979812Da29'
    },
    etherlink: {
      fundManager: '0x1769e441907B4f7E7408Cac1a55231D10c9749F6',
      usdc: '0x796Ea11Fa2dD751eD01b53C372fFDB4AAa8f00F9',
      licence: '0xff1bDFa7c200f73217EE20701e5d1b2E822Df9A9'
    }
  },
  testnet: {
    base: { fundManager: '0x26e421967aA2E72CC3C42cb1a559b665048fAFc0' },
    etherlink: { fundManager: '0x428497049C2f6245E71792d151FD177764511824' }
  }
};

// The most the old wallet may pay for one transaction it signs at the first password change: a
// fee per gas (the cap and the tip) and the fee in all (gas limit times fee per gas). The API
// offers today's fee with tenfold headroom; these leave room for that on a busy chain and refuse
// anything that could empty the old wallet's ETH or XTZ. Etherlink counts its data fee in gas: a
// licence transfer estimated about 1,195,000 gas on mainnet (2026-12-18), hence its larger limit.
export const FIRST_CHANGE_FEE_CAPS = {
  base: {
    maxGas: BigInt(500000),
    maxFeePerGas: BigInt('50000000000'), // 50 gwei
    maxFee: BigInt('5000000000000000') // 0.005 ETH
  },
  etherlink: {
    maxGas: BigInt(2000000),
    maxFeePerGas: BigInt('100000000000'), // 100 gwei
    maxFee: BigInt('500000000000000000') // 0.5 XTZ
  }
};

// The wallet registry's EIP-712 domain and the typed data of the first password change, in the
// field order sogni-api hands them out.
export const WALLET_REGISTRY_DOMAIN = { name: 'SogniWalletRegistry', version: '1' } as const;

export const MOVE_WALLET_FIELDS = [
  { name: 'oldWallet', type: 'address' },
  { name: 'newWallet', type: 'address' }
];

export const TRANSFER_WITH_AUTHORIZATION_FIELDS = [
  { name: 'from', type: 'address' },
  { name: 'to', type: 'address' },
  { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' },
  { name: 'validBefore', type: 'uint256' },
  { name: 'nonce', type: 'bytes32' }
];
