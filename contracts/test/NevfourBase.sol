// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NevfourJobPurse} from "../src/NevfourJobPurse.sol";

/// Plain ERC-20 with a mint for tests. `mode` switches hostile behaviours.
contract NevfourTestToken {
    string public name = "Test";
    string public symbol = "TST";
    uint8 public decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    // 0 normal, 1 fee-on-transfer (1%), 2 returns false, 3 returns nothing (USDT style)
    uint8 public mode;

    function setMode(uint8 m) external {
        mode = m;
    }

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
        totalSupply += v;
    }

    function approve(address s, uint256 v) external returns (bool) {
        allowance[msg.sender][s] = v;
        return true;
    }

    function _move(address f, address t, uint256 v) internal {
        require(balanceOf[f] >= v, "bal");
        balanceOf[f] -= v;
        uint256 fee = mode == 1 ? v / 100 : 0;
        balanceOf[t] += v - fee;
        totalSupply -= fee;
    }

    function transfer(address t, uint256 v) external {
        if (mode == 2) {
            assembly {
                mstore(0, 0)
                return(0, 32)
            }
        }
        _move(msg.sender, t, v);
        if (mode != 3) {
            assembly {
                mstore(0, 1)
                return(0, 32)
            }
        }
    }

    function transferFrom(address f, address t, uint256 v) external {
        if (mode == 2) {
            assembly {
                mstore(0, 0)
                return(0, 32)
            }
        }
        require(allowance[f][msg.sender] >= v, "allow");
        allowance[f][msg.sender] -= v;
        _move(f, t, v);
        if (mode != 3) {
            assembly {
                mstore(0, 1)
                return(0, 32)
            }
        }
    }
}

/// Provider that tries to re-enter the purse when paid.
contract NevfourReentrantProvider {
    NevfourJobPurse public purse;
    uint256 public jobId;
    uint8 public attack; // 1 spend again, 2 withdraw, 3 close
    bool public sawRevert;

    constructor(NevfourJobPurse p) {
        purse = p;
    }

    function arm(uint256 id, uint8 a) external {
        jobId = id;
        attack = a;
    }

    receive() external payable {
        if (attack == 1) {
            try purse.spend(jobId, address(this), 1, NevfourJobPurse.Kind.Data, bytes32(0)) {} catch { sawRevert = true; }
        } else if (attack == 2) {
            try purse.withdraw(jobId, 1) {} catch { sawRevert = true; }
        } else if (attack == 3) {
            try purse.close(jobId, NevfourJobPurse.Status.Failed, 0, bytes32(0)) {} catch { sawRevert = true; }
        }
    }
}

/// Provider that refuses native payments.
contract NevfourRejectingProvider {
    receive() external payable {
        revert("no");
    }
}

abstract contract NevfourBase is Test {
    NevfourJobPurse internal purse;
    address internal operator = makeAddr("operator");
    address internal agent = makeAddr("agent");
    address internal dataVendor = makeAddr("dataVendor");
    address internal gpuVendor = makeAddr("gpuVendor");
    address internal stranger = makeAddr("stranger");
    address internal client = makeAddr("client");

    function setUp() public virtual {
        purse = new NevfourJobPurse();
        vm.deal(operator, 1000 ether);
        vm.deal(client, 1000 ether);
        vm.deal(stranger, 1000 ether);
        vm.deal(agent, 1 ether);
    }

    function _params(address token, uint128 reward, uint128 margin, uint128 fundAmt)
        internal
        view
        returns (NevfourJobPurse.OpenParams memory p)
    {
        p = NevfourJobPurse.OpenParams({
            token: token,
            agent: agent,
            reward: reward,
            minMargin: margin,
            maxPerSpend: 0,
            deadline: uint64(block.timestamp + 1 days),
            specHash: keccak256("job"),
            fundAmount: fundAmt
        });
    }

    function _providers() internal view returns (address[] memory a) {
        a = new address[](2);
        a[0] = dataVendor;
        a[1] = gpuVendor;
    }

    /// Native job: reward 100, margin 30 -> cap 70, funded 70.
    function _openNative() internal returns (uint256 id) {
        vm.prank(operator);
        id = purse.openJob{value: 70 ether}(_params(address(0), 100 ether, 30 ether, 70 ether), _providers());
    }
}
