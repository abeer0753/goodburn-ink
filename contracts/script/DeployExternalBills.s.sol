// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {GoodBurn} from "../GoodBurn.sol";

/// @notice Deploys the GoodBurn contract used for external-link bills on Ink.
contract DeployExternalBills is Script {
    address internal constant INK_MAINNET_USDC = 0x2D270e6886d130D724215A266106e6832161EAEd;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(deployerKey);
        require(block.chainid == 57073 || block.chainid == 763373, "Ink only");
        address usdcAddr = block.chainid == 57073 ? INK_MAINNET_USDC : vm.envAddress("INK_SEPOLIA_TEST_USDC");
        require(usdcAddr.code.length > 0, "Missing token contract");

        vm.startBroadcast(deployerKey);
        GoodBurn bill = new GoodBurn(usdcAddr, owner, 0, address(0));
        bill.setManualFee(0, owner);
        vm.stopBroadcast();

        console2.log("GoodBurn external:", address(bill));
        console2.log("Owner:", owner);
        console2.log("Treasury:", bill.manualTreasury());
    }
}
