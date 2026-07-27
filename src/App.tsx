import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Crosshair,
  ExternalLink,
  Gamepad2,
  LogOut,
  Orbit,
  Radio,
  Satellite,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react'
import {
  useAccount,
  useChainId,
  useConnect,
  useDisconnect,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi'
import { base } from 'wagmi/chains'
import {
  isContractConfigured,
  ORBIT_CATCH_ADDRESS,
  orbitCatchAbi,
} from './config/contract'
import { DATA_SUFFIX } from './config/wagmi'

const SECTORS = [
  { name: 'NOVA', code: 'A1', color: '#ffda44', position: 'north' },
  { name: 'PULSE', code: 'B2', color: '#37e5c6', position: 'east' },
  { name: 'ECHO', code: 'C3', color: '#ff685f', position: 'south' },
  { name: 'VOID', code: 'D4', color: '#9f86ff', position: 'west' },
] as const

type Stats = {
  totalPlays: bigint
  totalHits: bigint
  streak: bigint
  lastActiveDay: bigint
  todayPlays: number
  lastChosen: number
  lastSignal: number
  lastHit: boolean
  lastPlayedAt: bigint
}

const EMPTY_STATS: Stats = {
  totalPlays: 0n,
  totalHits: 0n,
  streak: 0n,
  lastActiveDay: 0n,
  todayPlays: 0,
  lastChosen: 0,
  lastSignal: 0,
  lastHit: false,
  lastPlayedAt: 0n,
}

function asBigInt(value: unknown) {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number' || typeof value === 'string') {
    return BigInt(value)
  }
  return 0n
}

function asNumber(value: unknown) {
  if (typeof value === 'number') return value
  if (typeof value === 'bigint' || typeof value === 'string') {
    return Number(value)
  }
  return 0
}

function normalizeStats(value: unknown): Stats {
  if (!value) return EMPTY_STATS

  if (Array.isArray(value)) {
    return {
      totalPlays: asBigInt(value[0]),
      totalHits: asBigInt(value[1]),
      streak: asBigInt(value[2]),
      lastActiveDay: asBigInt(value[3]),
      todayPlays: asNumber(value[4]),
      lastChosen: asNumber(value[5]),
      lastSignal: asNumber(value[6]),
      lastHit: Boolean(value[7]),
      lastPlayedAt: asBigInt(value[8]),
    }
  }

  const item = value as Record<string, unknown>
  return {
    totalPlays: asBigInt(item.totalPlays),
    totalHits: asBigInt(item.totalHits),
    streak: asBigInt(item.streak),
    lastActiveDay: asBigInt(item.lastActiveDay),
    todayPlays: asNumber(item.todayPlays),
    lastChosen: asNumber(item.lastChosen),
    lastSignal: asNumber(item.lastSignal),
    lastHit: Boolean(item.lastHit),
    lastPlayedAt: asBigInt(item.lastPlayedAt),
  }
}

