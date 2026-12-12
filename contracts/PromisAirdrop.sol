// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PromisAirdrop
/// @notice Hands out a token to a fixed list of wallets. The list is committed as a Merkle root, and each wallet claims its own amount once.
/// @dev Design rules, each covered by tests:
///  - The list (root), the token and the deadline are fixed at deployment. Nobody can add, remove or change an entry.
///  - Anyone may submit a claim for a listed wallet. The tokens always go to that wallet.
///  - Until the deadline the owner cannot take anything out. After it, the owner can sweep what was not claimed.
///  - Leaves are hashed twice (the OpenZeppelin standard tree), so an inner node can never pass as a leaf.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisAirdrop {
    address public owner;
    address public pendingOwner;
    address public token;
    bytes32 public merkleRoot;
    uint256 public deadline; // last second a claim is accepted
    uint256 public totalClaimed;
    uint256 public claimCount;
    mapping(address => bool) public claimed;

    uint256 public constant MIN_WINDOW = 1 days;
    uint256 public constant MAX_WINDOW = 730 days;

    event Claimed(address indexed account, uint256 amount);
    event Swept(address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error ZeroAddress();
    error BadRoot();
    error BadDeadline();
    error Ended();
    error NotEnded();
    error AlreadyClaimed();
    error NotInList();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address token_, bytes32 merkleRoot_, uint256 deadline_, address owner_) {
        if (token_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        if (token_.code.length == 0) revert ZeroAddress();
        if (merkleRoot_ == bytes32(0)) revert BadRoot();
        if (deadline_ < block.timestamp + MIN_WINDOW || deadline_ > block.timestamp + MAX_WINDOW) revert BadDeadline();
        token = token_;
        merkleRoot = merkleRoot_;
        deadline = deadline_;
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice Would this claim be accepted right now (ignoring whether the contract holds enough tokens)?
    function canClaim(address account, uint256 amount, bytes32[] calldata proof) external view returns (bool) {
        return block.timestamp <= deadline && !claimed[account] && _verify(account, amount, proof);
    }

    /// @notice Claim `amount` for `account`. Works once per listed wallet, until the deadline.
    function claim(address account, uint256 amount, bytes32[] calldata proof) external {
        if (block.timestamp > deadline) revert Ended();
        if (claimed[account]) revert AlreadyClaimed();
        if (!_verify(account, amount, proof)) revert NotInList();
        claimed[account] = true;
        totalClaimed += amount;
        claimCount += 1;
        _send(account, amount);
        emit Claimed(account, amount);
    }

    /// @notice After the deadline, the owner takes back what nobody claimed.
    function sweep(address to) external onlyOwner {
        if (block.timestamp <= deadline) revert NotEnded();
        if (to == address(0)) revert ZeroAddress();
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, address(this)));
        if (!ok || data.length < 32) revert TransferFailed();
        uint256 amount = abi.decode(data, (uint256));
        _send(to, amount);
        emit Swept(to, amount);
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

    function _verify(address account, uint256 amount, bytes32[] calldata proof) private view returns (bool) {
        bytes32 node = keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
        for (uint256 i = 0; i < proof.length; ++i) {
            bytes32 p = proof[i];
            node = node <= p ? keccak256(abi.encodePacked(node, p)) : keccak256(abi.encodePacked(p, node));
        }
        return node == merkleRoot;
    }

    function _send(address to, uint256 amount) private {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
