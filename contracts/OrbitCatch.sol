// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract OrbitCatch {
    uint8 public constant SECTORS = 4;
    uint8 public constant DAILY_LIMIT = 5;

    struct Profile {
        uint64 totalPlays;
        uint64 totalHits;
        uint64 streak;
        uint64 lastActiveDay;
        uint8 todayPlays;
        uint8 lastChosen;
        uint8 lastSignal;
        bool lastHit;
        uint64 lastPlayedAt;
    }

    mapping(address => Profile) private profiles;

    uint64 public globalPlays;
    uint64 public globalHits;

    error InvalidSector();
    error DailyLimitReached();

    event SignalResolved(
        address indexed player,
        uint8 indexed chosenSector,
        uint8 indexed signalSector,
        bool hit,
        uint8 dailyPlay,
        uint64 timestamp
    );

    function play(uint8 sector) external {
        if (sector >= SECTORS) revert InvalidSector();

        uint64 currentDay = uint64(block.timestamp / 1 days);
        Profile storage profile = profiles[msg.sender];

        if (profile.lastActiveDay != currentDay) {
            if (
                profile.lastActiveDay != 0 &&
                profile.lastActiveDay + 1 == currentDay
            ) {
                profile.streak += 1;
            } else {
                profile.streak = 1;
            }

            profile.lastActiveDay = currentDay;
            profile.todayPlays = 0;
        }

        if (profile.todayPlays >= DAILY_LIMIT) {
            revert DailyLimitReached();
        }

        uint8 signalSector = uint8(
            uint256(
                keccak256(
                    abi.encodePacked(
                        block.prevrandao,
                        block.timestamp,
                        blockhash(block.number - 1),
                        msg.sender,
                        profile.totalPlays
                    )
                )
            ) % SECTORS
        );

        bool hit = sector == signalSector;

        profile.totalPlays += 1;
        profile.todayPlays += 1;
        profile.lastChosen = sector;
        profile.lastSignal = signalSector;
        profile.lastHit = hit;
        profile.lastPlayedAt = uint64(block.timestamp);

        globalPlays += 1;

        if (hit) {
            profile.totalHits += 1;
            globalHits += 1;
        }

        emit SignalResolved(
            msg.sender,
            sector,
            signalSector,
            hit,
            profile.todayPlays,
            uint64(block.timestamp)
        );
    }

    function statsOf(
        address user
    ) external view returns (Profile memory stats) {
        stats = profiles[user];

        uint64 currentDay = uint64(block.timestamp / 1 days);
        if (stats.lastActiveDay != currentDay) {
            stats.todayPlays = 0;
        }
    }
}
