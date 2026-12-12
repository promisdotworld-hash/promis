import { COMPILER, type Authored } from "./studio";

/**
 * Launch blueprints: the contracts a token launch needs to be fair. A sale where nobody can snipe, a lock for liquidity,
 * and a token whose first minutes are guarded. Written ahead of time, taken through the same machine as every Studio contract. Tested, NOT audited.
 */
const E = (n: number | string) => (BigInt(Math.round(Number(n) * 1e6)) * 10n ** 12n).toString();
const HEAD = `// SPDX-License-Identifier: MIT\npragma solidity ${COMPILER};\n`;
const DAY = 86400;
const OWNABLE = `
    function transferOwnership(address next) external { if (msg.sender != owner) revert NotOwner(); pendingOwner = next; emit OwnershipTransferStarted(owner, next); }
    function acceptOwnership() external { if (msg.sender != pendingOwner) revert NotOwner(); emit OwnershipTransferred(owner, msg.sender); owner = msg.sender; pendingOwner = address(0); }`;
const TOKEN_IO = `
    function _balance(address t) private view returns (uint256) { (bool ok, bytes memory r) = t.staticcall(abi.encodeWithSelector(0x70a08231, address(this))); if (!ok || r.length < 32) revert TokenFailed(); return abi.decode(r, (uint256)); }
    function _pull(address t, address from, uint256 amount) private returns (uint256) { uint256 before = _balance(t); (bool ok, bytes memory r) = t.call(abi.encodeWithSelector(0x23b872dd, from, address(this), amount)); if (!ok || (r.length != 0 && !abi.decode(r, (bool)))) revert TokenFailed(); return _balance(t) - before; }
    function _push(address t, address to, uint256 amount) private { (bool ok, bytes memory r) = t.call(abi.encodeWithSelector(0xa9059cbb, to, amount)); if (!ok || (r.length != 0 && !abi.decode(r, (bool)))) revert TokenFailed(); }`;

const FAIR_LAUNCH = `${HEAD}
/// @title FairLaunch
/// @notice A token sale nobody can snipe. Everyone commits ETH during one window and everyone gets the same price: each wallet's share of the
///         sale tokens equals its share of the ETH raised. Being first gives no advantage, and a cap per wallet keeps whales from taking it all.
/// @dev The owner funds the sale with tokens, which opens it. If the minimum is not raised, contributors refund themselves and the owner takes the tokens back.
contract FairLaunch {
    address public owner;
    address public pendingOwner;
    address public token;
    uint256 public saleSupply;
    uint256 public softCap;
    uint256 public maxPerWallet;
    uint256 public duration;
    uint256 public endTime;
    uint256 public raised;
    bool public funded;
    bool public collected;
    bool public tokensReclaimed;
    mapping(address => uint256) public contributions;
    mapping(address => bool) public claimed;
    uint256 private _entered = 1;

    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 30 days;

    event Funded(uint256 amount, uint256 endTime);
    event Committed(address indexed from, uint256 amount);
    event Claimed(address indexed to, uint256 tokens);
    event Refunded(address indexed to, uint256 amount);
    event Collected(address indexed to, uint256 amount);
    event TokensReclaimed(address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner(); error ZeroAddress(); error ZeroAmount(); error BadCap(); error BadDuration(); error NotFunded(); error AlreadyFunded(); error WrongDeposit();
    error SaleEnded(); error SaleOpen(); error OverWalletCap(); error SoftCapMissed(); error SoftCapReached(); error NothingToClaim(); error AlreadyClaimed();
    error AlreadyCollected(); error Reentrancy(); error TransferFailed(); error TokenFailed();

    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }

    /// @param token_ The token being sold.
    /// @param saleSupply_ How many tokens are sold in total, in the token's smallest unit.
    /// @param softCap_ The minimum ETH, in wei, that must be raised for the sale to succeed.
    /// @param maxPerWallet_ The most ETH, in wei, one wallet may commit.
    /// @param duration_ How long the sale stays open, in seconds, counted from the moment it is funded.
    constructor(address token_, uint256 saleSupply_, uint256 softCap_, uint256 maxPerWallet_, uint256 duration_, address owner_) {
        if (owner_ == address(0) || token_ == address(0)) revert ZeroAddress();
        if (saleSupply_ == 0) revert ZeroAmount();
        if (softCap_ == 0 || maxPerWallet_ == 0) revert BadCap();
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        token = token_; saleSupply = saleSupply_; softCap = softCap_; maxPerWallet = maxPerWallet_; duration = duration_; owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice True once the sale has ended with at least the minimum raised.
    function successful() public view returns (bool) { return funded && block.timestamp >= endTime && raised >= softCap; }
    /// @notice Seconds left in the sale, zero before it opens and after it ends.
    function timeLeft() external view returns (uint256) { return !funded || block.timestamp >= endTime ? 0 : endTime - block.timestamp; }
    /// @notice The tokens a wallet would get if the sale ended now.
    function allocationOf(address who) public view returns (uint256) { return raised == 0 ? 0 : (saleSupply * contributions[who]) / raised; }

    /// @notice The owner deposits the sale tokens, which opens the sale. Approve the sale supply first.
    function fund() external guard {
        if (msg.sender != owner) revert NotOwner();
        if (funded) revert AlreadyFunded();
        if (_pull(token, msg.sender, saleSupply) != saleSupply) revert WrongDeposit();
        funded = true; endTime = block.timestamp + duration;
        emit Funded(saleSupply, endTime);
    }

    /// @notice Commit ETH to the sale. Everyone pays the same final price.
    function commit() external payable guard {
        if (!funded) revert NotFunded();
        if (block.timestamp >= endTime) revert SaleEnded();
        if (msg.value == 0) revert ZeroAmount();
        uint256 total = contributions[msg.sender] + msg.value;
        if (total > maxPerWallet) revert OverWalletCap();
        contributions[msg.sender] = total; raised += msg.value;
        emit Committed(msg.sender, msg.value);
    }

    /// @notice After a successful sale, take your tokens.
    function claim() external guard {
        if (!funded || block.timestamp < endTime) revert SaleOpen();
        if (raised < softCap) revert SoftCapMissed();
        if (claimed[msg.sender]) revert AlreadyClaimed();
        uint256 amount = allocationOf(msg.sender);
        if (amount == 0) revert NothingToClaim();
        claimed[msg.sender] = true;
        _push(token, msg.sender, amount);
        emit Claimed(msg.sender, amount);
    }

    /// @notice After a sale that missed its minimum, take your ETH back.
    function refund() external guard {
        if (!funded || block.timestamp < endTime) revert SaleOpen();
        if (raised >= softCap) revert SoftCapReached();
        uint256 amount = contributions[msg.sender];
        if (amount == 0) revert NothingToClaim();
        contributions[msg.sender] = 0;
        _send(msg.sender, amount);
        emit Refunded(msg.sender, amount);
    }

    /// @notice After a successful sale, the owner collects the ETH raised, once.
    function collect(address to) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (to == address(0)) revert ZeroAddress();
        if (!funded || block.timestamp < endTime) revert SaleOpen();
        if (raised < softCap) revert SoftCapMissed();
        if (collected) revert AlreadyCollected();
        collected = true;
        _send(to, raised);
        emit Collected(to, raised);
    }

    /// @notice After a sale that missed its minimum, the owner takes the sale tokens back, once.
    function reclaimTokens(address to) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (to == address(0)) revert ZeroAddress();
        if (!funded || block.timestamp < endTime) revert SaleOpen();
        if (raised >= softCap) revert SoftCapReached();
        if (tokensReclaimed) revert AlreadyCollected();
        tokensReclaimed = true;
        _push(token, to, saleSupply);
        emit TokensReclaimed(to, saleSupply);
    }
${OWNABLE}

    function _send(address to, uint256 amount) private { (bool ok, ) = to.call{value: amount}(""); if (!ok) revert TransferFailed(); }${TOKEN_IO}
}
`;