function shortAddress(address?: string) {
  if (!address) return ''
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

function cleanError(error: Error | null) {
  if (!error) return ''
  const message = error.message

  if (message.includes('User rejected') || message.includes('User denied')) {
    return 'Launch cancelled in wallet.'
  }
  if (message.includes('DailyLimitReached')) {
    return 'All five launches are used for today.'
  }
  if (message.includes('insufficient funds')) {
    return 'Not enough ETH on Base for network gas.'
  }

  return message.split('\n')[0].slice(0, 180)
}

export function App() {
  const [selected, setSelected] = useState(0)
  const [walletOpen, setWalletOpen] = useState(false)
  const [resultOpen, setResultOpen] = useState(false)

  const {
    address,
    isConnected,
    isConnecting: accountConnecting,
    isReconnecting,
  } = useAccount()
  const chainId = useChainId()
  const {
    connectors,
    connect,
    error: connectError,
    isPending: connecting,
  } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain, isPending: switching } = useSwitchChain()

  const connectorList = useMemo(() => {
    const seen = new Set<string>()
    return connectors.filter((connector) => {
      const key = `${connector.id}:${connector.name}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [connectors])

  const statsQuery = useReadContract({
    address: ORBIT_CATCH_ADDRESS,
    abi: orbitCatchAbi,
    functionName: 'statsOf',
    args: [address!],
    chainId: base.id,
    query: {
      enabled: Boolean(address && isContractConfigured),
    },
  })

  const globalPlaysQuery = useReadContract({
    address: ORBIT_CATCH_ADDRESS,
    abi: orbitCatchAbi,
    functionName: 'globalPlays',
    chainId: base.id,
    query: { enabled: isContractConfigured },
  })

  const globalHitsQuery = useReadContract({
    address: ORBIT_CATCH_ADDRESS,
    abi: orbitCatchAbi,
    functionName: 'globalHits',
    chainId: base.id,
    query: { enabled: isContractConfigured },
  })

  const stats = useMemo(
    () => normalizeStats(statsQuery.data),
    [statsQuery.data],
  )

  const {
    data: hash,
    error: writeError,
    isPending: waitingForWallet,
    writeContract,
  } = useWriteContract()

  const {
    isLoading: confirming,
    isSuccess: confirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({ hash })

  useEffect(() => {
    if (!confirmed || !hash) return

    const refresh = async () => {
      await statsQuery.refetch()
      void globalPlaysQuery.refetch()
      void globalHitsQuery.refetch()
      setResultOpen(true)
    }

    void refresh()
  }, [confirmed, hash])

  useEffect(() => {
    if (isConnected) setWalletOpen(false)
  }, [isConnected])

  const wrongChain = isConnected && chainId !== base.id
  const busy = waitingForWallet || confirming || switching || connecting
  const transactionError = cleanError(writeError || receiptError)
  const attemptsLeft = Math.max(0, 5 - stats.todayPlays)
  const accuracy =
    stats.totalPlays > 0n
      ? Math.round(Number((stats.totalHits * 100n) / stats.totalPlays))
      : 0

  const launch = () => {
    setResultOpen(false)

    if (!isConnected) {
      setWalletOpen(true)
      return
    }

    if (wrongChain) {
      switchChain({ chainId: base.id })
      return
    }

    if (!isContractConfigured || stats.todayPlays >= 5) return

    writeContract({
      address: ORBIT_CATCH_ADDRESS,
      abi: orbitCatchAbi,
      functionName: 'play',
      args: [selected],
      chainId: base.id,
      dataSuffix: DATA_SUFFIX,
    })
  }

  const actionLabel = () => {
    if (!isConnected) return 'CONNECT PLAYER'
    if (wrongChain) return switching ? 'SWITCHING...' : 'SWITCH TO BASE'
    if (!isContractConfigured) return 'CONTRACT OFFLINE'
    if (stats.todayPlays >= 5) return 'DAILY RUN COMPLETE'
    if (waitingForWallet) return 'CONFIRM LAUNCH'
    if (confirming) return 'SIGNAL IN FLIGHT...'
    return `LAUNCH AT ${SECTORS[selected].name}`
  }

  return (
    <div className="game-shell">
      <header className="game-header">
        <a className="game-logo" href="#game">
          <span><Orbit size={23} /></span>
          <strong>ORBIT CATCH</strong>
          <small>ONCHAIN SIGNAL ARCADE</small>
        </a>

        <div className="wallet-area">
          {isReconnecting || accountConnecting ? (
            <span className="system-text">PLAYER SCAN...</span>
          ) : isConnected ? (
            <>
              <span className="base-live"><i /> BASE LIVE</span>
              <span className="system-text address">
                {shortAddress(address)}
              </span>
              <button
                className="icon-button"
                type="button"
                onClick={() => disconnect()}
                aria-label="Disconnect wallet"
                title="Disconnect"
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <button
              className="connect-button"
              type="button"
              onClick={() => setWalletOpen(true)}
            >
              <Wallet size={17} />
              CONNECT
            </button>
          )}
        </div>
      </header>

      {!isContractConfigured && (
        <div className="offline-bar">
          GAME CONTRACT OFFLINE / DEPLOY ORBITCATCH.SOL AND ADD ITS ADDRESS
        </div>
      )}

      {walletOpen && !isConnected && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setWalletOpen(false)}
        >
          <section
            className="wallet-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span>PLAYER ACCESS</span>
                <h2 id="wallet-title">Choose controller</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                onClick={() => setWalletOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="wallet-list">
              {connectorList.map((connector) => {
                const name = connector.name.toLowerCase()
                const isBase = name.includes('base')

                return (
                  <button
                    type="button"
                    key={`${connector.id}:${connector.name}`}
                    onClick={() => connect({ connector })}
                    disabled={connecting}
                  >
                    <span>{isBase ? <Satellite /> : <Wallet />}</span>
                    <span>
                      <strong>
                        {name === 'injected'
                          ? 'Browser wallet'
                          : connector.name}
                      </strong>
                      <small>
                        {isBase
                          ? 'Base smart wallet'
                          : 'MetaMask, Rabby or extension'}
                      </small>
                    </span>
                    <ArrowUpRight size={18} />
                  </button>
                )
              })}

              {connectError && (
                <p className="error-box">{cleanError(connectError)}</p>
              )}
            </div>
          </section>
        </div>
      )}

      <main id="game">
        <section className="game-stage">
          <div className="mission-copy">
            <span className="kicker">DAILY MISSION / 5 LAUNCHES</span>
            <h1>Catch the signal.</h1>
            <p>
              Lock one orbital sector. The contract sends a signal when your
              transaction lands on Base. Match its sector to score a hit.
            </p>

            <div className="attempt-console">
              <div>
                <span>TODAY'S RUN</span>
                <strong>{stats.todayPlays}/5</strong>
              </div>
              <div className="attempt-lights">
                {Array.from({ length: 5 }).map((_, index) => (
                  <i className={index < stats.todayPlays ? 'used' : ''} key={index}>
                    {index < stats.todayPlays ? <Check size={14} /> : index + 1}
                  </i>
                ))}
              </div>
              <small>{attemptsLeft} launches remain until UTC reset</small>
            </div>

            <div className="quick-stats">
              <div>
                <span>HITS</span>
                <strong>{stats.totalHits.toString()}</strong>
              </div>
              <div>
                <span>ACCURACY</span>
                <strong>{accuracy}%</strong>
              </div>
              <div>
                <span>DAY STREAK</span>
                <strong>{stats.streak.toString()}</strong>
              </div>
            </div>
          </div>

          <div className="orbit-machine">
            <div className="machine-top">
              <span>ORBITAL RECEIVER / READY</span>
              <Radio size={17} />
            </div>

            <div className="orbit-field">
              <div className="star star-a" />
              <div className="star star-b" />
              <div className="star star-c" />
              <div className="planet">
                <span>OC</span>
                <small>BASE</small>
              </div>
              <div className="orbit-ring ring-one" />
              <div className="orbit-ring ring-two" />
              <div className="satellite">
                <Satellite size={19} />
              </div>

              {SECTORS.map((sector, index) => (
                <button
                  className={`sector sector-${sector.position} ${
                    selected === index ? 'selected' : ''
                  }`}
                  type="button"
                  key={sector.name}
                  onClick={() => setSelected(index)}
                  style={{ '--sector-color': sector.color } as React.CSSProperties}
                  aria-label={`Select ${sector.name} sector`}
                >
                  <span>{sector.code}</span>
                  <strong>{sector.name}</strong>
                </button>
              ))}

              {confirming && <div className="signal-flight" />}
            </div>

            <div className="machine-bottom">
              <span>
                LOCKED: <strong>{SECTORS[selected].code} / {SECTORS[selected].name}</strong>
              </span>
              <span>ODDS 1:4</span>
            </div>
          </div>
        </section>

        <section className="control-deck">
          <div className="deck-title">
            <div>
              <span className="kicker">SECTOR CONTROL</span>
              <h2>Lock your trajectory</h2>
            </div>
            <p>Pick one. The signal sector is resolved inside the contract.</p>
          </div>

          <div className="sector-controls">
            {SECTORS.map((sector, index) => (
              <button
                type="button"
                className={selected === index ? 'active' : ''}
                key={sector.name}
                onClick={() => setSelected(index)}
                style={{ '--sector-color': sector.color } as React.CSSProperties}
              >
                <span>{sector.code}</span>
                <strong>{sector.name}</strong>
                <i />
              </button>
            ))}
          </div>

          <button
            className="launch-button"
            type="button"
            onClick={launch}
            disabled={busy || !isContractConfigured || stats.todayPlays >= 5}
          >
            <Crosshair size={23} />
            <span>{actionLabel()}</span>
            <ArrowUpRight size={23} />
          </button>

          {transactionError && <p className="transaction-error">{transactionError}</p>}
        </section>

        <section className="score-board">
          <div className="score-title">
            <Gamepad2 size={24} />
            <span>
              <small>PLAYER RECORD</small>
              <strong>Mission telemetry</strong>
            </span>
          </div>

          <div className="score-grid">
            <div>
              <span>TOTAL LAUNCHES</span>
              <strong>{stats.totalPlays.toString()}</strong>
            </div>
            <div>
              <span>SIGNALS CAUGHT</span>
              <strong>{stats.totalHits.toString()}</strong>
            </div>
            <div>
              <span>ACCURACY</span>
              <strong>{accuracy}%</strong>
            </div>
            <div>
              <span>BEST ROUTINE</span>
              <strong>{stats.streak.toString()}D</strong>
            </div>
          </div>
        </section>

        <section className="network-score">
          <div>
            <span className="kicker">BASE-WIDE ARCADE</span>
            <h2>Every block launches another signal.</h2>
          </div>
          <div className="network-numbers">
            <div>
              <span>LAUNCHES</span>
              <strong>{asBigInt(globalPlaysQuery.data).toString()}</strong>
            </div>
            <div>
              <span>HITS</span>
              <strong>{asBigInt(globalHitsQuery.data).toString()}</strong>
            </div>
          </div>
        </section>
      </main>

      {resultOpen && stats.totalPlays > 0n && (
        <div className="result-backdrop">
          <section className={stats.lastHit ? 'result-card hit' : 'result-card miss'}>
            <div className="result-icon">
              {stats.lastHit ? <Sparkles size={42} /> : <Target size={42} />}
            </div>
            <span className="result-code">
              SIGNAL {SECTORS[stats.lastSignal]?.code}
            </span>
            <h2>{stats.lastHit ? 'SIGNAL CAUGHT' : 'SIGNAL MISSED'}</h2>
            <p>
              You locked <strong>{SECTORS[stats.lastChosen]?.name}</strong>.
              The signal arrived in <strong>{SECTORS[stats.lastSignal]?.name}</strong>.
            </p>
            <div className="result-actions">
              {hash && (
                <a
                  href={`https://basescan.org/tx/${hash}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  VIEW TX <ExternalLink size={14} />
                </a>
              )}
              <button type="button" onClick={() => setResultOpen(false)}>
                CONTINUE
              </button>
            </div>
          </section>
        </div>
      )}

      <footer>
        <span>ORBIT CATCH / BASE MAINNET</span>
        <span>NO TOKEN · NO PRIZE · NETWORK GAS ONLY</span>
      </footer>
    </div>
  )
}
