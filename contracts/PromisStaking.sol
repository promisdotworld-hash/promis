// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PromisStaking
/// @notice Stake one token, earn another (or the same) at a fixed rate over a funded period.
/// @dev Design rules, each covered by tests:
///  - The owner can never move staked funds. There is no pause and no upgrade path.
///  - Rewards are pulled from the owner up front, so every promised reward is already in the contract.
///  - Amounts are measured by balance change, so tokens that take a fee on transfer stay solvent.
///  - Rewards that accrue while nobody is staked are not lost: the owner can sweep exactly that remainder.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisStaking {
    address public owner;
    address public pendingOwner;
    address public stakingToken;
    address public rewardsToken;

    uint256 public periodFinish;
    uint256 public rewardRate; // reward tokens per second
    uint256 public lastUpdateTime;
    uint256 public rewardPerTokenStored; // scaled by 1e18
    uint256 public totalStaked;

    uint256 public totalFunded; // every reward token ever pulled in
    uint256 public totalAccrued; // rewards assigned to stakers so far
    uint256 public totalPaid; // rewards claimed
    uint256 public totalSwept; // undistributed rewards returned to the owner

    mapping(address => uint256) public balanceOf;
    mapping(address => uint256) public userRewardPerTokenPaid;
    mapping(address => uint256) public rewards;

    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 5 * 365 days;
    uint256 private _entered = 1;

    event Staked(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event RewardPaid(address indexed user, uint256 amount);
    event RewardFunded(uint256 amount, uint256 duration, uint256 rewardRate, uint256 periodFinish);
    event Swept(address indexed to, uint256 amount);
    event Recovered(address indexed token, address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error Reentrancy();
    error ZeroAmount();
    error ZeroAddress();
    error BadDuration();
    error RateTooLow();
    error InsufficientBalance();
    error ProtectedToken();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        _;
        _entered = 1;
    }

    modifier updateReward(address account) {
        uint256 applicable = lastTimeRewardApplicable();
        if (totalStaked != 0) {
            uint256 accrued = (applicable - lastUpdateTime) * rewardRate;
            rewardPerTokenStored += (accrued * 1e18) / totalStaked;
            totalAccrued += accrued;
        }
        lastUpdateTime = applicable;
        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
        _;
    }

    constructor(address stakingToken_, address rewardsToken_, address owner_) {
        if (stakingToken_ == address(0) || rewardsToken_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        stakingToken = stakingToken_;
        rewardsToken = rewardsToken_;
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    // ---------- views ----------

    function lastTimeRewardApplicable() public view returns (uint256) {
        return block.timestamp < periodFinish ? block.timestamp : periodFinish;
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalStaked == 0) return rewardPerTokenStored;
        return rewardPerTokenStored + ((lastTimeRewardApplicable() - lastUpdateTime) * rewardRate * 1e18) / totalStaked;
    }

    function earned(address account) public view returns (uint256) {
        return (balanceOf[account] * (rewardPerToken() - userRewardPerTokenPaid[account])) / 1e18 + rewards[account];
    }

    /// @notice Rewards funded but never assigned to anyone (idle time with no stakers, rounding dust), minus what is still scheduled.
    function sweepable() public view returns (uint256) {
        uint256 accrued = totalAccrued;
        if (totalStaked != 0) accrued += (lastTimeRewardApplicable() - lastUpdateTime) * rewardRate;
        uint256 scheduled = block.timestamp < periodFinish ? (periodFinish - block.timestamp) * rewardRate : 0;
        uint256 committed = accrued + totalSwept + scheduled;
        return totalFunded > committed ? totalFunded - committed : 0;
    }

    // ---------- staking ----------

    function stake(uint256 amount) external nonReentrant updateReward(msg.sender) {
        if (amount == 0) revert ZeroAmount();
        uint256 received = _pull(stakingToken, msg.sender, amount);
        if (received == 0) revert ZeroAmount();
        balanceOf[msg.sender] += received;
        totalStaked += received;
        emit Staked(msg.sender, received);
    }

    function withdraw(uint256 amount) public nonReentrant updateReward(msg.sender) {
        _withdraw(amount);
    }

    function claim() public nonReentrant updateReward(msg.sender) {
        _claim();
    }

    /// @notice Withdraw everything and claim in one transaction.
    function exit() external nonReentrant updateReward(msg.sender) {
        _withdraw(balanceOf[msg.sender]);
        _claim();
    }

    function _withdraw(uint256 amount) private {
        if (amount == 0) revert ZeroAmount();
        if (amount > balanceOf[msg.sender]) revert InsufficientBalance();
        balanceOf[msg.sender] -= amount;
        totalStaked -= amount;
        _push(stakingToken, msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function _claim() private {
        uint256 reward = rewards[msg.sender];
        if (reward == 0) return;
        rewards[msg.sender] = 0;
        totalPaid += reward;
        _push(rewardsToken, msg.sender, reward);
        emit RewardPaid(msg.sender, reward);
    }

    // ---------- owner ----------

    /// @notice Pull `amount` reward tokens from the owner and distribute them over `duration` seconds from now.
    ///         Any rewards still scheduled from a running period are rolled into the new one.
    function fund(uint256 amount, uint256 duration) external onlyOwner nonReentrant updateReward(address(0)) {
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert BadDuration();
        uint256 received = _pull(rewardsToken, msg.sender, amount);
        if (received == 0) revert ZeroAmount();
        uint256 leftover = block.timestamp < periodFinish ? (periodFinish - block.timestamp) * rewardRate : 0;
        uint256 rate = (received + leftover) / duration;
        if (rate == 0) revert RateTooLow();
        totalFunded += received;
        rewardRate = rate;
        lastUpdateTime = block.timestamp;
        periodFinish = block.timestamp + duration;
        emit RewardFunded(received, duration, rate, periodFinish);
    }

    /// @notice Return rewards that were funded but could not be distributed. Never touches stakes or earned rewards.
    function sweep(address to) external onlyOwner nonReentrant updateReward(address(0)) {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = sweepable();
        if (amount == 0) revert ZeroAmount();
        totalSwept += amount;
        _push(rewardsToken, to, amount);
        emit Swept(to, amount);
    }

    /// @notice Rescue a token sent here by mistake. The staking and rewards tokens can never be recovered this way.
    function recover(address token, address to, uint256 amount) external onlyOwner nonReentrant {
        if (token == stakingToken || token == rewardsToken) revert ProtectedToken();
        if (to == address(0)) revert ZeroAddress();
        _push(token, to, amount);
        emit Recovered(token, to, amount);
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

    // ---------- token plumbing ----------

    function _balance(address token) private view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, address(this)));
        if (!ok || data.length < 32) revert TransferFailed();
        return abi.decode(data, (uint256));
    }

    /// @dev Returns what actually arrived, which may be less than `amount` for fee on transfer tokens.
    function _pull(address token, address from, uint256 amount) private returns (uint256) {
        uint256 before = _balance(token);
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, from, address(this), amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool))) || token.code.length == 0) revert TransferFailed();
        return _balance(token) - before;
    }

    function _push(address token, address to, uint256 amount) private {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool))) || token.code.length == 0) revert TransferFailed();
    }
}
