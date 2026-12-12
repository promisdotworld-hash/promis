import { keccak256, toHex } from "viem";
import { COMPILER, type Authored } from "./studio";
import { LAUNCH_BLUEPRINTS } from "./blueprints-launch";

/**
 * Blueprints: contracts written by Promis ahead of time and taken through exactly the same machine as a Studio contract (rules, compiler,
 * scenarios on a private chain) in the test suite. A creator picks one and gets it at once, with no model call. They are tested, NOT audited.
 */
export interface Blueprint { id: string; title: string; pitch: string; authored: Authored }
const E = (n: number | string) => (BigInt(Math.round(Number(n) * 1e6)) * 10n ** 12n).toString(); // ETH as wei text
const HEAD = `// SPDX-License-Identifier: MIT\npragma solidity ${COMPILER};\n`;

const CROWDFUND = `${HEAD}
/// @title Crowdfund
/// @notice People contribute ETH toward a goal before a deadline. If the goal is reached the owner collects it. If not, everyone takes their money back.
/// @dev The owner has exactly one power: to collect the funds after a successful campaign. Nobody can change the goal or the deadline.
contract Crowdfund {
    address public owner;
    address public pendingOwner;
    uint256 public goal;
    uint256 public deadline;
    uint256 public raised;
    bool public collected;
    mapping(address => uint256) public contributions;
    uint256 private _entered = 1;

    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 180 days;

    event Contributed(address indexed from, uint256 amount);
    event Refunded(address indexed to, uint256 amount);
    event Collected(address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner(); error ZeroAddress(); error ZeroAmount(); error BadGoal(); error BadDuration(); error Ended(); error NotEnded();
    error GoalNotReached(); error GoalReached(); error AlreadyCollected(); error NothingToRefund(); error Reentrancy(); error TransferFailed();

    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }

    /// @param goal_ The amount of ETH, in wei, that makes the campaign a success.
    /// @param duration_ How long the campaign runs, in seconds, counted from deployment.
    constructor(uint256 goal_, uint256 duration_, address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        if (goal_ == 0) revert BadGoal();
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        goal = goal_; deadline = block.timestamp + duration_; owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    /// @notice True once the goal has been reached.
    function successful() public view returns (bool) { return raised >= goal; }
    /// @notice Seconds left until the deadline, zero afterwards.
    function timeLeft() external view returns (uint256) { return block.timestamp >= deadline ? 0 : deadline - block.timestamp; }

    /// @notice Contribute ETH. Only possible before the deadline.
    function contribute() external payable guard {
        if (block.timestamp >= deadline) revert Ended();
        if (msg.value == 0) revert ZeroAmount();
        contributions[msg.sender] += msg.value; raised += msg.value;
        emit Contributed(msg.sender, msg.value);
    }

    /// @notice After a failed campaign, take your whole contribution back.
    function refund() external guard {
        if (block.timestamp < deadline) revert NotEnded();
        if (successful()) revert GoalReached();
        uint256 amount = contributions[msg.sender];
        if (amount == 0) revert NothingToRefund();
        contributions[msg.sender] = 0;
        _send(msg.sender, amount);
        emit Refunded(msg.sender, amount);
    }

    /// @notice After a successful campaign has ended, the owner collects everything, once.
    function collect(address to) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (to == address(0)) revert ZeroAddress();
        if (block.timestamp < deadline) revert NotEnded();
        if (!successful()) revert GoalNotReached();
        if (collected) revert AlreadyCollected();
        collected = true;
        uint256 amount = address(this).balance;
        _send(to, amount);
        emit Collected(to, amount);
    }

    function transferOwnership(address next) external { if (msg.sender != owner) revert NotOwner(); pendingOwner = next; emit OwnershipTransferStarted(owner, next); }
    function acceptOwnership() external { if (msg.sender != pendingOwner) revert NotOwner(); emit OwnershipTransferred(owner, msg.sender); owner = msg.sender; pendingOwner = address(0); }

    function _send(address to, uint256 amount) private { (bool ok, ) = to.call{value: amount}(""); if (!ok) revert TransferFailed(); }
}
`;

