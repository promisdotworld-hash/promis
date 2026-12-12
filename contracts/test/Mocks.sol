// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Test only tokens. Never deployed by Promis.
contract MockToken {
    string public name; string public symbol; uint8 public constant decimals = 18;
    uint256 public totalSupply; uint256 public feeBps; // fee on transfer, burned
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    constructor(string memory n, string memory s, uint256 fee) { name = n; symbol = s; feeBps = fee; }
    function mint(address to, uint256 amount) external { balanceOf[to] += amount; totalSupply += amount; }
    function approve(address spender, uint256 amount) external returns (bool) { allowance[msg.sender][spender] = amount; return true; }
    function transfer(address to, uint256 amount) external returns (bool) { _move(msg.sender, to, amount); return true; }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) { allowance[from][msg.sender] -= amount; _move(from, to, amount); return true; }
    function _move(address from, address to, uint256 amount) internal virtual { balanceOf[from] -= amount; uint256 fee = (amount * feeBps) / 10000; balanceOf[to] += amount - fee; totalSupply -= fee; }
}

interface IStaking { function withdraw(uint256) external; function claim() external; function stake(uint256) external; }

/// A reward token that calls back into the staking contract while paying out.
contract ReentrantToken is MockToken {
    address public target; bool public armed;
    constructor() MockToken("Evil", "EVIL", 0) {}
    function arm(address t) external { target = t; armed = true; }
    function _move(address from, address to, uint256 amount) internal override {
        super._move(from, to, amount);
        if (armed && from == target) { armed = false; IStaking(target).claim(); }
    }
}

interface IPay { function pay(uint256, bytes32) external; }
/// A payment token that tries to pay again while it is being pulled.
contract ReentrantPayToken is MockToken {
    address public target; bool public armed;
    constructor() MockToken("Evil", "EVIL", 0) {}
    function arm(address t) external { target = t; armed = true; }
    function _move(address from, address to, uint256 amount) internal override {
        super._move(from, to, amount);
        if (armed && to == target) { armed = false; IPay(target).pay(1, bytes32(0)); }
    }
}

/// Contracts that receive NFTs: one that accepts them properly and one that does not know how.
contract GoodReceiver {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) { return 0x150b7a02; }
}
contract BadReceiver {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) { return 0xdeadbeef; }
}
/// A wallet that refuses ETH.
contract NoEth { }