const TOKEN_LOCK = `${HEAD}
/// @title TokenLock
/// @notice Locks a token, usually liquidity pool tokens, until a date. Nobody, the owner included, can take anything out before it.
/// @dev The owner can make the lock longer, never shorter. After the unlock time the owner withdraws.
contract TokenLock {
    address public owner;
    address public pendingOwner;
    address public token;
    uint256 public unlockTime;
    uint256 private _entered = 1;

    uint256 public constant MIN_DURATION = 1 days;
    uint256 public constant MAX_DURATION = 3650 days;

    event Locked(address indexed from, uint256 amount);
    event Extended(uint256 unlockTime);
    event Withdrawn(address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner(); error ZeroAddress(); error ZeroAmount(); error BadDuration(); error StillLocked(); error NotLater(); error TooFar(); error Reentrancy(); error TokenFailed();

    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }

    /// @param token_ The token to lock.
    /// @param duration_ How long the lock lasts, in seconds, counted from deployment.
    constructor(address token_, uint256 duration_, address owner_) {
        if (owner_ == address(0) || token_ == address(0)) revert ZeroAddress();
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        token = token_; unlockTime = block.timestamp + duration_; owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice How many tokens the lock holds.
    function locked() external view returns (uint256) { return _balance(token); }
    /// @notice Seconds until the unlock time, zero afterwards.
    function timeLeft() external view returns (uint256) { return block.timestamp >= unlockTime ? 0 : unlockTime - block.timestamp; }

    /// @notice Put tokens into the lock. Anyone may add. Approve the amount first.
    function lock(uint256 amount) external guard {
        if (amount == 0) revert ZeroAmount();
        uint256 got = _pull(token, msg.sender, amount);
        if (got == 0) revert ZeroAmount();
        emit Locked(msg.sender, got);
    }

    /// @notice The owner makes the lock longer. It can never be made shorter.
    function extend(uint256 newUnlockTime) external {
        if (msg.sender != owner) revert NotOwner();
        if (newUnlockTime <= unlockTime) revert NotLater();
        if (newUnlockTime > block.timestamp + MAX_DURATION) revert TooFar();
        unlockTime = newUnlockTime;
        emit Extended(newUnlockTime);
    }

    /// @notice After the unlock time, the owner withdraws everything.
    function withdraw(address to) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (to == address(0)) revert ZeroAddress();
        if (block.timestamp < unlockTime) revert StillLocked();
        uint256 amount = _balance(token);
        if (amount == 0) revert ZeroAmount();
        _push(token, to, amount);
        emit Withdrawn(to, amount);
    }
${OWNABLE}
${TOKEN_IO}
}
`;

