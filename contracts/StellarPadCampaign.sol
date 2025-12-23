// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @title StellarPad Campaign
/// @notice Accepts confidential wETH contributions and keeps encrypted per-user and total statistics.
contract StellarPadCampaign is ZamaEthereumConfig {
    error NotOwner();
    error CampaignEnded();
    error InvalidEndTime();

    event Contribution(address indexed contributor, euint64 transferredAmount);
    event Ended(address indexed owner, euint64 withdrawnAmount);

    IERC7984 public immutable token;
    address public immutable owner;
    string public name;
    uint64 public goalAmount;
    uint48 public endTime;
    bool public ended;

    mapping(address contributor => euint64) private _contributed;
    mapping(address contributor => bool) private _isContributor;
    address[] private _contributors;

    euint64 private _totalContributed;

    constructor(IERC7984 token_, address owner_, string memory name_, uint64 goalAmount_, uint48 endTime_) {
        if (endTime_ == 0) revert InvalidEndTime();
        token = token_;
        owner = owner_;
        name = name_;
        goalAmount = goalAmount_;
        endTime = endTime_;
    }

    function isActive() public view returns (bool) {
        return !ended && block.timestamp < endTime;
    }

    function contributorCount() external view returns (uint256) {
        return _contributors.length;
    }

    function contributorAt(uint256 index) external view returns (address) {
        return _contributors[index];
    }

    /// @notice Returns the encrypted contribution of `contributor`.
    /// @dev The caller must have permission to decrypt the returned ciphertext.
    function contributedOf(address contributor) external view returns (euint64) {
        return _contributed[contributor];
    }

    /// @notice Returns the encrypted total contributions.
    /// @dev The caller must have permission to decrypt the returned ciphertext.
    function totalContributed() external view returns (euint64) {
        return _totalContributed;
    }

    /// @notice Contribute confidential wETH.
    /// @dev Requires the contributor to set the campaign as an operator on the token (setOperator).
    function contribute(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        if (!isActive()) revert CampaignEnded();

        euint64 transferred = token.confidentialTransferFrom(msg.sender, address(this), encryptedAmount, inputProof);

        if (!_isContributor[msg.sender]) {
            _isContributor[msg.sender] = true;
            _contributors.push(msg.sender);
        }

        euint64 userTotal = FHE.add(_contributed[msg.sender], transferred);
        euint64 total = FHE.add(_totalContributed, transferred);

        _contributed[msg.sender] = userTotal;
        _totalContributed = total;

        FHE.allowThis(userTotal);
        FHE.allow(userTotal, msg.sender);
        FHE.allow(userTotal, owner);

        FHE.allowThis(total);
        FHE.allow(total, owner);

        emit Contribution(msg.sender, transferred);
    }

    /// @notice Ends the campaign and transfers all confidential wETH held by this contract to the owner.
    function endAndWithdraw() external {
        if (msg.sender != owner) revert NotOwner();
        ended = true;

        euint64 balance = token.confidentialBalanceOf(address(this));
        euint64 withdrawn = token.confidentialTransfer(owner, balance);

        FHE.allowThis(withdrawn);
        FHE.allow(withdrawn, owner);

        emit Ended(owner, withdrawn);
    }
}

