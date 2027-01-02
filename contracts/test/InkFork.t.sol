// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GoodBurn} from "../GoodBurn.sol";

/// Run with forge test --match-contract InkForkTest --fork-url ink -vv
/// Fork-local actors and balances only. Never broadcasts a transaction.
contract InkForkTest is Test {
    address constant TOKEN = 0x2D270e6886d130D724215A266106e6832161EAEd;

    function test_InkNativeUSDCSettlement() public {
        vm.skip(block.chainid != 57073);
        IERC20Metadata token = IERC20Metadata(TOKEN);
        assertEq(token.symbol(), "USDC");
        assertEq(token.decimals(), 6);
        address owner = makeAddr("rehearsal-owner");
        address requester = makeAddr("rehearsal-requester");
        address payer = makeAddr("rehearsal-payer");
        vm.startPrank(owner);
        GoodBurn app = new GoodBurn(TOKEN, owner, 0, address(0));
        app.setManualFee(0, owner);
        vm.stopPrank();
        assertEq(app.owner(), owner);
        assertEq(app.manualTreasury(), owner);
        assertEq(address(app.usdc()), TOKEN);
        assertEq(app.feeBps(), 0);
        assertEq(app.manualFeeBps(), 0);
        assertFalse(app.paused());

        _settle(app, token, requester, payer);
    }

    function test_DeployedInkSettlement() public {
        vm.skip(block.chainid != 57073);
        GoodBurn app = GoodBurn(0xb3A0bC75AaF3796b6b318db5944348efc99eB465);
        // Runtime compiled from the launch source at 7595ff6, including the USDC immutable.
        assertEq(address(app).codehash, bytes32(0x93d5d7a954f4b9a1b7f7fb3bfc2787b9d0c561c6cf925a66ad59aa44eee35099));
        assertEq(address(app.usdc()), TOKEN);
        assertEq(app.owner(), 0xc270303EA3bF1D6fE8ff62AA8D84e922B22Fa0Dc);
        assertEq(app.manualTreasury(), app.owner());
        assertEq(app.manualFeeBps(), 0);
        assertEq(app.feeBps(), 0);
        assertFalse(app.paused());
        _settle(app, IERC20Metadata(TOKEN), makeAddr("fork-requester"), makeAddr("fork-payer"));
    }

    function _settle(GoodBurn app, IERC20Metadata token, address requester, address payer) internal {
        uint256 vaultBefore = token.balanceOf(address(app));
        uint256 amount = 10_000; // 0.01 USDC on this local fork only
        deal(TOKEN, payer, amount);
        uint256 beforeBalance = token.balanceOf(requester);
        vm.prank(requester);
        uint256 id = app.createBill(amount, "data:application/json,%7B%7D", block.timestamp + 1 days, address(0), false);
        vm.startPrank(payer);
        assertTrue(token.approve(address(app), amount));
        vm.expectEmit(true, true, false, true, TOKEN);
        emit IERC20.Transfer(payer, requester, 4000);
        vm.expectEmit(true, true, false, true, address(app));
        emit GoodBurn.BillContribution(id, payer, 4000, 4000, amount);
        app.contribute(id, 4000, "partial");
        assertEq(token.balanceOf(requester), beforeBalance + 4000);
        assertEq(app.getBill(id).funded, 4000);
        // BillPaid reports the entire goal. Only the remainder should move.
        vm.expectEmit(true, true, false, true, TOKEN);
        emit IERC20.Transfer(payer, requester, 6000);
        vm.expectEmit(true, true, true, true, address(app));
        emit GoodBurn.BillPaid(id, payer, requester, amount, "remaining", block.timestamp);
        app.payBill(id, "remaining");
        vm.stopPrank();
        assertEq(token.balanceOf(requester), beforeBalance + amount);
        assertEq(token.balanceOf(payer), 0);
        assertEq(token.balanceOf(address(app)), vaultBefore);
        assertEq(token.allowance(payer, address(app)), 0);
        assertEq(app.getBill(id).funded, amount);
        assertEq(uint256(app.getBill(id).status), uint256(GoodBurn.BillStatus.Paid));
        assertEq(app.getBill(id).paidBy, payer);
        emit log_named_uint("Ink fork block", block.number);
    }
}