const GUARDED_TOKEN = `${HEAD}
/// @title GuardedToken
/// @notice A fixed supply token with a guarded launch. Until the owner opens trading only the owner can move tokens, so nobody can buy early.
///         For a set time after the launch no wallet may hold more than a small share of the supply, which stops bots from taking it all in the first block.
/// @dev After the guard time the token is a plain ERC20 forever: no limits, no fees, no minting, no blocklist. The limits can never be switched back on.
contract GuardedToken {
    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public owner;
    address public pendingOwner;
    address public pool;
    uint256 public maxWallet;
    uint256 public guardDuration;
    uint256 public launchTime;

    uint256 public constant MAX_GUARD = 1 days;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event PoolSet(address indexed pool);
    event Launched(uint256 time, uint256 guardEnds);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner(); error ZeroAddress(); error ZeroAmount(); error BadLimit(); error BadDuration(); error NotLaunched(); error AlreadyLaunched();
    error OverWalletLimit(); error InsufficientBalance(); error InsufficientAllowance();

    /// @param supply_ The whole supply, in the smallest unit (18 decimals). It is created once, for the owner.
    /// @param maxWalletBps_ The most one wallet may hold during the guard time, in basis points of the supply (100 is 1%). From 10 to 1000.
    /// @param guardDuration_ How long the wallet limit lasts after the launch, in seconds. At most one day.
    constructor(string memory name_, string memory symbol_, uint256 supply_, uint256 maxWalletBps_, uint256 guardDuration_, address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        if (supply_ == 0) revert ZeroAmount();
        if (maxWalletBps_ < 10 || maxWalletBps_ > 1000) revert BadLimit();
        if (guardDuration_ == 0 || guardDuration_ > MAX_GUARD) revert BadDuration();
        name = name_; symbol = symbol_; totalSupply = supply_; maxWallet = (supply_ * maxWalletBps_) / 10000; guardDuration = guardDuration_; owner = owner_;
        balanceOf[owner_] = supply_;
        emit Transfer(address(0), owner_, supply_);
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice True once trading is open.
    function launched() public view returns (bool) { return launchTime != 0; }
    /// @notice True while the wallet limit applies.
    function guarded() public view returns (bool) { return launchTime == 0 || block.timestamp < launchTime + guardDuration; }
    /// @notice Seconds of guard time left, zero before the launch and after the guard.
    function guardLeft() external view returns (uint256) { return launchTime == 0 || block.timestamp >= launchTime + guardDuration ? 0 : launchTime + guardDuration - block.timestamp; }

    /// @notice Before the launch, the owner names the liquidity pool so the wallet limit does not apply to it.
    function setPool(address pool_) external {
        if (msg.sender != owner) revert NotOwner();
        if (launchTime != 0) revert AlreadyLaunched();
        if (pool_ == address(0)) revert ZeroAddress();
        pool = pool_;
        emit PoolSet(pool_);
    }

    /// @notice The owner opens trading, once. The guard time starts now and cannot be restarted.
    function launch() external {
        if (msg.sender != owner) revert NotOwner();
        if (launchTime != 0) revert AlreadyLaunched();
        launchTime = block.timestamp;
        emit Launched(block.timestamp, block.timestamp + guardDuration);
    }

    function approve(address spender, uint256 value) external returns (bool) { allowance[msg.sender][spender] = value; emit Approval(msg.sender, spender, value); return true; }
    function transfer(address to, uint256 value) external returns (bool) { _move(msg.sender, to, value); return true; }
    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) { if (allowed < value) revert InsufficientAllowance(); allowance[from][msg.sender] = allowed - value; }
        _move(from, to, value);
        return true;
    }
${OWNABLE}

    function _move(address from, address to, uint256 value) private {
        if (to == address(0)) revert ZeroAddress();
        if (launchTime == 0 && from != owner) revert NotLaunched();
        uint256 bal = balanceOf[from];
        if (bal < value) revert InsufficientBalance();
        balanceOf[from] = bal - value;
        uint256 next = balanceOf[to] + value;
        if (guarded() && to != owner && to != pool && next > maxWallet) revert OverWalletLimit();
        balanceOf[to] = next;
        emit Transfer(from, to, value);
    }
}
`;

