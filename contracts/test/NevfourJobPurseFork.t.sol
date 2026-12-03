// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NevfourJobPurse} from "../src/NevfourJobPurse.sol";

interface IERC20Like {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
}

/// Runs against a fork of Elysium mainnet (chain 99901). Skipped when the RPC is unreachable.
/// forge test --match-contract Fork --fork-url https://rpc.elysium.kinetiq.xyz
contract NevfourJobPurseForkTest is Test {
    // Elysium tokens, read on chain 3 Dec 2026 (code present, symbol USDC / WHYPE).
    address constant USDC = 0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65;
    address constant WHYPE = 0xbA876237B0F021A6c6D852d6c26E107997cC5E81;

    NevfourJobPurse purse;
    address operator = makeAddr("operator");
    address agent = makeAddr("agent");
    address vendor = makeAddr("vendor");

    function setUp() public {
        if (block.chainid != 99901) return;
        purse = new NevfourJobPurse();
        vm.deal(operator, 10 ether);
        vm.deal(agent, 1 ether);
    }

    function _p(address token, uint128 fundAmt) internal view returns (NevfourJobPurse.OpenParams memory) {
        return NevfourJobPurse.OpenParams({
            token: token,
            agent: agent,
            reward: 1 ether,
            minMargin: 0.3 ether,
            maxPerSpend: 0,
            deadline: uint64(block.timestamp + 1 days),
            specHash: keccak256("fork"),
            fundAmount: fundAmt
        });
    }

    function test_fork_nativeHypeJob() public {
        if (block.chainid != 99901) return;
        address[] memory pr = new address[](1);
        pr[0] = vendor;
        vm.prank(operator);
        uint256 id = purse.openJob{value: 0.7 ether}(_p(address(0), 0.7 ether), pr);
        vm.prank(agent);
        (bool paid,) = purse.spend(id, vendor, 0.5 ether, NevfourJobPurse.Kind.Compute, bytes32("gpu"));
        assertTrue(paid);
        vm.prank(agent);
        (paid,) = purse.spend(id, vendor, 0.3 ether, NevfourJobPurse.Kind.Compute, 0);
        assertFalse(paid);
        vm.prank(operator);
        purse.close(id, NevfourJobPurse.Status.Succeeded, 1 ether, 0);
        assertEq(vendor.balance, 0.5 ether);
        assertEq(address(purse).balance, 0);
    }

    function test_fork_realUsdcJob() public {
        if (block.chainid != 99901) return;
        assertGt(USDC.code.length, 0);
        deal(USDC, operator, 1_000_000);
        vm.prank(operator);
        IERC20Like(USDC).approve(address(purse), type(uint256).max);
        address[] memory pr = new address[](1);
        pr[0] = vendor;
        NevfourJobPurse.OpenParams memory p = _p(USDC, 700_000);
        p.reward = 1_000_000;
        p.minMargin = 300_000;
        vm.prank(operator);
        uint256 id = purse.openJob(p, pr);
        vm.prank(agent);
        purse.spend(id, vendor, 250_000, NevfourJobPurse.Kind.Data, 0);
        assertEq(IERC20Like(USDC).balanceOf(vendor), 250_000);
        vm.prank(operator);
        purse.withdraw(id, 450_000);
        assertEq(IERC20Like(USDC).balanceOf(address(purse)), 0);
    }

    function test_fork_deployGas() public {
        if (block.chainid != 99901) return;
        uint256 g = gasleft();
        new NevfourJobPurse();
        emit log_named_uint("deploy gas (approx, in-EVM)", g - gasleft());
        assertGt(WHYPE.code.length, 0);
    }
}
