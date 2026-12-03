// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title NevfourCapMath
/// @notice Pure arithmetic of a job's spending cap. Shared by NevfourJobPurse and mirrored in the site's
///         TypeScript (src/lib/capMath.ts) so the browser shows the same numbers the contract enforces.
library NevfourCapMath {
    // Reason bits returned by the purse's check views. Zero means "allowed".
    uint32 internal constant R_NO_JOB = 1 << 0; // job id does not exist
    uint32 internal constant R_CLOSED = 1 << 1; // job is closed
    uint32 internal constant R_EXPIRED = 1 << 2; // job deadline has passed
    uint32 internal constant R_NOT_AGENT = 1 << 3; // caller is not the job's agent key (or no agent is set)
    uint32 internal constant R_PROVIDER = 1 << 4; // provider is not on the job's allow-list
    uint32 internal constant R_ZERO = 1 << 5; // amount is zero
    uint32 internal constant R_OVER_CAP = 1 << 6; // spent + amount would pass the cap
    uint32 internal constant R_UNDERFUNDED = 1 << 7; // escrow balance is smaller than the amount
    uint32 internal constant R_OVER_PER_SPEND = 1 << 8; // amount is above the per-spend limit

    /// Bits that make a spend "held" (recorded, not paid) instead of reverting.
    uint32 internal constant HOLD_MASK = R_PROVIDER | R_OVER_CAP | R_UNDERFUNDED | R_OVER_PER_SPEND;

    error MarginAboveReward();

    /// @notice Spending cap of a job: everything above the margin the operator wants to keep.
    function capOf(uint128 reward, uint128 minMargin) internal pure returns (uint128) {
        if (minMargin > reward) revert MarginAboveReward();
        return reward - minMargin;
    }

    /// @notice How much may still be spent before the cap.
    function headroom(uint128 cap, uint128 spent) internal pure returns (uint128) {
        return spent >= cap ? 0 : cap - spent;
    }

    /// @notice Accept/skip rule: a job is worth taking when the estimated cost fits in the remaining headroom.
    function accepts(uint128 cap, uint128 spent, uint128 estimate) internal pure returns (bool) {
        return estimate <= headroom(cap, spent);
    }

    /// @notice Net result of a job: reward received minus everything spent. Signed, a failed job is negative.
    function net(uint256 rewardReceived, uint256 spent) internal pure returns (int256) {
        return int256(rewardReceived) - int256(spent);
    }

    /// @notice Limit bits for a spend of `amount` (no auth or status bits).
    function limitBits(uint128 cap, uint128 spent, uint128 balance, uint128 maxPerSpend, uint128 amount)
        internal
        pure
        returns (uint32 r)
    {
        if (amount == 0) r |= R_ZERO;
        if (maxPerSpend != 0 && amount > maxPerSpend) r |= R_OVER_PER_SPEND;
        if (uint256(spent) + amount > cap) r |= R_OVER_CAP;
        if (amount > balance) r |= R_UNDERFUNDED;
    }
}
