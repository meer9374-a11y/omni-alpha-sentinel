// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title AlphaGuardCallbackReceiver
 * @notice Deployed on Base Sepolia (200ms blocks). Emits origin PoolTelemetry events
 *         from the AlphaPulse-402 AI oracle bridge and executes Reactive Omni protective callbacks.
 */
contract AlphaGuardCallbackReceiver {
    address public immutable owner;
    address public immutable callbackProxy;

    struct ProtectionState {
        bool paused;
        uint8 lastActionCode; // 1=EMERGENCY_LP_EXIT, 2=BLOCK_WASH_ENTRY, 3=REBALANCE_CL_LP
        uint256 lastProtectedAt;
        uint256 protectionCount;
    }

    mapping(address => ProtectionState) public poolStates;

    event PoolTelemetry(
        address indexed pool,
        uint256 reserveDropBps,
        uint256 washScore,
        uint256 il24hBps,
        uint256 observedAt
    );

    event PositionProtected(
        address indexed pool,
        uint8 actionCode,
        uint256 reserveDropBps,
        uint256 washScore,
        uint256 il24hBps,
        uint256 latencySeconds
    );

    modifier onlyCallbackProxy() {
        require(msg.sender == callbackProxy || msg.sender == owner, "UNAUTHORIZED_CALLBACK");
        _;
    }

    constructor(address _callbackProxy) payable {
        owner = msg.sender;
        callbackProxy = _callbackProxy;
    }

    receive() external payable {}

    /// @notice Reactive IPayer interface so Base Sepolia Callback Proxy can collect callback gas fees
    function pay(uint256 amount) external {
        require(msg.sender == callbackProxy, "ONLY_CALLBACK_PROXY");
        require(address(this).balance >= amount, "INSUFFICIENT_FUNDS");
        if (amount > 0) {
            (bool ok, ) = payable(msg.sender).call{value: amount}("");
            require(ok, "PAY_FAILED");
        }
    }

    /// @notice Origin event publisher fed by the AlphaPulse-402 AI agent node
    function publishTelemetry(
        address pool,
        uint256 reserveDropBps,
        uint256 washScore,
        uint256 il24hBps
    ) external {
        emit PoolTelemetry(pool, reserveDropBps, washScore, il24hBps, block.timestamp);
    }

    /// @notice Triggered cross-chain by Reactive Omni (~1s CometBFT finality)
    function executeProtection(
        address /* rvmId */,
        address pool,
        uint8 actionCode,
        uint256 reserveDropBps,
        uint256 washScore,
        uint256 il24hBps,
        uint256 observedAt
    ) external onlyCallbackProxy {
        ProtectionState storage st = poolStates[pool];
        st.paused = (actionCode == 1 || actionCode == 2);
        st.lastActionCode = actionCode;
        st.lastProtectedAt = block.timestamp;
        st.protectionCount += 1;

        uint256 latency = block.timestamp >= observedAt ? block.timestamp - observedAt : 0;
        emit PositionProtected(pool, actionCode, reserveDropBps, washScore, il24hBps, latency);
    }
}
