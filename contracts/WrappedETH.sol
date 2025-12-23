// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title Wrapped ETH (confidential)
/// @notice A simple confidential token faucet used for demos and testnets.
contract WrappedETH is ERC7984, ZamaEthereumConfig {
    constructor() ERC7984("Wrapped ETH", "wETH", "") {}

    function decimals() public view virtual override returns (uint8) {
        return 18;
    }

    /// @notice Mints tokens to `to`.
    /// @dev Amount is in token smallest units and must fit into uint64.
    function mint(address to, uint64 amount) external {
        euint64 encryptedAmount = FHE.asEuint64(amount);
        _mint(to, encryptedAmount);
    }

    /// @notice Convenience faucet that mints to the caller.
    /// @dev Amount is in token smallest units and must fit into uint64.
    function faucet(uint64 amount) external {
        euint64 encryptedAmount = FHE.asEuint64(amount);
        _mint(msg.sender, encryptedAmount);
    }
}

