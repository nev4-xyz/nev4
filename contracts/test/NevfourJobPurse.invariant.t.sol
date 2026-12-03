// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NevfourJobPurse} from "../src/NevfourJobPurse.sol";
import {NevfourTestToken} from "./NevfourBase.sol";

/// Random operators open, fund, spend, withdraw, lower caps, pay rewards and close jobs in native HYPE and an ERC-20.
contract NevfourPurseHandler is Test {
    NevfourJobPurse public purse;
    NevfourTestToken public token;
    address[3] public operators = [address(0xA1), address(0xA2), address(0xA3)];
    address public agent = address(0xA9);
    address[2] public providers = [address(0xB1), address(0xB2)];
    uint256[] public ids;
    uint256 public paidOut; // native paid to providers

    constructor(NevfourJobPurse p, NevfourTestToken t) {
        purse = p;
        token = t;
        for (uint256 i; i < 3; ++i) {
            vm.deal(operators[i], 1e30);
            t.mint(operators[i], 1e30);
            vm.prank(operators[i]);
            t.approve(address(p), type(uint256).max);
        }
    }

    function idsLength() external view returns (uint256) {
        return ids.length;
    }

    function open(uint256 who, uint128 reward, uint128 margin, uint128 fundAmt, bool useToken) external {
        address op = operators[who % 3];
        reward = uint128(bound(reward, 1, 1e24));
        margin = uint128(bound(margin, 0, reward));
        fundAmt = uint128(bound(fundAmt, 0, reward - margin));
        address[] memory pr = new address[](2);
        pr[0] = providers[0];
        pr[1] = providers[1];
        NevfourJobPurse.OpenParams memory p = NevfourJobPurse.OpenParams({
            token: useToken ? address(token) : address(0),
            agent: agent,
            reward: reward,
            minMargin: margin,
            maxPerSpend: 0,
            deadline: uint64(block.timestamp + 30 days),
            specHash: bytes32(0),
            fundAmount: fundAmt
        });
        vm.prank(op);
        uint256 id = purse.openJob{value: useToken ? 0 : fundAmt}(p, pr);
        ids.push(id);
    }

    function _pick(uint256 s) internal view returns (uint256) {
        return ids[s % ids.length];
    }

    function spend(uint256 s, uint128 amt, uint256 prov) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        amt = uint128(bound(amt, 1, 1e24));
        NevfourJobPurse.Job memory j = purse.getJob(id);
        if (j.status != NevfourJobPurse.Status.Open) return;
        vm.prank(agent);
        (bool paid,) = purse.spend(id, providers[prov % 2], amt, NevfourJobPurse.Kind.Compute, 0);
        if (paid && j.token == address(0)) paidOut += amt;
    }

    function fund(uint256 s, uint128 amt) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        NevfourJobPurse.Job memory j = purse.getJob(id);
        if (j.status != NevfourJobPurse.Status.Open) return;
        uint256 used = uint256(j.spent) + purse.balanceOf(id);
        if (used >= j.cap) return;
        uint256 room = uint256(j.cap) - used;
        amt = uint128(bound(amt, 1, room));
        vm.prank(j.operator);
        purse.fund{value: j.token == address(0) ? amt : 0}(id, amt);
    }

    function withdraw(uint256 s, uint128 amt) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        uint128 bal = purse.balanceOf(id);
        if (bal == 0) return;
        amt = uint128(bound(amt, 1, bal));
        vm.prank(purse.getJob(id).operator);
        purse.withdraw(id, amt);
    }

    function lower(uint256 s, uint128 c) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        NevfourJobPurse.Job memory j = purse.getJob(id);
        if (j.status != NevfourJobPurse.Status.Open || j.cap == j.spent) return;
        c = uint128(bound(c, j.spent, j.cap - 1));
        vm.prank(j.operator);
        purse.lowerCap(id, c);
    }

    function payReward(uint256 s, uint128 amt) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        amt = uint128(bound(amt, 1, 1e24));
        NevfourJobPurse.Job memory j = purse.getJob(id);
        address payer = address(0xC1);
        vm.deal(payer, amt);
        if (j.token != address(0)) {
            token.mint(payer, amt);
            vm.prank(payer);
            token.approve(address(purse), amt);
        }
        vm.prank(payer);
        purse.payReward{value: j.token == address(0) ? amt : 0}(id, amt);
    }

    function close(uint256 s, uint8 st) external {
        if (ids.length == 0) return;
        uint256 id = _pick(s);
        NevfourJobPurse.Job memory j = purse.getJob(id);
        if (j.status != NevfourJobPurse.Status.Open) return;
        vm.prank(j.operator);
        purse.close(id, NevfourJobPurse.Status(1 + (st % 3)), 0, 0);
    }

    function warp(uint32 dt) external {
        vm.warp(block.timestamp + bound(dt, 1, 3 days));
    }
}

contract NevfourJobPurseInvariant is Test {
    NevfourJobPurse purse;
    NevfourTestToken token;
    NevfourPurseHandler h;

    function setUp() public {
        purse = new NevfourJobPurse();
        token = new NevfourTestToken();
        h = new NevfourPurseHandler(purse, token);
        targetContract(address(h));
    }

    /// Escrow equals the sum of unspent job balances, per asset, and the purse holds exactly that.
    function invariant_escrowEqualsSumOfBalances() public view {
        uint256 n = h.idsLength();
        uint256 sumNative;
        uint256 sumToken;
        for (uint256 i; i < n; ++i) {
            uint256 id = h.ids(i);
            NevfourJobPurse.Job memory j = purse.getJob(id);
            uint256 bal = purse.balanceOf(id);
            if (j.token == address(0)) sumNative += bal;
            else sumToken += bal;
        }
        assertEq(purse.escrowed(address(0)), sumNative);
        assertEq(purse.escrowed(address(token)), sumToken);
        assertEq(address(purse).balance, sumNative);
        assertEq(token.balanceOf(address(purse)), sumToken);
    }

    /// No job ever spends past its cap, and a closed job holds nothing.
    function invariant_capAndClosedJobs() public view {
        uint256 n = h.idsLength();
        for (uint256 i; i < n; ++i) {
            uint256 id = h.ids(i);
            NevfourJobPurse.Job memory j = purse.getJob(id);
            assertLe(j.spent, j.cap);
            assertLe(j.cap, j.reward - j.minMargin);
            assertEq(uint256(j.funded), uint256(j.spent) + j.withdrawn + purse.balanceOf(id));
            if (j.status != NevfourJobPurse.Status.Open) assertEq(purse.balanceOf(id), 0);
        }
    }

    /// Native paid to providers equals their balances (nothing else ever pays them).
    function invariant_providersOnlyGetSpends() public view {
        assertEq(address(0xB1).balance + address(0xB2).balance, h.paidOut());
    }
}