const POOL = `${HEAD}
/// @title Pool
/// @notice A liquidity pool for one token against ETH. Anyone can add liquidity and earn the 0.3% fee on every swap, anyone can swap, and
///         liquidity providers take their share out whenever they want. There is no owner and nothing can be changed after deployment.
/// @dev Constant product pricing (x * y = k). The pool tracks its own reserves, so tokens or ETH sent to it by mistake do not move the price.
contract Pool {
    address public token;
    uint256 public reserveEth;
    uint256 public reserveToken;
    uint256 public totalShares;
    mapping(address => uint256) public shares;
    mapping(address => uint256) public lockedUntil;
    uint256 private _entered = 1;

    uint256 public constant MAX_LOCK = 3650 days;
    uint256 public constant MINIMUM_SHARES = 1000;
    uint256 public constant FEE_BPS = 30;

    event LiquidityAdded(address indexed from, uint256 eth, uint256 tokens, uint256 shares);
    event LiquidityRemoved(address indexed to, uint256 eth, uint256 tokens, uint256 shares);
    event Swapped(address indexed by, bool ethIn, uint256 amountIn, uint256 amountOut);
    event LiquidityLocked(address indexed provider, uint256 until);

    error LiquidityIsLocked(); error NotLater(); error TooFar();
    error ZeroAddress(); error ZeroAmount(); error TooLittleLiquidity(); error TokenAmountTooLow(); error Slippage(); error NotEnoughShares(); error EmptyPool();
    error WrongDeposit(); error Reentrancy(); error TransferFailed(); error TokenFailed();

    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }

    /// @param token_ The token this pool trades against ETH.
    constructor(address token_) { if (token_ == address(0)) revert ZeroAddress(); token = token_; }

    /// @notice How many tokens a swap of this much ETH would give right now, after the fee.
    function quoteEthToToken(uint256 ethIn) public view returns (uint256) { return _out(ethIn, reserveEth, reserveToken); }
    /// @notice How much ETH a swap of this many tokens would give right now, after the fee.
    function quoteTokenToEth(uint256 tokenIn) public view returns (uint256) { return _out(tokenIn, reserveToken, reserveEth); }
    /// @notice The price of one whole token in wei (18 decimals), zero while the pool is empty.
    function price() external view returns (uint256) { return reserveToken == 0 ? 0 : (reserveEth * 1e18) / reserveToken; }

    /// @notice Add liquidity: send ETH and let the pool take the matching amount of tokens, up to maxTokens. Approve maxTokens first.
    ///         The first provider sets the price with the two amounts they choose.
    function addLiquidity(uint256 maxTokens, uint256 minShares) external payable guard returns (uint256 minted) {
        if (msg.value == 0 || maxTokens == 0) revert ZeroAmount();
        uint256 tokens;
        if (totalShares == 0) {
            tokens = maxTokens;
            uint256 root = _sqrt(msg.value * tokens);
            if (root <= MINIMUM_SHARES) revert TooLittleLiquidity();
            minted = root - MINIMUM_SHARES;
            totalShares = MINIMUM_SHARES; // locked forever, so the pool can never be emptied to zero and re-priced
        } else {
            tokens = (msg.value * reserveToken + reserveEth - 1) / reserveEth;
            if (tokens > maxTokens) revert TokenAmountTooLow();
            minted = (msg.value * totalShares) / reserveEth;
        }
        if (minted == 0 || minted < minShares) revert Slippage();
        if (_pull(token, msg.sender, tokens) != tokens) revert WrongDeposit();
        shares[msg.sender] += minted; totalShares += minted; reserveEth += msg.value; reserveToken += tokens;
        emit LiquidityAdded(msg.sender, msg.value, tokens, minted);
    }

    /// @notice Take liquidity out: burn shares and receive your part of both sides, fees included.
    function removeLiquidity(uint256 amount, uint256 minEth, uint256 minTokens) external guard returns (uint256 ethOut, uint256 tokensOut) {
        if (amount == 0) revert ZeroAmount();
        if (shares[msg.sender] < amount) revert NotEnoughShares();
        if (block.timestamp < lockedUntil[msg.sender]) revert LiquidityIsLocked();
        ethOut = (amount * reserveEth) / totalShares; tokensOut = (amount * reserveToken) / totalShares;
        if (ethOut < minEth || tokensOut < minTokens) revert Slippage();
        shares[msg.sender] -= amount; totalShares -= amount; reserveEth -= ethOut; reserveToken -= tokensOut;
        _push(token, msg.sender, tokensOut);
        _send(msg.sender, ethOut);
        emit LiquidityRemoved(msg.sender, ethOut, tokensOut, amount);
    }

    /// @notice Lock your own liquidity until a time. While locked you cannot take it out, and the lock can only be made longer.
    ///         Shares cannot be moved to another wallet, so a locked provider cannot get around the lock.
    function lockLiquidity(uint256 until) external {
        if (until <= block.timestamp || until <= lockedUntil[msg.sender]) revert NotLater();
        if (until > block.timestamp + MAX_LOCK) revert TooFar();
        lockedUntil[msg.sender] = until;
        emit LiquidityLocked(msg.sender, until);
    }

    /// @notice Buy tokens with ETH. Reverts if you would get fewer than minOut.
    function swapEthForToken(uint256 minOut) external payable guard returns (uint256 out) {
        if (msg.value == 0) revert ZeroAmount();
        out = _out(msg.value, reserveEth, reserveToken);
        if (out == 0 || out < minOut) revert Slippage();
        reserveEth += msg.value; reserveToken -= out;
        _push(token, msg.sender, out);
        emit Swapped(msg.sender, true, msg.value, out);
    }

    /// @notice Sell tokens for ETH. Approve the amount first. Reverts if you would get less than minOut.
    function swapTokenForEth(uint256 amount, uint256 minOut) external guard returns (uint256 out) {
        if (amount == 0) revert ZeroAmount();
        out = _out(amount, reserveToken, reserveEth);
        if (out == 0 || out < minOut) revert Slippage();
        if (_pull(token, msg.sender, amount) != amount) revert WrongDeposit();
        reserveToken += amount; reserveEth -= out;
        _send(msg.sender, out);
        emit Swapped(msg.sender, false, amount, out);
    }

    function _out(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) private pure returns (uint256) {
        if (reserveIn == 0 || reserveOut == 0) revert EmptyPool();
        uint256 withFee = amountIn * (10000 - FEE_BPS);
        return (withFee * reserveOut) / (reserveIn * 10000 + withFee);
    }
    function _sqrt(uint256 x) private pure returns (uint256 y) { if (x == 0) return 0; uint256 z = (x + 1) / 2; y = x; while (z < y) { y = z; z = (x / z + z) / 2; } }
    function _send(address to, uint256 amount) private { (bool ok, ) = to.call{value: amount}(""); if (!ok) revert TransferFailed(); }${TOKEN_IO}
}
`;

