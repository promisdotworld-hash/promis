// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PromisVesting
/// @notice Locks a token for one beneficiary and releases it over time: nothing before the cliff, then linearly until the end.
///         With a duration of zero it is a plain time lock: everything unlocks at the cliff.
/// @dev Design rules, each covered by tests:
///  - Nobody can take the locked tokens out early or cancel the schedule. There is no owner and no admin.
///  - Everything the contract ever receives of the token follows the same schedule, whoever sends it and whenever.
///  - Anyone may trigger a release. The tokens always go to the beneficiary.
///  - The beneficiary can hand the position to another wallet in two steps, and rescue other tokens sent by mistake.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisVesting {
    address public token;
    address public beneficiary;
    address public pendingBeneficiary;
    uint256 public start;
    uint256 public cliff; // seconds after start before anything unlocks
    uint256 public duration; // seconds after start until everything is unlocked (0 = everything at the cliff)
    uint256 public released;
    uint256 private _entered = 1;

    uint256 public constant MAX_SPAN = 10 * 365 days;
    uint256 public constant MAX_START_DELAY = 5 * 365 days;

    event Released(address indexed beneficiary, uint256 amount);
    event Recovered(address indexed token, address indexed to, uint256 amount);
    event BeneficiaryTransferStarted(address indexed from, address indexed to);
    event BeneficiaryTransferred(address indexed from, address indexed to);

    error NotBeneficiary();
    error ZeroAddress();
    error BadSchedule();
    error NothingToRelease();
    error ProtectedToken();
    error Reentrancy();
    error TransferFailed();

    /// @param start_ Unix time the schedule starts at. Zero means now.
    constructor(address token_, address beneficiary_, uint256 start_, uint256 cliff_, uint256 duration_) {
        if (token_ == address(0) || beneficiary_ == address(0) || token_.code.length == 0) revert ZeroAddress();
        if (start_ == 0) start_ = block.timestamp;
        if (start_ > block.timestamp + MAX_START_DELAY) revert BadSchedule();
        if (cliff_ > MAX_SPAN || duration_ > MAX_SPAN) revert BadSchedule();
        if (cliff_ == 0 && duration_ == 0) revert BadSchedule();
        if (duration_ != 0 && cliff_ > duration_) revert BadSchedule();
        token = token_;
        beneficiary = beneficiary_;
        start = start_;
        cliff = cliff_;
        duration = duration_;
        emit BeneficiaryTransferred(address(0), beneficiary_);
    }

    /// @notice The moment everything is unlocked.
    function end() public view returns (uint256) {
        return start + (duration == 0 ? cliff : duration);
    }

    /// @notice Tokens still held by the contract.
    function locked() public view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, address(this)));
        if (!ok || data.length < 32) revert TransferFailed();
        return abi.decode(data, (uint256));
    }

    /// @notice How much of everything received so far has unlocked at `timestamp`.
    function vestedAt(uint256 timestamp) public view returns (uint256) {
        uint256 total = locked() + released;
        if (timestamp < start + cliff) return 0;
        if (timestamp >= end()) return total;
        return (total * (timestamp - start)) / duration;
    }

    /// @notice What can be released right now.
    function releasable() public view returns (uint256) {
        return vestedAt(block.timestamp) - released;
    }

    /// @notice Send everything that has unlocked to the beneficiary. Anyone can call this.
    function release() external {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        uint256 amount = releasable();
        if (amount == 0) revert NothingToRelease();
        released += amount;
        _send(token, beneficiary, amount);
        emit Released(beneficiary, amount);
        _entered = 1;
    }

    /// @notice Rescue a different token that was sent here by mistake. The locked token can never be rescued.
    function recover(address other, address to, uint256 amount) external {
        if (msg.sender != beneficiary) revert NotBeneficiary();
        if (other == token) revert ProtectedToken();
        if (to == address(0)) revert ZeroAddress();
        _send(other, to, amount);
        emit Recovered(other, to, amount);
    }

    function transferBeneficiary(address next) external {
        if (msg.sender != beneficiary) revert NotBeneficiary();
        pendingBeneficiary = next;
        emit BeneficiaryTransferStarted(beneficiary, next);
    }

    function acceptBeneficiary() external {
        if (msg.sender != pendingBeneficiary) revert NotBeneficiary();
        emit BeneficiaryTransferred(beneficiary, msg.sender);
        beneficiary = msg.sender;
        pendingBeneficiary = address(0);
    }

    function _send(address asset, address to, uint256 amount) private {
        (bool ok, bytes memory data) = asset.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