const SPLITTER = `${HEAD}
/// @title FeeSplitter
/// @notice ETH sent to this contract is shared between up to three wallets in fixed proportions. Each wallet withdraws its own share.
/// @dev There is no owner and nothing can be changed after deployment. Shares are in basis points and must add up to 10000.
contract FeeSplitter {
    address public payeeA; address public payeeB; address public payeeC;
    uint256 public shareA; uint256 public shareB; uint256 public shareC;
    uint256 public totalReleased;
    mapping(address => uint256) public released;
    uint256 private _entered = 1;
    uint256 public constant TOTAL = 10000;

    event Received(address indexed from, uint256 amount);
    event Released(address indexed to, uint256 amount);

    error ZeroAddress(); error BadShares(); error DuplicatePayee(); error NotPayee(); error NothingDue(); error Reentrancy(); error TransferFailed();

    /// @param payeeC_ May be the zero address when there are only two payees, and then shareC_ must be 0.
    constructor(address payeeA_, uint256 shareA_, address payeeB_, uint256 shareB_, address payeeC_, uint256 shareC_) {
        if (payeeA_ == address(0) || payeeB_ == address(0)) revert ZeroAddress();
        if (shareA_ == 0 || shareB_ == 0 || shareA_ + shareB_ + shareC_ != TOTAL) revert BadShares();
        if ((payeeC_ == address(0)) != (shareC_ == 0)) revert BadShares();
        if (payeeA_ == payeeB_ || payeeA_ == payeeC_ || payeeB_ == payeeC_) revert DuplicatePayee();
        payeeA = payeeA_; shareA = shareA_; payeeB = payeeB_; shareB = shareB_; payeeC = payeeC_; shareC = shareC_;
    }

    receive() external payable { emit Received(msg.sender, msg.value); }

    /// @notice Everything this contract has ever received.
    function totalReceived() public view returns (uint256) { return address(this).balance + totalReleased; }
    /// @notice The share of an account in basis points, zero for anyone who is not a payee.
    function shareOf(address account) public view returns (uint256) {
        if (account == address(0)) return 0;
        return account == payeeA ? shareA : account == payeeB ? shareB : account == payeeC ? shareC : 0;
    }
    /// @notice What an account can withdraw right now.
    function releasable(address account) public view returns (uint256) { return (totalReceived() * shareOf(account)) / TOTAL - released[account]; }

    /// @notice Send a payee what it is owed. Anyone may trigger it; the ETH always goes to the payee.
    function release(address account) external {
        if (_entered != 1) revert Reentrancy();
        _entered = 2;
        if (shareOf(account) == 0) revert NotPayee();
        uint256 amount = releasable(account);
        if (amount == 0) revert NothingDue();
        released[account] += amount; totalReleased += amount;
        (bool ok, ) = account.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Released(account, amount);
        _entered = 1;
    }
}
`;