const T = (n: number | string) => E(n); // token amounts use 18 decimals too
export const LAUNCH_BLUEPRINTS: { id: string; title: string; pitch: string; authored: Authored }[] = [
  { id: "fairlaunch", title: "Fair launch", pitch: "A token sale nobody can snipe: one window, one price for everyone, a cap per wallet, refunds if the minimum is missed.", authored: {
    name: "FairLaunch", source: FAIR_LAUNCH,
    summary: "The owner deposits the tokens for sale, which opens the sale. People commit ETH until it closes, up to a cap per wallet. Everyone gets the same price: each wallet's share of the tokens equals its share of the ETH raised, so being first gives no advantage and bots cannot snipe. If the minimum was raised, buyers claim their tokens and the owner collects the ETH. If not, buyers take their ETH back and the owner takes the tokens back.",
    powers: ["The owner opens the sale by depositing the sale tokens.", "The owner collects the ETH, once, and only after a sale that raised the minimum.", "The owner takes the tokens back only after a sale that missed the minimum.", "The owner cannot change the price rule, the caps or the length of the sale, and cannot touch committed ETH while the sale is open."],
    risks: ["The final price is not known until the sale closes: the more ETH is committed, the fewer tokens each ETH buys.", "The cap is per wallet. One person with many wallets can commit more than the cap.", "Committed ETH cannot be taken back while the sale is open, and not at all if the sale succeeds.", "A successful sale says nothing about what the owner does with the ETH afterwards. Buyers trust the owner.", "Selling tokens to the public is regulated in many places. That is the creator's responsibility."],
    args: [{ name: "token_", label: "Token for sale", help: "The address of the token being sold.", kind: "token", sandbox: "$token" }, { name: "saleSupply_", label: "Tokens for sale", help: "The whole amount sold. You deposit exactly this to open the sale.", kind: "amount", decimals: 18, sandbox: T(1000000) }, { name: "softCap_", label: "Minimum to raise (ETH)", help: "If less is raised, everyone gets their ETH back.", kind: "amount", decimals: 18, sandbox: E(10) }, { name: "maxPerWallet_", label: "Most per wallet (ETH)", help: "Keeps one wallet from taking the whole sale.", kind: "amount", decimals: 18, sandbox: E(8) }, { name: "duration_", label: "Sale stays open for", help: "From 1 hour to 30 days, counted from the moment you deposit the tokens.", kind: "duration", sandbox: String(3 * DAY) }, { name: "owner_", label: "Owner", help: "Opens the sale and collects the ETH if it succeeds.", kind: "owner", sandbox: "$owner" }],
    reads: [{ fn: "raised", label: "Raised", format: "eth" }, { fn: "softCap", label: "Minimum", format: "eth" }, { fn: "maxPerWallet", label: "Most per wallet", format: "eth" }, { fn: "saleSupply", label: "Tokens for sale", format: "units:18" }, { fn: "endTime", label: "Closes", format: "date" }, { fn: "contributions", label: "Your commitment", format: "eth", args: ["$account"] }, { fn: "allocationOf", label: "Your tokens so far", format: "units:18", args: ["$account"] }, { fn: "successful", label: "Succeeded", format: "bool" }],
    actions: [{ fn: "commit", label: "Commit ETH", help: "Everyone pays the same final price. Your ETH comes back only if the minimum is missed." }, { fn: "claim", label: "Claim my tokens", help: "After a sale that raised the minimum." }, { fn: "refund", label: "Take my ETH back", help: "After a sale that missed the minimum." }],
    scenarios: [
      { name: "everyone gets the same price, whoever came first", steps: [{ from: "alice", call: "commit", value: E(1), expect: "revert", error: "NotFunded" }, { from: "owner", approve: "$token", amount: T(1000000) }, { from: "owner", call: "fund" }, { from: "owner", call: "fund", expect: "revert", error: "AlreadyFunded" }, { tokenBalance: "$token", equals: T(1000000) }, { from: "alice", call: "commit", value: E(6) }, { from: "bob", call: "commit", value: E(2) }, { warp: DAY }, { from: "stranger", call: "commit", value: E(2) }, { read: "raised", equals: E(10) }, { read: "allocationOf", args: ["$alice"], equals: T(600000) }, { read: "allocationOf", args: ["$stranger"], equals: T(200000) }, { from: "alice", call: "claim", expect: "revert", error: "SaleOpen" }, { warp: 3 * DAY }, { read: "successful", equals: "true" }, { from: "alice", call: "claim" }, { from: "alice", call: "claim", expect: "revert", error: "AlreadyClaimed" }, { from: "bob", call: "claim" }, { from: "stranger", call: "claim" }, { tokenBalance: "$token", equals: "0" }] },
      { name: "a wallet cannot commit more than the cap", steps: [{ from: "owner", approve: "$token", amount: T(1000000) }, { from: "owner", call: "fund" }, { from: "alice", call: "commit", value: E(9), expect: "revert", error: "OverWalletCap" }, { from: "alice", call: "commit", value: E(5) }, { from: "alice", call: "commit", value: E(4), expect: "revert", error: "OverWalletCap" }, { from: "alice", call: "commit", value: E(3) }, { read: "contributions", args: ["$alice"], equals: E(8) }, { from: "alice", call: "commit", value: "0", expect: "revert", error: "ZeroAmount" }] },
      { name: "a sale that misses the minimum gives everything back", steps: [{ from: "owner", approve: "$token", amount: T(1000000) }, { from: "owner", call: "fund" }, { from: "alice", call: "commit", value: E(4) }, { from: "bob", call: "commit", value: E(3) }, { from: "alice", call: "refund", expect: "revert", error: "SaleOpen" }, { warp: 3 * DAY }, { from: "bob", call: "commit", value: E(5), expect: "revert", error: "SaleEnded" }, { from: "alice", call: "claim", expect: "revert", error: "SoftCapMissed" }, { from: "owner", call: "collect", args: ["$owner"], expect: "revert", error: "SoftCapMissed" }, { from: "alice", call: "refund" }, { from: "alice", call: "refund", expect: "revert", error: "NothingToClaim" }, { from: "bob", call: "refund" }, { ethBalance: "$contract", equals: "0" }, { from: "owner", call: "reclaimTokens", args: ["$owner"] }, { tokenBalance: "$token", equals: "0" }, { from: "owner", call: "reclaimTokens", args: ["$owner"], expect: "revert", error: "AlreadyCollected" }] },
      { name: "only the owner collects, once, and only after success", steps: [{ from: "owner", approve: "$token", amount: T(1000000) }, { from: "owner", call: "fund" }, { from: "alice", call: "commit", value: E(8) }, { from: "bob", call: "commit", value: E(8) }, { from: "owner", call: "collect", args: ["$owner"], expect: "revert", error: "SaleOpen" }, { warp: 3 * DAY }, { from: "stranger", call: "collect", args: ["$stranger"], expect: "revert", error: "NotOwner" }, { from: "owner", call: "reclaimTokens", args: ["$owner"], expect: "revert", error: "SoftCapReached" }, { from: "alice", call: "refund", expect: "revert", error: "SoftCapReached" }, { from: "owner", call: "collect", args: ["$bob"] }, { ethBalance: "$contract", equals: "0" }, { from: "owner", call: "collect", args: ["$bob"], expect: "revert", error: "AlreadyCollected" }, { from: "alice", call: "claim" }, { tokenBalance: "$token", of: "$contract", equals: T(500000) }] },
      { name: "nobody but the owner opens the sale, and nothing is claimable by a stranger", steps: [{ from: "stranger", call: "fund", expect: "revert", error: "NotOwner" }, { from: "owner", approve: "$token", amount: T(1000000) }, { from: "owner", call: "fund" }, { from: "alice", call: "commit", value: E(8) }, { from: "bob", call: "commit", value: E(8) }, { warp: 3 * DAY }, { from: "stranger", call: "claim", expect: "revert", error: "NothingToClaim" }, { read: "timeLeft", equals: "0" }] },
    ] } },
  { id: "pool", title: "Liquidity pool", pitch: "A real pool for your token against ETH: anyone adds liquidity and earns the 0.3% swap fee, anyone swaps, no owner.", authored: {
    name: "Pool", source: POOL,
    summary: "A liquidity pool that trades one token against ETH with constant product pricing. Anyone can add liquidity by sending ETH together with the matching amount of tokens, and gets shares of the pool. Every swap pays a 0.3% fee that stays in the pool, so the shares grow in value. Providers burn shares to take out their part of both sides at any time. A provider can lock their own liquidity until a date, which is how a project shows its liquidity cannot be pulled. There is no owner, no admin function and nothing that can be changed.",
    powers: ["Nobody has special powers. There is no owner and no admin function.", "The first liquidity provider sets the starting price with the amounts they choose.", "A tiny first slice of shares is locked forever so the pool can never be emptied and re-priced.", "A provider can lock their own liquidity until a date. Nobody can lock or unlock someone else's."],
    risks: ["Liquidity providers can lose compared with simply holding when the price moves (impermanent loss).", "Large swaps move the price. Always set a minimum you accept, or bots can trade around you.", "The price here is only this pool's price. It can differ from other markets.", "Tokens that take a fee on transfer or change balances by themselves do not work with this pool.", "ETH or tokens sent to the pool without using its functions are lost.", "If the token itself is unsafe, the pool is unsafe."],
    args: [{ name: "token_", label: "Token", help: "The token this pool trades against ETH.", kind: "token", sandbox: "$token" }],
    reads: [{ fn: "reserveEth", label: "ETH in the pool", format: "eth" }, { fn: "reserveToken", label: "Tokens in the pool", format: "units:18" }, { fn: "price", label: "Price per token", format: "eth" }, { fn: "shares", label: "Your shares", format: "units:18", args: ["$account"] }, { fn: "totalShares", label: "All shares", format: "units:18" }, { fn: "lockedUntil", label: "Your liquidity is locked until", format: "date", args: ["$account"] }],
    actions: [{ fn: "swapEthForToken", label: "Buy with ETH", help: "Set the minimum you accept so the price cannot move against you." }, { fn: "swapTokenForEth", label: "Sell for ETH", help: "Set the minimum you accept.", approve: { tokenFn: "token", amountArg: "amount" } }, { fn: "addLiquidity", label: "Add liquidity", help: "Send ETH and the matching tokens. You earn the fee on every swap.", approve: { tokenFn: "token", amountArg: "maxTokens" } }, { fn: "removeLiquidity", label: "Remove liquidity", help: "Burn shares and take out your part of both sides." }],
    scenarios: [
      { name: "the first provider sets the price and swaps follow x times y", steps: [{ from: "alice", call: "swapEthForToken", args: ["0"], value: E(1), expect: "revert", error: "EmptyPool" }, { from: "owner", approve: "$token", amount: T(1000) }, { from: "owner", call: "addLiquidity", args: [T(1000), "0"], value: E(10) }, { read: "shares", args: ["$owner"], equals: "99999999999999999000" }, { read: "price", equals: E(0.01) }, { read: "quoteEthToToken", args: [E(1)], equals: "90661089388014913158" }, { from: "alice", call: "swapEthForToken", args: ["90661089388014913158"], value: E(1) }, { read: "reserveEth", equals: E(11) }, { read: "reserveToken", equals: "909338910611985086842" }, { tokenBalance: "$token", equals: "909338910611985086842" }, { ethBalance: "$contract", equals: E(11) }] },
      { name: "a swap that would give less than the minimum is refused", steps: [{ from: "owner", approve: "$token", amount: T(1000) }, { from: "owner", call: "addLiquidity", args: [T(1000), "0"], value: E(10) }, { from: "alice", call: "swapEthForToken", args: [T(95)], value: E(1), expect: "revert", error: "Slippage" }, { from: "alice", call: "swapEthForToken", args: ["0"], value: "0", expect: "revert", error: "ZeroAmount" }, { from: "bob", approve: "$token", amount: T(100) }, { from: "bob", call: "swapTokenForEth", args: [T(100), E(1)], expect: "revert", error: "Slippage" }, { from: "bob", call: "swapTokenForEth", args: [T(100), "0"] }, { read: "reserveToken", equals: T(1100) }] },
      { name: "a second provider joins at the pool's price and both take their part out", steps: [{ from: "owner", approve: "$token", amount: T(1000) }, { from: "owner", call: "addLiquidity", args: [T(1000), "0"], value: E(10) }, { from: "alice", approve: "$token", amount: T(500) }, { from: "alice", call: "addLiquidity", args: [T(499), "0"], value: E(5), expect: "revert", error: "TokenAmountTooLow" }, { from: "alice", call: "addLiquidity", args: [T(500), "0"], value: E(5) }, { read: "shares", args: ["$alice"], equals: T(50) }, { read: "reserveToken", equals: T(1500) }, { from: "alice", call: "removeLiquidity", args: [T(51), "0", "0"], expect: "revert", error: "NotEnoughShares" }, { from: "alice", call: "removeLiquidity", args: [T(50), E(6), "0"], expect: "revert", error: "Slippage" }, { from: "alice", call: "removeLiquidity", args: [T(50), "0", "0"] }, { read: "shares", args: ["$alice"], equals: "0" }, { read: "reserveEth", equals: E(10) }, { from: "owner", call: "removeLiquidity", args: ["99999999999999999000", "0", "0"] }, { read: "totalShares", equals: "1000" }] },
      { name: "fees stay in the pool and belong to the providers", steps: [{ from: "owner", approve: "$token", amount: T(1000) }, { from: "owner", call: "addLiquidity", args: [T(1000), "0"], value: E(10) }, { from: "alice", call: "swapEthForToken", args: ["0"], value: E(1) }, { from: "alice", approve: "$token", amount: "90661089388014913158" }, { from: "alice", call: "swapTokenForEth", args: ["90661089388014913158", "0"] }, { read: "reserveToken", equals: T(1000) }, { from: "stranger", call: "removeLiquidity", args: ["1", "0", "0"], expect: "revert", error: "NotEnoughShares" }, { from: "owner", call: "removeLiquidity", args: ["99999999999999999000", E(10), T(999)] }] },
      { name: "locked liquidity cannot leave before its date, and the lock only gets longer", steps: [{ from: "owner", approve: "$token", amount: T(1000) }, { from: "owner", call: "addLiquidity", args: [T(1000), "0"], value: E(10) }, { from: "owner", call: "lockLiquidity", args: ["1"], expect: "revert", error: "NotLater" }, { from: "owner", call: "lockLiquidity", args: ["$now+15552000"] }, { from: "owner", call: "removeLiquidity", args: [T(10), "0", "0"], expect: "revert", error: "LiquidityIsLocked" }, { from: "owner", call: "lockLiquidity", args: ["$now+86400"], expect: "revert", error: "NotLater" }, { from: "alice", call: "swapEthForToken", args: ["0"], value: E(1) }, { warp: 179 * DAY }, { from: "owner", call: "removeLiquidity", args: [T(10), "0", "0"], expect: "revert", error: "LiquidityIsLocked" }, { warp: 2 * DAY }, { from: "owner", call: "removeLiquidity", args: [T(10), "0", "0"] }] },
      { name: "empty and dust amounts are refused", steps: [{ from: "owner", call: "addLiquidity", args: ["0", "0"], value: E(1), expect: "revert", error: "ZeroAmount" }, { from: "owner", approve: "$token", amount: "1000" }, { from: "owner", call: "addLiquidity", args: ["1000", "0"], value: "1000", expect: "revert", error: "TooLittleLiquidity" }, { from: "owner", call: "removeLiquidity", args: ["0", "0", "0"], expect: "revert", error: "ZeroAmount" }] },
    ] } },
  { id: "tokenlock", title: "Liquidity lock", pitch: "Lock liquidity pool tokens, or any token, until a date. Nobody can take them out early, not even you.", authored: {
    name: "TokenLock", source: TOKEN_LOCK,
    summary: "Holds a token, usually the liquidity pool tokens of a launch, until an unlock time fixed at deployment. Anyone can add tokens. Nobody can take anything out before the unlock time. The owner can make the lock longer, never shorter, and withdraws everything once it has passed.",
    powers: ["The owner withdraws everything, but only after the unlock time.", "The owner can move the unlock time later.", "The owner cannot move the unlock time earlier and cannot withdraw before it."],
    risks: ["When the lock ends, the owner can withdraw everything. A lock shows commitment until that date, not after it.", "Tokens sent to the lock cannot come back before the unlock time for any reason, including mistakes.", "Tokens that take a fee on transfer arrive as less than was sent."],
    args: [{ name: "token_", label: "Token to lock", help: "For locked liquidity this is the pool's LP token.", kind: "token", sandbox: "$token" }, { name: "duration_", label: "Locked for", help: "From 1 day to 10 years, counted from deployment.", kind: "duration", sandbox: String(180 * DAY) }, { name: "owner_", label: "Owner", help: "Withdraws after the unlock time.", kind: "owner", sandbox: "$owner" }],
    reads: [{ fn: "locked", label: "Locked", format: "units:18" }, { fn: "unlockTime", label: "Unlocks", format: "date" }, { fn: "timeLeft", label: "Time left", format: "duration" }],
    actions: [{ fn: "lock", label: "Add to the lock", help: "Tokens added cannot come back before the unlock time.", approve: { tokenFn: "token", amountArg: "amount" } }],
    scenarios: [
      { name: "locked tokens cannot leave before the unlock time", steps: [{ from: "owner", approve: "$token", amount: T(5000) }, { from: "owner", call: "lock", args: [T(5000)] }, { read: "locked", equals: T(5000) }, { from: "owner", call: "withdraw", args: ["$owner"], expect: "revert", error: "StillLocked" }, { warp: 179 * DAY }, { from: "owner", call: "withdraw", args: ["$owner"], expect: "revert", error: "StillLocked" }, { warp: 2 * DAY }, { from: "owner", call: "withdraw", args: ["$bob"] }, { read: "locked", equals: "0" }] },
      { name: "the lock can be made longer, never shorter", steps: [{ from: "owner", approve: "$token", amount: T(100) }, { from: "owner", call: "lock", args: [T(100)] }, { from: "owner", call: "extend", args: ["1"], expect: "revert", error: "NotLater" }, { from: "stranger", call: "extend", args: ["$now+31536000"], expect: "revert", error: "NotOwner" }, { from: "owner", call: "extend", args: ["$now+31536000"] }, { warp: 200 * DAY }, { from: "owner", call: "withdraw", args: ["$owner"], expect: "revert", error: "StillLocked" }, { warp: 170 * DAY }, { from: "owner", call: "withdraw", args: ["$owner"] }] },
      { name: "anyone can add, only the owner withdraws", steps: [{ from: "alice", approve: "$token", amount: T(10) }, { from: "alice", call: "lock", args: [T(10)] }, { from: "bob", approve: "$token", amount: T(5) }, { from: "bob", call: "lock", args: [T(5)] }, { read: "locked", equals: T(15) }, { warp: 181 * DAY }, { from: "alice", call: "withdraw", args: ["$alice"], expect: "revert", error: "NotOwner" }, { from: "stranger", call: "withdraw", args: ["$stranger"], expect: "revert", error: "NotOwner" }, { from: "owner", call: "withdraw", args: ["$owner"] }, { tokenBalance: "$token", equals: "0" }] },
      { name: "empty amounts and an empty lock are refused", steps: [{ from: "alice", call: "lock", args: ["0"], expect: "revert", error: "ZeroAmount" }, { warp: 181 * DAY }, { from: "owner", call: "withdraw", args: ["$owner"], expect: "revert", error: "ZeroAmount" }, { read: "timeLeft", equals: "0" }] },
    ] } },
  { id: "guardedtoken", title: "Guarded token", pitch: "A fixed supply token with a launch that bots cannot snipe: no trading before you open it, and a wallet limit for the first minutes.", authored: {
    name: "GuardedToken", source: GUARDED_TOKEN,
    summary: "A plain fixed supply token with a guarded launch. The whole supply goes to the owner. Until the owner opens trading, only the owner can move tokens, so the owner can set up liquidity and nobody can buy early. For a set time after the launch, no wallet except the owner and the named pool may hold more than a small share of the supply. After that the token is an ordinary token forever, with no limits, no fees, no minting and no blocklist.",
    powers: ["Before the launch, only the owner can move tokens, and the owner names the liquidity pool.", "The owner opens trading, once.", "The owner cannot mint, cannot take fees, cannot block wallets, and cannot switch the limits back on or make the guard time longer."],
    risks: ["The owner holds the whole supply at the start and decides how it is distributed.", "The wallet limit is per wallet. Someone with many wallets can hold more in total.", "During the guard time a transfer that would put a wallet over the limit fails, which can surprise buyers.", "If the owner never opens trading, tokens the owner has handed out cannot be moved."],
    args: [{ name: "name_", label: "Token name", help: "", kind: "text", sandbox: "Guarded" }, { name: "symbol_", label: "Symbol", help: "", kind: "text", sandbox: "GRD" }, { name: "supply_", label: "Total supply", help: "Created once. There is no minting afterwards.", kind: "amount", decimals: 18, sandbox: T(1000000) }, { name: "maxWalletBps_", label: "Wallet limit (basis points)", help: "The most one wallet may hold during the guard time. 100 is 1% of the supply. From 10 to 1000.", kind: "number", sandbox: "200" }, { name: "guardDuration_", label: "Guard time", help: "How long the wallet limit lasts after the launch. At most one day.", kind: "duration", sandbox: "1800" }, { name: "owner_", label: "Owner", help: "Receives the supply and opens trading.", kind: "owner", sandbox: "$owner" }],
    reads: [{ fn: "totalSupply", label: "Supply", format: "units:18" }, { fn: "balanceOf", label: "Your balance", format: "units:18", args: ["$account"] }, { fn: "launched", label: "Trading open", format: "bool" }, { fn: "guarded", label: "Wallet limit active", format: "bool" }, { fn: "maxWallet", label: "Wallet limit", format: "units:18" }, { fn: "guardLeft", label: "Guard time left", format: "duration" }],
    actions: [{ fn: "transfer", label: "Send tokens", help: "During the guard time the receiving wallet cannot go over the wallet limit." }],
    scenarios: [
      { name: "nobody but the owner moves tokens before the launch", steps: [{ read: "balanceOf", args: ["$owner"], equals: T(1000000) }, { from: "owner", call: "transfer", args: ["$alice", T(1000)] }, { from: "alice", call: "transfer", args: ["$bob", T(1)], expect: "revert", error: "NotLaunched" }, { from: "alice", call: "approve", args: ["$bob", T(1000)] }, { from: "bob", call: "transferFrom", args: ["$alice", "$bob", T(1)], expect: "revert", error: "NotLaunched" }, { from: "stranger", call: "launch", expect: "revert", error: "NotOwner" }, { from: "owner", call: "launch" }, { from: "owner", call: "launch", expect: "revert", error: "AlreadyLaunched" }, { from: "alice", call: "transfer", args: ["$bob", T(1)] }, { read: "balanceOf", args: ["$bob"], equals: T(1) }] },
      { name: "during the guard time no wallet goes over the limit", steps: [{ read: "maxWallet", equals: T(20000) }, { from: "owner", call: "launch" }, { from: "owner", call: "transfer", args: ["$alice", T(20001)], expect: "revert", error: "OverWalletLimit" }, { from: "owner", call: "transfer", args: ["$alice", T(20000)] }, { from: "owner", call: "transfer", args: ["$alice", T(1)], expect: "revert", error: "OverWalletLimit" }, { from: "owner", call: "transfer", args: ["$bob", T(15000)] }, { from: "bob", call: "transfer", args: ["$alice", T(1)], expect: "revert", error: "OverWalletLimit" }, { read: "guarded", equals: "true" }] },
      { name: "after the guard time it is a plain token forever", steps: [{ from: "owner", call: "launch" }, { warp: 1801 }, { read: "guarded", equals: "false" }, { read: "guardLeft", equals: "0" }, { from: "owner", call: "transfer", args: ["$alice", T(500000)] }, { from: "alice", call: "transfer", args: ["$bob", T(400000)] }, { read: "balanceOf", args: ["$bob"], equals: T(400000) }, { read: "totalSupply", equals: T(1000000) }] },
      { name: "the pool is exempt from the limit, and can only be named before the launch", steps: [{ from: "stranger", call: "setPool", args: ["$stranger"], expect: "revert", error: "NotOwner" }, { from: "owner", call: "setPool", args: ["$bob"] }, { from: "owner", call: "transfer", args: ["$bob", T(500000)] }, { from: "owner", call: "launch" }, { from: "owner", call: "setPool", args: ["$alice"], expect: "revert", error: "AlreadyLaunched" }, { from: "bob", call: "transfer", args: ["$alice", T(20000)] }, { from: "bob", call: "transfer", args: ["$alice", T(1)], expect: "revert", error: "OverWalletLimit" }, { from: "alice", call: "transfer", args: ["$bob", T(20000)] }, { read: "balanceOf", args: ["$bob"], equals: T(500000) }] },
      { name: "allowances and balances are enforced", steps: [{ from: "owner", call: "launch" }, { from: "owner", call: "transfer", args: ["$alice", T(100)] }, { from: "alice", call: "transfer", args: ["$bob", T(101)], expect: "revert", error: "InsufficientBalance" }, { from: "bob", call: "transferFrom", args: ["$alice", "$bob", T(10)], expect: "revert", error: "InsufficientAllowance" }, { from: "alice", call: "approve", args: ["$bob", T(10)] }, { from: "bob", call: "transferFrom", args: ["$alice", "$bob", T(10)] }, { from: "bob", call: "transferFrom", args: ["$alice", "$bob", T(1)], expect: "revert", error: "InsufficientAllowance" }, { read: "balanceOf", args: ["$alice"], equals: T(90) }] },
    ] } },
];
