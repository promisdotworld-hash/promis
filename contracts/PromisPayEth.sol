// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PromisPayEth
/// @notice Takes payment in ETH and forwards all of it to the reserve wallet in the same transaction.
/// @dev Design rules, each covered by tests:
///  - Nothing stays in the contract. Every payment is forwarded in the same transaction, or the whole payment reverts.
///  - ETH can only arrive through pay: there is no receive or fallback, so a plain transfer is refused.
///  - The owner can only change where payments go.
///  - `ref` ties a payment to an account off chain. It has no effect on where funds go.
///  - The Paid event has the same shape as PromisPay's, with nothing burned.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisPayEth {
    address public owner;
    address public pendingOwner;
    address public reserve;
    uint256 public totalReceived;
    uint256 private _entered = 1;

    event Paid(address indexed payer, bytes32 indexed ref, uint256 received, uint256 burned, uint256 toReserve);
    event ReserveChanged(address indexed from, address indexed to);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error Reentrancy();
    error ZeroAmount();
    error ZeroAddress();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address reserve_, address owner_) {
        if (reserve_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        reserve = reserve_;
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice Pay the ETH sent with the call.
    function pay(bytes32 ref) external payable {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        if (msg.value == 0) revert ZeroAmount();
        totalReceived += msg.value;
        (bool ok, ) = reserve.call{value: msg.value}("");
        if (!ok) revert TransferFailed();
        emit Paid(msg.sender, ref, msg.value, 0, msg.value);
        _entered = 1;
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
}