const RAFFLE = `${HEAD}
/// @title Raffle
/// @notice People buy tickets with ETH. After sales close the owner reveals a secret that was fixed before the first ticket was sold, and one ticket wins the pot.
/// @dev The draw mixes the owner's committed secret with data from every purchase. If the owner never reveals, every buyer gets a full refund.
contract Raffle {
    address public owner;
    address public pendingOwner;
    bytes32 public commitment; // keccak256 of the owner's secret phrase, fixed at deployment
    uint256 public ticketPrice;
    uint256 public salesEnd;
    uint256 public feeBps; // the owner's cut of the pot
    bytes32 public entropy; // changes with every purchase
    address[] private _tickets;
    mapping(address => uint256) public ticketsOf;
    mapping(address => uint256) public paidBy;
    bool public drawn;
    address public winner;
    uint256 public prize;
    uint256 public fee;
    bool public prizeClaimed;
    bool public feeClaimed;
    uint256 private _entered = 1;

    uint256 public constant MAX_TICKETS = 5000;
    uint256 public constant MAX_PER_BUY = 50;
    uint256 public constant MAX_FEE_BPS = 2000;
    uint256 public constant REVEAL_WINDOW = 3 days;
    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 90 days;

    event TicketsBought(address indexed buyer, uint256 count);
    event Drawn(address indexed winner, uint256 prize, uint256 fee);
    event PrizeClaimed(address indexed winner, uint256 amount);
    event FeeClaimed(address indexed to, uint256 amount);
    event Refunded(address indexed buyer, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner(); error ZeroAddress(); error BadPrice(); error BadFee(); error BadDuration(); error BadCommitment(); error SalesClosed(); error SalesOpen();
    error BadCount(); error SoldOut(); error WrongPayment(); error WrongSecret(); error AlreadyDrawn(); error NotDrawn(); error NoTickets(); error RevealStillPossible();
    error NotWinner(); error AlreadyClaimed(); error NothingToRefund(); error Reentrancy(); error TransferFailed();

    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }

    /// @param commitment_ keccak256 of a secret phrase only the owner knows.
    /// @param duration_ How long tickets are sold, in seconds, counted from deployment.
    constructor(bytes32 commitment_, uint256 ticketPrice_, uint256 duration_, uint256 feeBps_, address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        if (commitment_ == bytes32(0)) revert BadCommitment();
        if (ticketPrice_ == 0) revert BadPrice();
        if (feeBps_ > MAX_FEE_BPS) revert BadFee();
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        commitment = commitment_; ticketPrice = ticketPrice_; salesEnd = block.timestamp + duration_; feeBps = feeBps_; owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    function ticketsSold() public view returns (uint256) { return _tickets.length; }
    function pot() external view returns (uint256) { return _tickets.length * ticketPrice; }
    /// @notice True when the owner missed the reveal window, so buyers can take their money back.
    function refundable() public view returns (bool) { return !drawn && block.timestamp > salesEnd + REVEAL_WINDOW; }

    /// @notice Buy tickets for exactly ticketPrice each.
    function buy(uint256 count) external payable guard {
        if (block.timestamp >= salesEnd) revert SalesClosed();
        if (count == 0 || count > MAX_PER_BUY) revert BadCount();
        if (_tickets.length + count > MAX_TICKETS) revert SoldOut();
        if (msg.value != ticketPrice * count) revert WrongPayment();
        for (uint256 i = 0; i < count; ++i) _tickets.push(msg.sender);
        ticketsOf[msg.sender] += count; paidBy[msg.sender] += msg.value;
        entropy = keccak256(abi.encodePacked(entropy, msg.sender, count, block.timestamp, _tickets.length));
        emit TicketsBought(msg.sender, count);
    }

    /// @notice After sales close, the owner reveals the secret phrase and the winner is drawn.
    function draw(string calldata secret) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (block.timestamp < salesEnd) revert SalesOpen();
        if (drawn) revert AlreadyDrawn();
        if (refundable()) revert SalesClosed();
        if (keccak256(bytes(secret)) != commitment) revert WrongSecret();
        uint256 n = _tickets.length;
        if (n == 0) revert NoTickets();
        drawn = true;
        winner = _tickets[uint256(keccak256(abi.encodePacked(secret, entropy))) % n];
        uint256 total = n * ticketPrice;
        fee = (total * feeBps) / 10000; prize = total - fee;
        emit Drawn(winner, prize, fee);
    }

    /// @notice The winner collects the prize.
    function claimPrize() external guard {
        if (!drawn) revert NotDrawn();
        if (msg.sender != winner) revert NotWinner();
        if (prizeClaimed) revert AlreadyClaimed();
        prizeClaimed = true;
        _send(msg.sender, prize);
        emit PrizeClaimed(msg.sender, prize);
    }

    /// @notice The owner collects the fee after a draw.
    function claimFee(address to) external guard {
        if (msg.sender != owner) revert NotOwner();
        if (to == address(0)) revert ZeroAddress();
        if (!drawn) revert NotDrawn();
        if (feeClaimed) revert AlreadyClaimed();
        feeClaimed = true;
        _send(to, fee);
        emit FeeClaimed(to, fee);
    }

    /// @notice If the owner did not draw in time, take back everything you paid.
    function refund() external guard {
        if (!refundable()) revert RevealStillPossible();
        uint256 amount = paidBy[msg.sender];
        if (amount == 0) revert NothingToRefund();
        paidBy[msg.sender] = 0;
        _send(msg.sender, amount);
        emit Refunded(msg.sender, amount);
    }

    function transferOwnership(address next) external { if (msg.sender != owner) revert NotOwner(); pendingOwner = next; emit OwnershipTransferStarted(owner, next); }
    function acceptOwnership() external { if (msg.sender != pendingOwner) revert NotOwner(); emit OwnershipTransferred(owner, msg.sender); owner = msg.sender; pendingOwner = address(0); }

    function _send(address to, uint256 amount) private { (bool ok, ) = to.call{value: amount}(""); if (!ok) revert TransferFailed(); }
}
`;
const SECRET = "sandbox secret phrase", COMMIT = keccak256(toHex(SECRET));
const DAY = 86400, ZERO = "0x0000000000000000000000000000000000000000";

