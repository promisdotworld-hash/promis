// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PromisPay
/// @notice Takes payment in one token and splits it on the spot: a fixed share is burned, the rest goes to the reserve wallet.
/// @dev Design rules, each covered by tests:
///  - Nothing stays in the contract. Every payment is forwarded in the same transaction.
///  - The burn share is set once at deployment and can never be changed.
///  - "Burned" means sent to 0x...dEaD, an address nobody controls. It works for any ERC-20, including tokens without a burn function.
///  - The owner can only change where the reserve share goes. The owner cannot redirect the burn share.
///  - `ref` ties a payment to an account off chain. It has no effect on where funds go.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisPay {
    address public constant BURN = 0x000000000000000000000000000000000000dEaD;
    uint256 public constant BPS = 10_000;

    address public owner;
    address public pendingOwner;
    address public token;
    address public reserve;
    uint256 public burnBps;

    uint256 public totalReceived;
    uint256 public totalBurned;
    uint256 private _entered = 1;

    event Paid(address indexed payer, bytes32 indexed ref, uint256 received, uint256 burned, uint256 toReserve);
    event ReserveChanged(address indexed from, address indexed to);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error Reentrancy();
    error ZeroAmount();
    error ZeroAddress();
    error BadBps();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address token_, address reserve_, uint256 burnBps_, address owner_) {
        if (token_ == address(0) || reserve_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        if (burnBps_ > BPS) revert BadBps();
        token = token_;
        reserve = reserve_;
        burnBps = burnBps_;
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice Pay `amount` tokens. The caller must have approved this contract for at least `amount`.
    function pay(uint256 amount, bytes32 ref) external {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        if (amount == 0) revert ZeroAmount();
        uint256 before = _balance();
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool))) || token.code.length == 0) revert TransferFailed();
        uint256 received = _balance() - before; // what actually arrived, so fee on transfer tokens are counted honestly
        if (received == 0) revert ZeroAmount();
        uint256 burned = (received * burnBps) / BPS;
        uint256 toReserve = received - burned;
        totalReceived += received;
        totalBurned += burned;
        if (burned != 0) _push(BURN, burned);
        if (toReserve != 0) _push(reserve, toReserve);
        emit Paid(msg.sender, ref, received, burned, toReserve);
        _entered = 1;
    }

    /// @notice Tokens sent here by mistake (not through pay) are forwarded to the reserve. Payments never wait here.
    function flush() external onlyOwner {
        uint256 bal = _balance();
        if (bal == 0) revert ZeroAmount();
        _push(reserve, bal);
    }

    function setReserve(address newReserve) external onlyOwner {
        if (newReserve == address(0)) revert ZeroAddress();
        emit ReserveChanged(reserve, newReserve);
        reserve = newReserve;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NotOwner();
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    function _balance() private view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, address(this)));
        if (!ok || data.length < 32) revert TransferFailed();
        return abi.decode(data, (uint256));
    }

    function _push(address to, uint256 amount) private {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
