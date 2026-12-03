// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title OmniAlphaSentinel
 * @notice Reactive Omni (1-second CometBFT finality) cross-chain DeFi sentinel
 *         pairing sub-second reactive event filtering with AI wash-trade & LP IL protection.
 *         Uses block.timestamp cooldowns (NOT block counts) for Base Sepolia 200ms block compatibility.
 */
interface ISystemContract {
    struct CallbackConfiguration_V_1_0 {
        uint256 chainId;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    function subscribe(
        uint256 chain_id,
        address _contract,
        uint256 topic_0,
        uint256 topic_1,
        uint256 topic_2,
        uint256 topic_3
    ) external;

    function requestCallbackV_1_0(CallbackConfiguration_V_1_0 memory config_) external;
}

struct LogRecord {
    uint256 chain_id;
    address _contract;
    uint256 topic_0;
    uint256 topic_1;
    uint256 topic_2;
    uint256 topic_3;
    bytes data;
    uint256 block_number;
    uint256 op_code;
    uint256 block_hash;
    uint256 tx_hash;
    uint256 log_index;
}

contract OmniAlphaSentinel {
    uint256 public constant CALLBACK_GAS_LIMIT = 1_000_000;
    uint256 public constant REACTIVE_IGNORE = 0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad;

    // PoolTelemetry(address indexed pool, uint256 reserveDropBps, uint256 washScore, uint256 il24hBps, uint256 observedAt)
    uint256 public constant POOL_TELEMETRY_TOPIC0 = uint256(
        keccak256("PoolTelemetry(address,uint256,uint256,uint256,uint256)")
    );

    uint256 public immutable originChainId;
    address public immutable owner;
    ISystemContract public immutable service;
    address public immutable originEmitter;
    address public immutable callbackReceiver;

    // Timestamp-based cooldown (safe for Base Sepolia 200ms blocks)
    uint256 public cooldownSeconds = 30;
    uint256 public minReserveDropBps = 750; // 7.5% liquidity drain threshold
    uint256 public maxWashScore = 70;       // AI AlphaPulse-402 organic threshold
    uint256 public maxIl24hBps = 450;       // 4.5% 24h concentrated LP IL threshold

    mapping(address => uint256) public lastTriggeredAt;
    uint256 public totalCallbacksEmitted;

    event Callback(
        uint256 indexed chain_id,
        address indexed _contract,
        uint64 indexed gas_limit,
        bytes payload
    );

    event SentinelEvaluated(
        address indexed pool,
        uint256 reserveDropBps,
        uint256 washScore,
        uint256 il24hBps,
        bool triggered,
        uint256 observedAt
    );

    constructor(
        uint256 _originChainId,
        address _service,
        address _originEmitter,
        address _callbackReceiver
    ) payable {
        originChainId = _originChainId;
        owner = msg.sender;
        service = ISystemContract(_service);
        originEmitter = _originEmitter;
        callbackReceiver = _callbackReceiver;
    }

    receive() external payable {}

    /// @notice Reactive IPayer interface so Reactive Lasna can settle subscription/react fees
    function pay(uint256 amount) external {
        require(msg.sender == address(service), "ONLY_SERVICE");
        require(address(this).balance >= amount, "INSUFFICIENT_FUNDS");
        if (amount > 0) {
            (bool ok, ) = payable(msg.sender).call{value: amount}("");
            require(ok, "PAY_FAILED");
        }
    }

    function activateSubscription() external {
        require(msg.sender == owner, "ONLY_OWNER");
        service.subscribe(
            originChainId,
            originEmitter,
            POOL_TELEMETRY_TOPIC0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }

    /**
     * @notice Executed automatically by Reactive Omni nodes (~1s CometBFT finality)
     *         when PoolTelemetry is emitted on the origin chain (Ethereum Sepolia / Base Sepolia).
     */
    function react(LogRecord calldata log) external {
        require(log.chain_id == originChainId, "WRONG_ORIGIN_CHAIN");
        require(log._contract == originEmitter, "WRONG_ORIGIN_CONTRACT");
        require(log.topic_0 == POOL_TELEMETRY_TOPIC0, "WRONG_TOPIC");

        address pool = address(uint160(log.topic_1));
        (uint256 reserveDropBps, uint256 washScore, uint256 il24hBps, uint256 observedAt) =
            abi.decode(log.data, (uint256, uint256, uint256, uint256));

        bool riskBreach = (reserveDropBps >= minReserveDropBps) ||
                          (washScore >= maxWashScore) ||
                          (il24hBps >= maxIl24hBps);

        uint256 lastTs = lastTriggeredAt[pool];
        bool cooldownClear = (lastTs == 0) || (observedAt >= lastTs + cooldownSeconds);

        if (riskBreach && cooldownClear) {
            lastTriggeredAt[pool] = observedAt;
            totalCallbacksEmitted += 1;

            uint8 actionCode = reserveDropBps >= minReserveDropBps
                ? 1 // EMERGENCY_LP_EXIT
                : (washScore >= maxWashScore ? 2 : 3); // 2=BLOCK_WASH_ENTRY, 3=REBALANCE_CL_LP

            bytes memory payload = abi.encodeWithSignature(
                "executeProtection(address,address,uint8,uint256,uint256,uint256,uint256)",
                address(0), // replaced with Reactive VM ID by Reactive Proxy
                pool,
                actionCode,
                reserveDropBps,
                washScore,
                il24hBps,
                observedAt
            );

            service.requestCallbackV_1_0(
                ISystemContract.CallbackConfiguration_V_1_0({
                    chainId: originChainId,
                    recipient: callbackReceiver,
                    gasLimit: uint64(CALLBACK_GAS_LIMIT),
                    payload: payload
                })
            );
            emit Callback(originChainId, callbackReceiver, uint64(CALLBACK_GAS_LIMIT), payload);
            emit SentinelEvaluated(pool, reserveDropBps, washScore, il24hBps, true, observedAt);
        } else {
            emit SentinelEvaluated(pool, reserveDropBps, washScore, il24hBps, false, observedAt);
        }
    }
}
