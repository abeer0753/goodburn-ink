// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GoodBurn} from "../GoodBurn.sol";
import {GoodBurnVerifier} from "../GoodBurnVerifier.sol";
import {GoodBurnEscrow} from "../GoodBurnEscrow.sol";
import {GoodBurnAgent} from "../GoodBurnAgent.sol";
import {GoodBurnBadges} from "../GoodBurnBadges.sol";
import {GoodBurnPaymaster} from "../GoodBurnPaymaster.sol";

/// @title DeployGoodBurnSuite — Deploys the full GoodBurn contract suite on Ink Sepolia (763373) or Ink Mainnet (57073)
contract DeployGoodBurnSuite is Script {
    address internal constant INK_MAINNET_USDC = 0x2D270e6886d130D724215A266106e6832161EAEd;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(deployerKey);
        require(block.chainid == 57073 || block.chainid == 763373, "Ink only");
        address usdcAddr = block.chainid == 57073 ? INK_MAINNET_USDC : vm.envAddress("INK_SEPOLIA_TEST_USDC");
        require(usdcAddr.code.length > 0, "Missing token contract");

        vm.startBroadcast(deployerKey);

        GoodBurn goodBurn = new GoodBurn(usdcAddr, owner, 0, owner); // 0% direct fee; owner & treasury stay deployer
        goodBurn.setManualFee(1000, owner); // 10% external-link manual fee

        GoodBurnVerifier verifier = new GoodBurnVerifier(owner);
        GoodBurnEscrow escrow = new GoodBurnEscrow(owner, goodBurn, owner, owner);
        GoodBurnAgent agent = new GoodBurnAgent(owner, goodBurn, verifier);
        GoodBurnBadges badges = new GoodBurnBadges(owner);
        GoodBurnPaymaster paymaster = new GoodBurnPaymaster(owner, goodBurn);

        goodBurn.setTrustedAgent(address(agent), true);
        goodBurn.setTrustedPaymaster(address(paymaster), true);
        goodBurn.setTrustedEscrow(address(escrow), true);

        vm.stopBroadcast();

        console2.log("Owner / Treasury:", owner);
        console2.log("GoodBurn:        ", address(goodBurn));
        console2.log("GoodBurnVerifier:", address(verifier));
        console2.log("GoodBurnEscrow:  ", address(escrow));
        console2.log("GoodBurnAgent:   ", address(agent));
        console2.log("GoodBurnBadges:  ", address(badges));
        console2.log("GoodBurnPaymaster:", address(paymaster));
    }
}
