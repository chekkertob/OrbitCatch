import type { Address } from 'viem'

const deployedAddress = '0x0000000000000000000000000000000000000000'
const configuredAddress = import.meta.env.VITE_ORBIT_CATCH_CONTRACT_ADDRESS
const zeroAddress = '0x0000000000000000000000000000000000000000'
const activeAddress = configuredAddress || deployedAddress

export const isContractConfigured =
  /^0x[a-fA-F0-9]{40}$/.test(activeAddress) &&
  activeAddress.toLowerCase() !== zeroAddress

export const ORBIT_CATCH_ADDRESS = (
  isContractConfigured ? activeAddress : zeroAddress
) as Address

export const orbitCatchAbi = [
  {
    type: 'function',
    name: 'play',
    inputs: [{ name: 'sector', type: 'uint8' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'statsOf',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [
      {
        name: 'stats',
        type: 'tuple',
        components: [
          { name: 'totalPlays', type: 'uint64' },
          { name: 'totalHits', type: 'uint64' },
          { name: 'streak', type: 'uint64' },
          { name: 'lastActiveDay', type: 'uint64' },
          { name: 'todayPlays', type: 'uint8' },
          { name: 'lastChosen', type: 'uint8' },
          { name: 'lastSignal', type: 'uint8' },
          { name: 'lastHit', type: 'bool' },
          { name: 'lastPlayedAt', type: 'uint64' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'globalPlays',
    inputs: [],
    outputs: [{ name: '', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'globalHits',
    inputs: [],
    outputs: [{ name: '', type: 'uint64' }],
    stateMutability: 'view',
  },
] as const