export const BLUEPRINTS: Blueprint[] = [
  { id: "crowdfund", title: "Crowdfund", pitch: "Raise ETH toward a goal by a deadline. Missed goal: everyone refunds themselves.", authored: {
    name: "Crowdfund", source: CROWDFUND,
    summary: "People send ETH toward a goal until a deadline. The ETH sits in the contract the whole time. If the goal is reached, the owner collects everything after the deadline. If it is not, every contributor takes their own contribution back.",
    powers: ["The owner can collect the funds, once, and only after the deadline of a campaign that reached its goal.", "The owner cannot change the goal or the deadline, and cannot touch the funds of a campaign that missed its goal."],
    risks: ["Reaching the goal says nothing about what the owner does with the money afterwards. Contributors trust the owner to deliver.", "The owner can contribute to their own campaign to push it over the goal.", "Contributions cannot be withdrawn before the deadline, even if a contributor changes their mind."],
    args: [{ name: "goal_", label: "Goal (ETH)", help: "The campaign succeeds when this much is raised.", kind: "amount", decimals: 18, sandbox: E(10) }, { name: "duration_", label: "Campaign length", help: "From 1 hour to 180 days, counted from deployment.", kind: "duration", sandbox: String(7 * DAY) }, { name: "owner_", label: "Owner", help: "Collects the funds if the goal is reached.", kind: "owner", sandbox: "$owner" }],
    reads: [{ fn: "raised", label: "Raised", format: "eth" }, { fn: "goal", label: "Goal", format: "eth" }, { fn: "deadline", label: "Ends", format: "date" }, { fn: "successful", label: "Goal reached", format: "bool" }, { fn: "contributions", label: "Your contribution", format: "eth", args: ["$account"] }],
    actions: [{ fn: "contribute", label: "Contribute", help: "Send ETH to the campaign. It can only come back if the goal is missed." }, { fn: "refund", label: "Take my money back", help: "Only after the deadline of a campaign that missed its goal." }],
    scenarios: [
      { name: "a campaign that reaches its goal pays the owner, once", steps: [{ from: "alice", call: "contribute", value: E(6) }, { from: "bob", call: "contribute", value: E(5) }, { read: "raised", equals: E(11) }, { read: "successful", equals: "true" }, { from: "owner", call: "collect", args: ["$owner"], expect: "revert", error: "NotEnded" }, { warp: 7 * DAY }, { from: "alice", call: "refund", expect: "revert", error: "GoalReached" }, { from: "owner", call: "collect", args: ["$bob"] }, { ethBalance: "$contract", equals: "0" }, { from: "owner", call: "collect", args: ["$bob"], expect: "revert", error: "AlreadyCollected" }] },
      { name: "a campaign that misses its goal gives everyone their money back", steps: [{ from: "alice", call: "contribute", value: E(3) }, { from: "bob", call: "contribute", value: E(2) }, { from: "alice", call: "refund", expect: "revert", error: "NotEnded" }, { warp: 7 * DAY }, { from: "owner", call: "collect", args: ["$owner"], expect: "revert", error: "GoalNotReached" }, { from: "alice", call: "refund" }, { ethBalance: "$contract", equals: E(2) }, { from: "alice", call: "refund", expect: "revert", error: "NothingToRefund" }, { from: "bob", call: "refund" }, { ethBalance: "$contract", equals: "0" }] },
      { name: "nobody but the owner collects", steps: [{ from: "alice", call: "contribute", value: E(10) }, { warp: 8 * DAY }, { from: "stranger", call: "collect", args: ["$stranger"], expect: "revert", error: "NotOwner" }, { from: "alice", call: "collect", args: ["$alice"], expect: "revert", error: "NotOwner" }] },
      { name: "contributions stop at the deadline", steps: [{ from: "alice", call: "contribute", value: "0", expect: "revert", error: "ZeroAmount" }, { warp: 7 * DAY }, { from: "alice", call: "contribute", value: E(1), expect: "revert", error: "Ended" }, { read: "timeLeft", equals: "0" }] },
      { name: "someone who gave nothing gets nothing back", steps: [{ from: "alice", call: "contribute", value: E(1) }, { warp: 7 * DAY }, { from: "stranger", call: "refund", expect: "revert", error: "NothingToRefund" }, { read: "contributions", args: ["$alice"], equals: E(1) }] },
    ] } },
  { id: "splitter", title: "Revenue split", pitch: "ETH sent to it is shared between two or three wallets in fixed proportions.", authored: {
    name: "FeeSplitter", source: SPLITTER,
    summary: "Any ETH sent to this contract is shared between two or three wallets in proportions fixed at deployment. The ETH waits in the contract until a wallet's share is released to it. Nothing can be changed afterwards.",
    powers: ["Nobody has special powers. There is no owner, and the wallets and their shares can never be changed."],
    risks: ["A mistake in a wallet address or a share is permanent: deploy a new one instead.", "A payee that is a contract which refuses ETH can never receive its share. The other payees are not affected.", "It handles ETH only. Tokens sent to it are stuck."],
    args: [{ name: "payeeA_", label: "First wallet", help: "", kind: "address", sandbox: "$alice" }, { name: "shareA_", label: "First wallet's share (basis points)", help: "100 is 1%. The three shares must add up to 10000.", kind: "number", sandbox: "6000" }, { name: "payeeB_", label: "Second wallet", help: "", kind: "address", sandbox: "$bob" }, { name: "shareB_", label: "Second wallet's share (basis points)", help: "", kind: "number", sandbox: "3000" }, { name: "payeeC_", label: "Third wallet", help: `Use ${ZERO} and a share of 0 when there are only two.`, kind: "address", sandbox: "$owner" }, { name: "shareC_", label: "Third wallet's share (basis points)", help: "", kind: "number", sandbox: "1000" }],
    reads: [{ fn: "totalReceived", label: "Received in total", format: "eth" }, { fn: "totalReleased", label: "Paid out", format: "eth" }, { fn: "releasable", label: "Ready for your wallet", format: "eth", args: ["$account"] }, { fn: "shareOf", label: "Your share (basis points)", format: "number", args: ["$account"] }],
    actions: [{ fn: "release", label: "Pay out a share", help: "Sends a payee what it is owed. Anyone can press it for any payee." }],
    scenarios: [
      { name: "nothing to pay before anything arrives, and strangers have no share", steps: [{ from: "alice", call: "release", args: ["$alice"], expect: "revert", error: "NothingDue" }, { from: "stranger", call: "release", args: ["$stranger"], expect: "revert", error: "NotPayee" }, { read: "shareOf", args: ["$stranger"], equals: "0" }, { read: "shareOf", args: ["$alice"], equals: "6000" }] },
      { name: "the fixed shares are what was deployed and add up", steps: [{ read: "shareA", equals: "6000" }, { read: "shareB", equals: "3000" }, { read: "shareC", equals: "1000" }, { read: "payeeA", equals: "$alice" }, { read: "payeeC", equals: "$owner" }, { read: "totalReceived", equals: "0" }] },
      { name: "ETH that arrives is shared exactly 60, 30 and 10, whoever presses the button", steps: [{ from: "stranger", send: "$contract", value: E(10) }, { read: "totalReceived", equals: E(10) }, { read: "releasable", args: ["$alice"], equals: E(6) }, { from: "stranger", call: "release", args: ["$alice"] }, { read: "released", args: ["$alice"], equals: E(6) }, { ethBalance: "$contract", equals: E(4) }, { from: "alice", call: "release", args: ["$alice"], expect: "revert", error: "NothingDue" }, { from: "bob", call: "release", args: ["$bob"] }, { from: "bob", call: "release", args: ["$owner"] }, { ethBalance: "$contract", equals: "0" }, { read: "totalReleased", equals: E(10) }] },
      { name: "later income is shared the same way, and nobody is paid twice", steps: [{ from: "stranger", send: "$contract", value: E(1) }, { from: "alice", call: "release", args: ["$alice"] }, { from: "stranger", send: "$contract", value: E(1) }, { read: "releasable", args: ["$alice"], equals: E(0.6) }, { read: "releasable", args: ["$bob"], equals: E(0.6) }, { from: "alice", call: "release", args: ["$bob"] }, { from: "alice", call: "release", args: ["$alice"] }, { read: "released", args: ["$alice"], equals: E(1.2) }, { ethBalance: "$contract", equals: E(0.2) }] },
      { name: "the zero address is never a payee", steps: [{ read: "shareOf", args: [ZERO], equals: "0" }, { from: "stranger", call: "release", args: [ZERO], expect: "revert", error: "NotPayee" }] },
      { name: "a release for someone else still needs something to be owed", steps: [{ from: "stranger", call: "release", args: ["$bob"], expect: "revert", error: "NothingDue" }, { read: "released", args: ["$bob"], equals: "0" }, { read: "totalReleased", equals: "0" }] },
    ] } },
  { id: "raffle", title: "Raffle", pitch: "Sell tickets for ETH and draw one winner with a secret fixed before the first sale.", authored: {
    name: "Raffle", source: RAFFLE,
    summary: "People buy tickets with ETH until sales close. The owner then reveals a secret phrase whose fingerprint was fixed at deployment, and the contract picks one winning ticket from that secret mixed with data from every purchase. The winner collects the pot minus the owner's fee. If the owner does not draw within three days of the close, every buyer takes back what they paid.",
    powers: ["The owner draws the winner by revealing the secret phrase, and collects the fee after the draw.", "The owner cannot change the price, the fee, the closing time or the secret, and cannot take the pot."],
    risks: ["The owner knows the secret from the start. An owner who buys tickets late, from any wallet, can tilt the draw in their own favour. Only use it where the owner is trusted not to take part.", "An owner who dislikes the outcome can refuse to draw. Buyers then get refunds, but nobody wins.", "If the secret phrase leaks, anyone can predict the winner. If the owner loses it, the raffle ends in refunds.", "Lotteries are regulated or banned in many places. That is the creator's responsibility."],
    args: [{ name: "commitment_", label: "Secret phrase", help: "The draw depends on it. Write it down: you must type it again to draw the winner.", kind: "secret", sandbox: COMMIT }, { name: "ticketPrice_", label: "Ticket price (ETH)", help: "", kind: "amount", decimals: 18, sandbox: E(0.1) }, { name: "duration_", label: "Sales stay open for", help: "From 1 hour to 90 days, counted from deployment.", kind: "duration", sandbox: String(3 * DAY) }, { name: "feeBps_", label: "Your fee (basis points)", help: "100 is 1%. At most 2000.", kind: "number", sandbox: "1000" }, { name: "owner_", label: "Owner", help: "Draws the winner and collects the fee.", kind: "owner", sandbox: "$owner" }],
    reads: [{ fn: "pot", label: "Pot", format: "eth" }, { fn: "ticketsSold", label: "Tickets sold", format: "number" }, { fn: "ticketPrice", label: "Ticket price", format: "eth" }, { fn: "salesEnd", label: "Sales close", format: "date" }, { fn: "ticketsOf", label: "Your tickets", format: "number", args: ["$account"] }, { fn: "drawn", label: "Drawn", format: "bool" }, { fn: "winner", label: "Winner", format: "address" }, { fn: "refundable", label: "Refunds open", format: "bool" }],
    actions: [{ fn: "buy", label: "Buy tickets", help: "Pay exactly the ticket price times the number of tickets." }, { fn: "claimPrize", label: "Collect the prize", help: "Only the winning wallet, after the draw." }, { fn: "refund", label: "Take my money back", help: "Only if the owner did not draw within three days of the close." }],
    scenarios: [
      { name: "tickets cost exactly the price and stop at the close", steps: [{ from: "alice", call: "buy", args: ["2"], value: E(0.1), expect: "revert", error: "WrongPayment" }, { from: "alice", call: "buy", args: ["0"], value: "0", expect: "revert", error: "BadCount" }, { from: "alice", call: "buy", args: ["2"], value: E(0.2) }, { read: "ticketsOf", args: ["$alice"], equals: "2" }, { read: "pot", equals: E(0.2) }, { warp: 3 * DAY }, { from: "bob", call: "buy", args: ["1"], value: E(0.1), expect: "revert", error: "SalesClosed" }] },
      { name: "the owner draws with the right secret, the winner collects the pot minus the fee", steps: [{ from: "alice", call: "buy", args: ["10"], value: E(1) }, { from: "owner", call: "draw", args: [SECRET], expect: "revert", error: "SalesOpen" }, { warp: 3 * DAY }, { from: "owner", call: "draw", args: ["a wrong guess"], expect: "revert", error: "WrongSecret" }, { from: "stranger", call: "draw", args: [SECRET], expect: "revert", error: "NotOwner" }, { from: "owner", call: "draw", args: [SECRET] }, { read: "winner", equals: "$alice" }, { read: "prize", equals: E(0.9) }, { from: "bob", call: "claimPrize", expect: "revert", error: "NotWinner" }, { from: "alice", call: "claimPrize" }, { from: "alice", call: "claimPrize", expect: "revert", error: "AlreadyClaimed" }, { ethBalance: "$contract", equals: E(0.1) }, { from: "owner", call: "claimFee", args: ["$owner"] }, { ethBalance: "$contract", equals: "0" }, { from: "owner", call: "draw", args: [SECRET], expect: "revert", error: "AlreadyDrawn" }] },
      { name: "if the owner never draws, everyone gets their money back", steps: [{ from: "alice", call: "buy", args: ["3"], value: E(0.3) }, { from: "bob", call: "buy", args: ["1"], value: E(0.1) }, { warp: 3 * DAY + 3600 }, { from: "alice", call: "refund", expect: "revert", error: "RevealStillPossible" }, { warp: 3 * DAY }, { read: "refundable", equals: "true" }, { from: "owner", call: "draw", args: [SECRET], expect: "revert", error: "SalesClosed" }, { from: "alice", call: "refund" }, { from: "alice", call: "refund", expect: "revert", error: "NothingToRefund" }, { from: "bob", call: "refund" }, { ethBalance: "$contract", equals: "0" }] },
      { name: "nothing can be claimed before a draw, and the fee is the owner's alone", steps: [{ from: "alice", call: "buy", args: ["1"], value: E(0.1) }, { from: "alice", call: "claimPrize", expect: "revert", error: "NotDrawn" }, { from: "owner", call: "claimFee", args: ["$owner"], expect: "revert", error: "NotDrawn" }, { warp: 3 * DAY }, { from: "owner", call: "draw", args: [SECRET] }, { from: "stranger", call: "claimFee", args: ["$stranger"], expect: "revert", error: "NotOwner" }] },
      { name: "a raffle with no tickets cannot be drawn", steps: [{ warp: 3 * DAY }, { from: "owner", call: "draw", args: [SECRET], expect: "revert", error: "NoTickets" }, { read: "ticketsSold", equals: "0" }] },
    ] } },
  ...LAUNCH_BLUEPRINTS,
];
export const blueprint = (id: string) => BLUEPRINTS.find((b) => b.id === id) ?? null;
