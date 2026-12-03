// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {NevfourCapMath as M} from "./NevfourCapMath.sol";

interface INevfourERC20 {
    function balanceOf(address) external view returns (uint256);
}

/// @title NevfourJobPurse
/// @notice A spending guard for one AI agent job. The operator opens a job with the reward it pays and the minimum
///         margin to keep; the difference is a hard spending cap. The operator escrows the spend budget (native HYPE or
///         an ERC-20), names one agent key and an allow-list of providers. The agent key pays providers straight from
///         the escrow; a spend that would pass the cap, the per-spend limit or the escrow balance, or that names a
///         provider outside the allow-list, is HELD: recorded on-chain as SpendHeld and not paid. The operator records
///         the outcome on close and gets the unspent remainder back; it can withdraw unspent funds at any time.
/// @dev Powers, in full:
///      - operator (the job's opener): fund, withdraw unspent, set or revoke the agent key, edit the provider list,
///        lower (never raise) the cap, close. It cannot take back what was already paid to a provider.
///      - agent key: spend inside the limits, to allow-listed providers, before the deadline, while the job is open.
///        It cannot change any limit, withdraw, or pay anyone outside the allow-list.
///      - anyone: pay a reward for a job (forwarded straight to the operator, never held), read everything.
///      There is no owner, admin, fee, pause switch or upgrade path. Fee-on-transfer tokens are refused (measured).
contract NevfourJobPurse {
    // ------------------------------------------------------------------ types

    enum Status {
        Open,
        Succeeded,
        Failed,
        Cancelled
    }

    enum Kind {
        Data,
        Compute,
        Other
    }

    struct OpenParams {
        address token; // address(0) = native HYPE
        address agent; // may be address(0): set later with setAgent
        uint128 reward; // reward the job pays, in token units
        uint128 minMargin; // part of the reward the operator keeps no matter what
        uint128 maxPerSpend; // 0 = no per-spend limit
        uint64 deadline; // unix seconds; the agent cannot spend after it
        bytes32 specHash; // hash of the job description (kept off-chain)
        uint128 fundAmount; // ERC-20 jobs: amount pulled from the operator; native jobs: must equal msg.value
    }

    struct Job {
        address operator;
        address agent;
        address token;
        Status status;
        uint64 openedAt;
        uint64 deadline;
        uint64 closedAt;
        uint128 reward;
        uint128 minMargin;
        uint128 cap;
        uint128 maxPerSpend;
        uint128 funded;
        uint128 spent;
        uint128 withdrawn;
        uint128 rewardPaid;
        uint128 rewardDeclared;
        uint32 spendCount;
        uint32 heldCount;
        bytes32 specHash;
        bytes32 resultHash;
    }

    // ------------------------------------------------------------------ errors

    error NotOperator();
    error NoJob();
    error JobClosed();
    error BadParams();
    error BadKind();
    error OverCapFunding();
    error SpendRefused(uint32 reasons);
    error AmountTooLarge();
    error ValueMismatch();
    error TransferFailed();
    error FeeOnTransfer();
    error NotAToken();
    error Reentrancy();
    error CapCanOnlyGoDown();

    // ------------------------------------------------------------------ events

    event JobOpened(
        uint256 indexed jobId,
        address indexed operator,
        address indexed agent,
        address token,
        uint128 reward,
        uint128 minMargin,
        uint128 cap,
        uint128 maxPerSpend,
        uint64 deadline,
        bytes32 specHash
    );
    event JobFunded(uint256 indexed jobId, uint128 amount, uint128 balance);
    event AgentSet(uint256 indexed jobId, address indexed agent);
    event ProviderSet(uint256 indexed jobId, address indexed provider, bool allowed);
    event CapLowered(uint256 indexed jobId, uint128 oldCap, uint128 newCap);
    event Spent(
        uint256 indexed jobId,
        address indexed provider,
        address indexed agent,
        Kind kind,
        uint128 amount,
        bytes32 memo,
        uint128 spentTotal,
        uint128 headroom
    );
    event SpendHeld(
        uint256 indexed jobId,
        address indexed provider,
        address indexed agent,
        Kind kind,
        uint128 amount,
        bytes32 memo,
        uint32 reasons
    );
    event Withdrawn(uint256 indexed jobId, uint128 amount, uint128 balance);
    event RewardPaid(uint256 indexed jobId, address indexed payer, uint128 amount);
    event JobClosedOut(
        uint256 indexed jobId,
        Status status,
        uint128 spent,
        uint128 rewardPaid,
        uint128 rewardDeclared,
        uint128 refunded,
        bytes32 resultHash
    );

    // ------------------------------------------------------------------ storage

    uint256 public constant MAX_PROVIDERS_AT_OPEN = 16;
    uint256 public constant MAX_DURATION = 366 days;

    uint256 public jobCount;
    mapping(uint256 => Job) private _jobs;
    mapping(uint256 => mapping(address => bool)) public isProvider;
    mapping(uint256 => mapping(address => uint128)) public providerPaid;
    mapping(uint256 => uint128[3]) private _spentByKind;
    /// @notice Escrow held per token (address(0) = native HYPE). Always equals the sum of unspent job balances.
    mapping(address => uint256) public escrowed;

    uint256 private _lock = 1;

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    // ------------------------------------------------------------------ operator

    /// @notice Open a job, set its limits and (optionally) fund it in the same transaction.
    function openJob(OpenParams calldata p, address[] calldata providers)
        external
        payable
        nonReentrant
        returns (uint256 jobId)
    {
        if (p.reward == 0 || p.deadline <= block.timestamp || p.deadline > block.timestamp + MAX_DURATION) {
            revert BadParams();
        }
        if (providers.length > MAX_PROVIDERS_AT_OPEN) revert BadParams();
        uint128 cap = M.capOf(p.reward, p.minMargin);
        if (p.token != address(0) && p.token.code.length == 0) revert NotAToken();

        jobId = ++jobCount;
        Job storage j = _jobs[jobId];
        j.operator = msg.sender;
        j.agent = p.agent;
        j.token = p.token;
        j.openedAt = uint64(block.timestamp);
        j.deadline = p.deadline;
        j.reward = p.reward;
        j.minMargin = p.minMargin;
        j.cap = cap;
        j.maxPerSpend = p.maxPerSpend;
        j.specHash = p.specHash;

        emit JobOpened(
            jobId, msg.sender, p.agent, p.token, p.reward, p.minMargin, cap, p.maxPerSpend, p.deadline, p.specHash
        );
        if (p.agent != address(0)) emit AgentSet(jobId, p.agent);
        for (uint256 i; i < providers.length; ++i) {
            address pr = providers[i];
            if (pr == address(0) || pr == address(this)) revert BadParams();
            if (!isProvider[jobId][pr]) {
                isProvider[jobId][pr] = true;
                emit ProviderSet(jobId, pr, true);
            }
        }

        uint128 amount = p.token == address(0) ? _u128(msg.value) : p.fundAmount;
        if (p.token == address(0) && p.fundAmount != msg.value) revert ValueMismatch();
        if (p.token != address(0) && msg.value != 0) revert ValueMismatch();
        if (amount != 0) _fund(jobId, j, amount);
    }

    /// @notice Add to a job's escrow. Only the operator; never above what the cap can still spend.
    function fund(uint256 jobId, uint128 amount) external payable nonReentrant {
        Job storage j = _open(jobId);
        if (msg.sender != j.operator) revert NotOperator();
        if (j.token == address(0)) {
            if (msg.value != amount) revert ValueMismatch();
        } else if (msg.value != 0) {
            revert ValueMismatch();
        }
        if (amount == 0) revert BadParams();
        _fund(jobId, j, amount);
    }

    /// @notice Set or replace the agent key. address(0) revokes it; takes effect in the same block.
    function setAgent(uint256 jobId, address agent) external {
        Job storage j = _open(jobId);
        if (msg.sender != j.operator) revert NotOperator();
        j.agent = agent;
        emit AgentSet(jobId, agent);
    }

    /// @notice Add or remove a provider the agent may pay.
    function setProvider(uint256 jobId, address provider, bool allowed) external {
        Job storage j = _open(jobId);
        if (msg.sender != j.operator) revert NotOperator();
        if (provider == address(0) || provider == address(this)) revert BadParams();
        isProvider[jobId][provider] = allowed;
        emit ProviderSet(jobId, provider, allowed);
    }

    /// @notice Lower the cap (e.g. the reward was cut). It can never go up and never below what is already spent.
    function lowerCap(uint256 jobId, uint128 newCap) external {
        Job storage j = _open(jobId);
        if (msg.sender != j.operator) revert NotOperator();
        if (newCap >= j.cap || newCap < j.spent) revert CapCanOnlyGoDown();
        emit CapLowered(jobId, j.cap, newCap);
        j.cap = newCap;
    }

    /// @notice Take unspent escrow back. Any time, any status; only the operator, only to the operator.
    function withdraw(uint256 jobId, uint128 amount) external nonReentrant {
        Job storage j = _jobs[jobId];
        if (j.operator == address(0)) revert NoJob();
        if (msg.sender != j.operator) revert NotOperator();
        uint128 bal = _balance(j);
        if (amount == 0 || amount > bal) revert BadParams();
        j.withdrawn += amount;
        escrowed[j.token] -= amount;
        emit Withdrawn(jobId, amount, bal - amount);
        _send(j.token, msg.sender, amount);
    }

    /// @notice Close the job with its outcome. Refunds the unspent remainder to the operator.
    /// @param declaredReward reward received OUTSIDE this contract, as stated by the operator (shown as "declared").
    function close(uint256 jobId, Status status, uint128 declaredReward, bytes32 resultHash) external nonReentrant {
        Job storage j = _open(jobId);
        if (msg.sender != j.operator) revert NotOperator();
        if (status == Status.Open) revert BadParams();
        j.status = status;
        j.closedAt = uint64(block.timestamp);
        j.rewardDeclared = declaredReward;
        j.resultHash = resultHash;
        uint128 bal = _balance(j);
        if (bal != 0) {
            j.withdrawn += bal;
            escrowed[j.token] -= bal;
        }
        emit JobClosedOut(jobId, status, j.spent, j.rewardPaid, declaredReward, bal, resultHash);
        if (bal != 0) _send(j.token, msg.sender, bal);
    }

    // ------------------------------------------------------------------ agent

    /// @notice Pay a provider from the job's escrow. Returns false (and emits SpendHeld) when a limit holds the spend.
    /// @dev Reverts only when the caller may not spend at all (not the agent, job closed, deadline passed, bad kind).
    function spend(uint256 jobId, address provider, uint128 amount, Kind kind, bytes32 memo)
        external
        nonReentrant
        returns (bool paid, uint32 reasons)
    {
        if (uint8(kind) > uint8(Kind.Other)) revert BadKind();
        Job storage j = _jobs[jobId];
        reasons = _check(jobId, j, msg.sender, provider, amount);
        uint32 hard = reasons & ~M.HOLD_MASK;
        if (hard != 0) revert SpendRefused(reasons);
        if (reasons != 0) {
            j.heldCount += 1;
            emit SpendHeld(jobId, provider, msg.sender, kind, amount, memo, reasons);
            return (false, reasons);
        }
        j.spent += amount;
        j.spendCount += 1;
        _spentByKind[jobId][uint8(kind)] += amount;
        providerPaid[jobId][provider] += amount;
        escrowed[j.token] -= amount;
        emit Spent(jobId, provider, msg.sender, kind, amount, memo, j.spent, M.headroom(j.cap, j.spent));
        _send(j.token, provider, amount);
        return (true, 0);
    }

    // ------------------------------------------------------------------ anyone

    /// @notice Pay the job's reward. Forwarded straight to the operator in the same transaction (never held here).
    function payReward(uint256 jobId, uint128 amount) external payable nonReentrant {
        Job storage j = _jobs[jobId];
        if (j.operator == address(0)) revert NoJob();
        if (amount == 0) revert BadParams();
        j.rewardPaid += amount;
        emit RewardPaid(jobId, msg.sender, amount);
        if (j.token == address(0)) {
            if (msg.value != amount) revert ValueMismatch();
            _sendNative(j.operator, amount);
        } else {
            if (msg.value != 0) revert ValueMismatch();
            uint256 before = INevfourERC20(j.token).balanceOf(j.operator);
            _callToken(j.token, abi.encodeWithSelector(0x23b872dd, msg.sender, j.operator, amount));
            if (INevfourERC20(j.token).balanceOf(j.operator) - before != amount) revert FeeOnTransfer();
        }
    }

    // ------------------------------------------------------------------ views

    function getJob(uint256 jobId) external view returns (Job memory) {
        return _jobs[jobId];
    }

    /// @notice Unspent escrow of a job.
    function balanceOf(uint256 jobId) external view returns (uint128) {
        return _balance(_jobs[jobId]);
    }

    /// @notice Spent per kind: [data, compute, other].
    function spentByKind(uint256 jobId) external view returns (uint128[3] memory) {
        return _spentByKind[jobId];
    }

    /// @notice Reason bits for a spend, before signing. 0 = it would be paid.
    function checkSpend(uint256 jobId, address agent, address provider, uint128 amount)
        external
        view
        returns (uint32)
    {
        return _check(jobId, _jobs[jobId], agent, provider, amount);
    }

    /// @notice Accept/skip check of a cost estimate against the job's remaining headroom.
    /// @return accept true when the estimate fits under the cap
    /// @return headroomNow what may still be spent
    /// @return balanceNow escrow on hand (an accepted estimate above it needs more funding)
    /// @return marginIfEstimate reward minus (spent + estimate), signed
    function canAccept(uint256 jobId, uint128 estimate)
        external
        view
        returns (bool accept, uint128 headroomNow, uint128 balanceNow, int256 marginIfEstimate)
    {
        Job storage j = _jobs[jobId];
        if (j.operator == address(0) || j.status != Status.Open) return (false, 0, 0, 0);
        headroomNow = M.headroom(j.cap, j.spent);
        accept = estimate <= headroomNow && block.timestamp < j.deadline;
        balanceNow = _balance(j);
        marginIfEstimate = int256(uint256(j.reward)) - int256(uint256(j.spent)) - int256(uint256(estimate));
    }

    /// @notice The same rule for terms that are not on-chain yet (before opening a job).
    function quote(uint128 reward, uint128 minMargin, uint128 estimate)
        external
        pure
        returns (uint128 cap, bool accept, int256 marginIfEstimate)
    {
        cap = M.capOf(reward, minMargin);
        accept = estimate <= cap;
        marginIfEstimate = int256(uint256(reward)) - int256(uint256(estimate));
    }

    /// @notice Net result: on-chain reward + declared reward - spent.
    function netOf(uint256 jobId) external view returns (int256) {
        Job storage j = _jobs[jobId];
        return M.net(uint256(j.rewardPaid) + j.rewardDeclared, j.spent);
    }

    // ------------------------------------------------------------------ internals

    function _open(uint256 jobId) private view returns (Job storage j) {
        j = _jobs[jobId];
        if (j.operator == address(0)) revert NoJob();
        if (j.status != Status.Open) revert JobClosed();
    }

    function _balance(Job storage j) private view returns (uint128) {
        return j.funded - j.spent - j.withdrawn;
    }

    function _check(uint256 jobId, Job storage j, address agent, address provider, uint128 amount)
        private
        view
        returns (uint32 r)
    {
        if (j.operator == address(0)) return M.R_NO_JOB;
        if (j.status != Status.Open) r |= M.R_CLOSED;
        if (block.timestamp >= j.deadline) r |= M.R_EXPIRED;
        if (j.agent == address(0) || agent != j.agent) r |= M.R_NOT_AGENT;
        if (!isProvider[jobId][provider]) r |= M.R_PROVIDER;
        r |= M.limitBits(j.cap, j.spent, _balance(j), j.maxPerSpend, amount);
    }

    function _fund(uint256 jobId, Job storage j, uint128 amount) private {
        uint128 bal = _balance(j);
        if (uint256(j.spent) + bal + amount > j.cap) revert OverCapFunding();
        if (j.token != address(0)) {
            uint256 before = INevfourERC20(j.token).balanceOf(address(this));
            _callToken(j.token, abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount));
            if (INevfourERC20(j.token).balanceOf(address(this)) - before != amount) revert FeeOnTransfer();
        }
        j.funded += amount;
        escrowed[j.token] += amount;
        emit JobFunded(jobId, amount, bal + amount);
    }

    function _send(address token, address to, uint128 amount) private {
        if (token == address(0)) _sendNative(to, amount);
        else _callToken(token, abi.encodeWithSelector(0xa9059cbb, to, amount));
    }

    function _sendNative(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @dev Accepts tokens that return true or nothing (USDT style); a false return or a revert fails the call.
    function _callToken(address token, bytes memory data) private {
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && (ret.length < 32 || !abi.decode(ret, (bool))))) revert TransferFailed();
    }

    function _u128(uint256 v) private pure returns (uint128) {
        if (v > type(uint128).max) revert AmountTooLarge();
        return uint128(v);
    }
}
