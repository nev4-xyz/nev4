// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {NevfourJobPurse} from "../src/NevfourJobPurse.sol";
import {NevfourCapMath as M} from "../src/NevfourCapMath.sol";
import {
    NevfourBase,
    NevfourTestToken,
    NevfourReentrantProvider,
    NevfourRejectingProvider
} from "./NevfourBase.sol";

contract NevfourJobPurseTest is NevfourBase {
    // ------------------------------------------------------------ open + cap

    function test_open_setsCapAndEscrow() public {
        uint256 id = _openNative();
        NevfourJobPurse.Job memory j = purse.getJob(id);
        assertEq(j.cap, 70 ether);
        assertEq(j.operator, operator);
        assertEq(j.agent, agent);
        assertEq(purse.balanceOf(id), 70 ether);
        assertEq(purse.escrowed(address(0)), 70 ether);
        assertEq(address(purse).balance, 70 ether);
        assertTrue(purse.isProvider(id, dataVendor));
    }

    function test_order_example_acceptAndSkip() public {
        // The order's arithmetic: reward 100, keep 30 -> cap 70; estimate 80 skips, 50 accepts.
        (uint128 cap, bool a80,) = purse.quote(100, 30, 80);
        (, bool a50, int256 m50) = purse.quote(100, 30, 50);
        assertEq(cap, 70);
        assertFalse(a80);
        assertTrue(a50);
        assertEq(m50, 50);
        uint256 id = _openNative();
        (bool ok,,,) = purse.canAccept(id, 80 ether);
        assertFalse(ok);
        (ok,,,) = purse.canAccept(id, 50 ether);
        assertTrue(ok);
    }

    function test_open_rejectsMarginAboveReward() public {
        vm.prank(operator);
        vm.expectRevert(M.MarginAboveReward.selector);
        purse.openJob(_params(address(0), 10, 11, 0), _providers());
    }

    function test_open_rejectsBadDeadlineAndZeroReward() public {
        NevfourJobPurse.OpenParams memory p = _params(address(0), 10, 1, 0);
        p.deadline = uint64(block.timestamp);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.openJob(p, _providers());
        p.deadline = uint64(block.timestamp + 367 days);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.openJob(p, _providers());
        p = _params(address(0), 0, 0, 0);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.openJob(p, _providers());
    }

    function test_open_rejectsFundingAboveCap() public {
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.OverCapFunding.selector);
        purse.openJob{value: 71 ether}(_params(address(0), 100 ether, 30 ether, 71 ether), _providers());
    }

    function test_open_valueMustMatch() public {
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.ValueMismatch.selector);
        purse.openJob{value: 5 ether}(_params(address(0), 100 ether, 30 ether, 6 ether), _providers());
    }

    function test_open_tooManyProviders() public {
        address[] memory a = new address[](17);
        for (uint256 i; i < 17; ++i) a[i] = address(uint160(i + 100));
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.openJob(_params(address(0), 1, 0, 0), a);
    }

    function test_open_zeroOrSelfProviderRejected() public {
        address[] memory a = new address[](1);
        a[0] = address(purse);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.openJob(_params(address(0), 1, 0, 0), a);
    }

    // ------------------------------------------------------------ spend

    function test_spend_paysProviderDirectly() public {
        uint256 id = _openNative();
        vm.prank(agent);
        (bool paid, uint32 r) = purse.spend(id, dataVendor, 20 ether, NevfourJobPurse.Kind.Data, bytes32("q1"));
        assertTrue(paid);
        assertEq(r, 0);
        assertEq(dataVendor.balance, 20 ether);
        assertEq(purse.balanceOf(id), 50 ether);
        assertEq(purse.providerPaid(id, dataVendor), 20 ether);
        uint128[3] memory k = purse.spentByKind(id);
        assertEq(k[0], 20 ether);
        assertEq(purse.getJob(id).spendCount, 1);
    }

    function test_spend_overCapIsHeldNotPaid() public {
        uint256 id = _openNative();
        vm.prank(agent);
        purse.spend(id, dataVendor, 60 ether, NevfourJobPurse.Kind.Data, 0);
        vm.prank(agent);
        vm.expectEmit(true, true, true, true);
        emit NevfourJobPurse.SpendHeld(
            id, gpuVendor, agent, NevfourJobPurse.Kind.Compute, 20 ether, 0, M.R_OVER_CAP | M.R_UNDERFUNDED
        );
        (bool paid, uint32 r) = purse.spend(id, gpuVendor, 20 ether, NevfourJobPurse.Kind.Compute, 0);
        assertFalse(paid);
        assertEq(r, M.R_OVER_CAP | M.R_UNDERFUNDED); // 10 left in escrow too
        assertEq(gpuVendor.balance, 0);
        assertEq(purse.getJob(id).heldCount, 1);
        assertEq(purse.getJob(id).spent, 60 ether);
    }

    function test_spend_exactlyCapIsPaid() public {
        uint256 id = _openNative();
        vm.prank(agent);
        (bool paid,) = purse.spend(id, dataVendor, 70 ether, NevfourJobPurse.Kind.Data, 0);
        assertTrue(paid);
        (bool ok, uint128 h,,) = purse.canAccept(id, 1);
        assertFalse(ok);
        assertEq(h, 0);
    }

    function test_spend_underfundedIsHeld() public {
        vm.prank(operator);
        uint256 id = purse.openJob{value: 10 ether}(_params(address(0), 100 ether, 30 ether, 10 ether), _providers());
        vm.prank(agent);
        (bool paid, uint32 r) = purse.spend(id, dataVendor, 11 ether, NevfourJobPurse.Kind.Data, 0);
        assertFalse(paid);
        assertEq(r, M.R_UNDERFUNDED);
    }

    function test_spend_unknownProviderIsHeld() public {
        uint256 id = _openNative();
        vm.prank(agent);
        (bool paid, uint32 r) = purse.spend(id, stranger, 1 ether, NevfourJobPurse.Kind.Other, 0);
        assertFalse(paid);
        assertEq(r, M.R_PROVIDER);
        assertEq(stranger.balance, 1000 ether);
    }

    function test_spend_perSpendLimitHeld() public {
        NevfourJobPurse.OpenParams memory p = _params(address(0), 100 ether, 30 ether, 70 ether);
        p.maxPerSpend = 5 ether;
        vm.prank(operator);
        uint256 id = purse.openJob{value: 70 ether}(p, _providers());
        vm.prank(agent);
        (bool paid, uint32 r) = purse.spend(id, dataVendor, 6 ether, NevfourJobPurse.Kind.Data, 0);
        assertFalse(paid);
        assertEq(r, M.R_OVER_PER_SPEND);
    }

    function test_spend_strangerOperatorReverts() public {
        uint256 id = _openNative();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_NOT_AGENT));
        purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
        // the operator is not the agent either, unless it names itself
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_NOT_AGENT));
        purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
    }

    function test_spend_afterDeadlineReverts() public {
        uint256 id = _openNative();
        vm.warp(block.timestamp + 1 days);
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_EXPIRED));
        purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
    }

    function test_spend_zeroReverts() public {
        uint256 id = _openNative();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_ZERO));
        purse.spend(id, dataVendor, 0, NevfourJobPurse.Kind.Data, 0);
    }

    function test_spend_noJobReverts() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_NO_JOB));
        purse.spend(99, dataVendor, 1, NevfourJobPurse.Kind.Data, 0);
    }

    function test_spend_badKindReverts() public {
        uint256 id = _openNative();
        (bool ok,) = address(purse).call(
            abi.encodeWithSelector(NevfourJobPurse.spend.selector, id, dataVendor, uint128(1), uint8(3), bytes32(0))
        );
        assertFalse(ok);
    }

    function test_revokeAgent_sameBlock() public {
        uint256 id = _openNative();
        vm.prank(operator);
        purse.setAgent(id, address(0));
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_NOT_AGENT));
        purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
    }

    function test_removeProvider_holdsNextSpend() public {
        uint256 id = _openNative();
        vm.prank(operator);
        purse.setProvider(id, dataVendor, false);
        vm.prank(agent);
        (bool paid,) = purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
        assertFalse(paid);
    }

    function test_checkSpend_matchesSpend() public {
        uint256 id = _openNative();
        assertEq(purse.checkSpend(id, agent, dataVendor, 1 ether), 0);
        assertEq(purse.checkSpend(id, stranger, stranger, 0), M.R_NOT_AGENT | M.R_PROVIDER | M.R_ZERO);
        assertEq(purse.checkSpend(id, agent, dataVendor, 71 ether), M.R_OVER_CAP | M.R_UNDERFUNDED);
    }

    // ------------------------------------------------------------ operator powers

    function test_onlyOperatorMayChangeAnything() public {
        uint256 id = _openNative();
        vm.startPrank(stranger);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.setAgent(id, stranger);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.setProvider(id, stranger, true);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.lowerCap(id, 1);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.withdraw(id, 1);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.close(id, NevfourJobPurse.Status.Failed, 0, 0);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.fund{value: 1}(id, 1);
        vm.stopPrank();
        // the agent cannot either
        vm.startPrank(agent);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.lowerCap(id, 1);
        vm.expectRevert(NevfourJobPurse.NotOperator.selector);
        purse.withdraw(id, 1);
        vm.stopPrank();
    }

    function test_withdraw_anytime_toOperatorOnly() public {
        uint256 id = _openNative();
        uint256 before = operator.balance;
        vm.prank(operator);
        purse.withdraw(id, 30 ether);
        assertEq(operator.balance, before + 30 ether);
        assertEq(purse.balanceOf(id), 40 ether);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.withdraw(id, 41 ether);
    }

    function test_withdraw_afterClose_nothingLeft() public {
        uint256 id = _openNative();
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Cancelled, 0, 0);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.withdraw(id, 1);
    }

    function test_lowerCap_onlyDown_notBelowSpent() public {
        uint256 id = _openNative();
        vm.prank(agent);
        purse.spend(id, dataVendor, 20 ether, NevfourJobPurse.Kind.Data, 0);
        vm.startPrank(operator);
        vm.expectRevert(NevfourJobPurse.CapCanOnlyGoDown.selector);
        purse.lowerCap(id, 71 ether);
        vm.expectRevert(NevfourJobPurse.CapCanOnlyGoDown.selector);
        purse.lowerCap(id, 19 ether);
        purse.lowerCap(id, 25 ether);
        vm.stopPrank();
        vm.prank(agent);
        (bool paid, uint32 r) = purse.spend(id, dataVendor, 6 ether, NevfourJobPurse.Kind.Data, 0);
        assertFalse(paid);
        assertEq(r, M.R_OVER_CAP);
    }

    function test_fund_topUp_respectsCap() public {
        vm.prank(operator);
        uint256 id = purse.openJob(_params(address(0), 100 ether, 30 ether, 0), _providers());
        vm.prank(operator);
        purse.fund{value: 40 ether}(id, 40 ether);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.OverCapFunding.selector);
        purse.fund{value: 31 ether}(id, 31 ether);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.ValueMismatch.selector);
        purse.fund{value: 1 ether}(id, 2 ether);
    }

    function test_close_refundsRemainder_andStopsSpending() public {
        uint256 id = _openNative();
        vm.prank(agent);
        purse.spend(id, dataVendor, 15 ether, NevfourJobPurse.Kind.Data, 0);
        vm.prank(agent);
        purse.spend(id, gpuVendor, 25 ether, NevfourJobPurse.Kind.Compute, 0);
        uint256 before = operator.balance;
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Succeeded, 0, keccak256("result"));
        assertEq(operator.balance, before + 30 ether);
        assertEq(purse.balanceOf(id), 0);
        assertEq(address(purse).balance, 0);
        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(NevfourJobPurse.SpendRefused.selector, M.R_CLOSED | M.R_UNDERFUNDED)
        );
        purse.spend(id, dataVendor, 1 ether, NevfourJobPurse.Kind.Data, 0);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.JobClosed.selector);
        purse.close(id, NevfourJobPurse.Status.Failed, 0, 0);
    }

    function test_close_cannotBeOpenStatus() public {
        uint256 id = _openNative();
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.BadParams.selector);
        purse.close(id, NevfourJobPurse.Status.Open, 0, 0);
    }

    function test_failedJob_keepsCostsVisible() public {
        uint256 id = _openNative();
        vm.prank(agent);
        purse.spend(id, gpuVendor, 12 ether, NevfourJobPurse.Kind.Compute, 0);
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Failed, 0, 0);
        NevfourJobPurse.Job memory j = purse.getJob(id);
        assertEq(uint8(j.status), uint8(NevfourJobPurse.Status.Failed));
        assertEq(j.spent, 12 ether);
        assertEq(purse.netOf(id), -12 ether);
    }

    // ------------------------------------------------------------ reward

    function test_payReward_forwardedToOperator() public {
        uint256 id = _openNative();
        vm.prank(agent);
        purse.spend(id, dataVendor, 40 ether, NevfourJobPurse.Kind.Data, 0);
        uint256 before = operator.balance;
        vm.prank(client);
        purse.payReward{value: 100 ether}(id, 100 ether);
        assertEq(operator.balance, before + 100 ether);
        assertEq(address(purse).balance, 30 ether); // only the unspent escrow stays
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Succeeded, 5 ether, 0);
        assertEq(purse.netOf(id), 65 ether); // 100 paid + 5 declared - 40 spent
    }

    function test_payReward_valueMismatch_and_noJob() public {
        uint256 id = _openNative();
        vm.prank(client);
        vm.expectRevert(NevfourJobPurse.ValueMismatch.selector);
        purse.payReward{value: 1}(id, 2);
        vm.prank(client);
        vm.expectRevert(NevfourJobPurse.NoJob.selector);
        purse.payReward{value: 1}(77, 1);
    }

    // ------------------------------------------------------------ hostile receivers

    function test_reentrantProvider_cannotReenter() public {
        NevfourReentrantProvider evil = new NevfourReentrantProvider(purse);
        address[] memory a = new address[](1);
        a[0] = address(evil);
        NevfourJobPurse.OpenParams memory p = _params(address(0), 100 ether, 30 ether, 70 ether);
        p.agent = address(evil); // worst case: the provider is also the agent key
        vm.prank(operator);
        uint256 id = purse.openJob{value: 70 ether}(p, a);
        for (uint8 attack = 1; attack <= 3; ++attack) {
            evil.arm(id, attack);
            vm.prank(address(evil));
            purse.spend(id, address(evil), 1 ether, NevfourJobPurse.Kind.Data, 0);
            assertTrue(evil.sawRevert());
        }
        assertEq(purse.getJob(id).spent, 3 ether);
        assertEq(purse.balanceOf(id), 67 ether);
        assertEq(address(purse).balance, 67 ether);
    }

    function test_rejectingProvider_spendReverts_noStateChange() public {
        NevfourRejectingProvider bad = new NevfourRejectingProvider();
        uint256 id = _openNative();
        vm.prank(operator);
        purse.setProvider(id, address(bad), true);
        vm.prank(agent);
        vm.expectRevert(NevfourJobPurse.TransferFailed.selector);
        purse.spend(id, address(bad), 1 ether, NevfourJobPurse.Kind.Data, 0);
        assertEq(purse.getJob(id).spent, 0);
    }

    // ------------------------------------------------------------ ERC-20 jobs

    function _openToken(NevfourTestToken t, uint128 amt) internal returns (uint256 id) {
        t.mint(operator, 1_000_000e6);
        vm.prank(operator);
        t.approve(address(purse), type(uint256).max);
        vm.prank(operator);
        id = purse.openJob(_params(address(t), 100e6, 30e6, amt), _providers());
    }

    function test_token_job_fullCycle() public {
        NevfourTestToken t = new NevfourTestToken();
        uint256 id = _openToken(t, 70e6);
        assertEq(t.balanceOf(address(purse)), 70e6);
        vm.prank(agent);
        purse.spend(id, dataVendor, 20e6, NevfourJobPurse.Kind.Data, 0);
        assertEq(t.balanceOf(dataVendor), 20e6);
        t.mint(client, 100e6);
        vm.prank(client);
        t.approve(address(purse), 100e6);
        vm.prank(client);
        purse.payReward(id, 100e6);
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Succeeded, 0, 0);
        assertEq(t.balanceOf(address(purse)), 0);
        assertEq(purse.escrowed(address(t)), 0);
        assertEq(purse.netOf(id), 80e6);
    }

    function test_token_noReturnToken_works() public {
        NevfourTestToken t = new NevfourTestToken();
        t.setMode(3);
        uint256 id = _openToken(t, 70e6);
        vm.prank(agent);
        (bool paid,) = purse.spend(id, dataVendor, 1e6, NevfourJobPurse.Kind.Data, 0);
        assertTrue(paid);
        assertEq(t.balanceOf(dataVendor), 1e6);
    }

    function test_token_feeOnTransfer_refused() public {
        NevfourTestToken t = new NevfourTestToken();
        t.setMode(1);
        t.mint(operator, 1000e6);
        vm.prank(operator);
        t.approve(address(purse), type(uint256).max);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.FeeOnTransfer.selector);
        purse.openJob(_params(address(t), 100e6, 30e6, 70e6), _providers());
    }

    function test_token_falseReturn_refused() public {
        NevfourTestToken t = new NevfourTestToken();
        t.setMode(2);
        t.mint(operator, 1000e6);
        vm.prank(operator);
        t.approve(address(purse), type(uint256).max);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.TransferFailed.selector);
        purse.openJob(_params(address(t), 100e6, 30e6, 70e6), _providers());
    }

    function test_token_job_rejectsValue_and_nonContractToken() public {
        NevfourTestToken t = new NevfourTestToken();
        t.mint(operator, 1000e6);
        vm.prank(operator);
        t.approve(address(purse), type(uint256).max);
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.ValueMismatch.selector);
        purse.openJob{value: 1}(_params(address(t), 100e6, 30e6, 70e6), _providers());
        vm.prank(operator);
        vm.expectRevert(NevfourJobPurse.NotAToken.selector);
        purse.openJob(_params(makeAddr("eoa"), 100e6, 30e6, 0), _providers());
    }

    function test_escrowSeparatedBetweenJobs() public {
        uint256 a = _openNative();
        uint256 b = _openNative();
        vm.prank(operator);
        purse.withdraw(a, 70 ether);
        assertEq(purse.balanceOf(b), 70 ether);
        vm.prank(agent);
        (bool paid,) = purse.spend(b, dataVendor, 70 ether, NevfourJobPurse.Kind.Data, 0);
        assertTrue(paid);
        vm.prank(agent);
        (paid,) = purse.spend(a, dataVendor, 1, NevfourJobPurse.Kind.Data, 0);
        assertFalse(paid); // job a is empty: held, never paid from job b's escrow
    }

    // ------------------------------------------------------------ fuzz

    function testFuzz_spendNeverPassesCap(uint128 reward, uint128 margin, uint128[6] memory amounts) public {
        reward = uint128(bound(reward, 1, 1e24));
        margin = uint128(bound(margin, 0, reward));
        uint128 cap = reward - margin;
        vm.prank(operator);
        vm.deal(operator, uint256(cap) + 1 ether);
        uint256 id = purse.openJob{value: cap}(_params(address(0), reward, margin, cap), _providers());
        for (uint256 i; i < amounts.length; ++i) {
            uint128 amt = uint128(bound(amounts[i], 1, uint256(cap) + 10));
            vm.prank(agent);
            purse.spend(id, i % 2 == 0 ? dataVendor : gpuVendor, amt, NevfourJobPurse.Kind(i % 3), 0);
            NevfourJobPurse.Job memory j = purse.getJob(id);
            assertLe(j.spent, j.cap);
            assertEq(address(purse).balance, j.funded - j.spent - j.withdrawn);
        }
    }

    function testFuzz_quoteMatchesCanAccept(uint128 estimate) public {
        uint256 id = _openNative();
        (bool a,,,) = purse.canAccept(id, estimate);
        (, bool b,) = purse.quote(100 ether, 30 ether, estimate);
        assertEq(a, b);
    }
}
