// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {StellarPadCampaign} from "./StellarPadCampaign.sol";

/// @title StellarPad Factory
/// @notice Creates fundraising campaigns that accept confidential wETH contributions.
contract StellarPadFactory {
    event CampaignCreated(address indexed owner, address indexed campaign, string name, uint64 goalAmount, uint48 endTime);

    IERC7984 public immutable token;
    address[] private _campaigns;

    constructor(IERC7984 token_) {
        token = token_;
    }

    function campaignCount() external view returns (uint256) {
        return _campaigns.length;
    }

    function campaignAt(uint256 index) external view returns (address) {
        return _campaigns[index];
    }

    function getCampaigns() external view returns (address[] memory) {
        return _campaigns;
    }

    function createCampaign(string calldata name, uint64 goalAmount, uint48 endTime) external returns (address campaign) {
        StellarPadCampaign c = new StellarPadCampaign(token, msg.sender, name, goalAmount, endTime);
        campaign = address(c);
        _campaigns.push(campaign);
        emit CampaignCreated(msg.sender, campaign, name, goalAmount, endTime);
    }
}

