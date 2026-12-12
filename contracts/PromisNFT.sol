// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IERC721Receiver {
    function onERC721Received(address operator, address from, uint256 tokenId, bytes calldata data) external returns (bytes4);
}

/// @title PromisNFT
/// @notice An NFT collection (ERC-721) with a public mint paid in ETH.
/// @dev Design rules, each covered by tests:
///  - The maximum supply, the limit per wallet and the size of the owner's reserve are fixed at deployment.
///  - The owner can open and close the sale, change the price for future mints, withdraw the proceeds and
///    mint the reserve. The owner can never mint beyond the reserve, raise the supply or touch a holder's token.
///  - Metadata lives at baseURI + token id. The owner can change the base until it is frozen, and freezing is permanent.
///  - A mint pays the exact price. Nothing is refunded by the contract, so nothing can be re-entered for a refund.
///  - No immutables: the runtime bytecode is identical for every deployment and can be verified byte for byte.
contract PromisNFT {
    string public name;
    string public symbol;
    string public baseURI;

    address public owner;
    address public pendingOwner;

    uint256 public maxSupply;
    uint256 public maxPerWallet;
    uint256 public reserved; // tokens only the owner can mint
    uint256 public reservedMinted;
    uint256 public price; // wei per token
    uint256 public totalSupply; // token ids are 1..totalSupply
    bool public saleOpen;
    bool public metadataFrozen;

    uint256 public constant MAX_SUPPLY_LIMIT = 100000;
    uint256 public constant MAX_PER_TX = 20;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _approvals;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    mapping(address => uint256) public mintedBy; // public mints per wallet

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event SaleOpen(bool open);
    event PriceChanged(uint256 price);
    event BaseURIChanged(string baseURI);
    event MetadataFrozen();
    event Withdrawn(address indexed to, uint256 amount);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error ZeroAddress();
    error BadSupply();
    error BadQuantity();
    error SaleClosed();
    error SoldOut();
    error WalletLimit();
    error WrongPayment();
    error ReserveExhausted();
    error Frozen();
    error NoToken();
    error NotAuthorized();
    error WrongFrom();
    error UnsafeRecipient();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(string memory name_, string memory symbol_, string memory baseURI_, uint256 maxSupply_, uint256 price_, uint256 maxPerWallet_, uint256 reserved_, address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        if (maxSupply_ == 0 || maxSupply_ > MAX_SUPPLY_LIMIT || reserved_ > maxSupply_) revert BadSupply();
        if (maxPerWallet_ == 0) revert BadQuantity();
        name = name_;
        symbol = symbol_;
        baseURI = baseURI_;
        maxSupply = maxSupply_;
        price = price_;
        maxPerWallet = maxPerWallet_;
        reserved = reserved_;
        owner = owner_;
        emit OwnershipTransferred(address(0), owner_);
    }

    // ---- minting ----

    /// @notice How many tokens the public can still mint.
    function publicRemaining() public view returns (uint256) {
        return maxSupply - totalSupply - (reserved - reservedMinted);
    }

    /// @notice Mint `quantity` tokens to the caller for exactly price * quantity.
    function mint(uint256 quantity) external payable {
        if (!saleOpen) revert SaleClosed();
        if (quantity == 0 || quantity > MAX_PER_TX) revert BadQuantity();
        if (quantity > publicRemaining()) revert SoldOut();
        uint256 mine = mintedBy[msg.sender] + quantity;
        if (mine > maxPerWallet) revert WalletLimit();
        if (msg.value != price * quantity) revert WrongPayment();
        mintedBy[msg.sender] = mine;
        _mintMany(msg.sender, quantity);
    }

    /// @notice The owner mints from the reserve set at deployment.
    function ownerMint(address to, uint256 quantity) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        if (quantity == 0 || quantity > 100) revert BadQuantity();
        if (reservedMinted + quantity > reserved) revert ReserveExhausted();
        reservedMinted += quantity;
        _mintMany(to, quantity);
    }

    function _mintMany(address to, uint256 quantity) private {
        uint256 id = totalSupply;
        totalSupply = id + quantity;
        _balances[to] += quantity;
        for (uint256 i = 1; i <= quantity; ++i) {
            _owners[id + i] = to;
            emit Transfer(address(0), to, id + i);
        }
    }

    // ---- owner ----

    function setSaleOpen(bool open) external onlyOwner {
        saleOpen = open;
        emit SaleOpen(open);
    }

    function setPrice(uint256 newPrice) external onlyOwner {
        price = newPrice;
        emit PriceChanged(newPrice);
    }

    function setBaseURI(string calldata newBase) external onlyOwner {
        if (metadataFrozen) revert Frozen();
        baseURI = newBase;
        emit BaseURIChanged(newBase);
    }

    /// @notice Permanently lock the metadata location.
    function freezeMetadata() external onlyOwner {
        metadataFrozen = true;
        emit MetadataFrozen();
    }

    /// @notice Send all mint proceeds to `to`.
    function withdraw(address to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = address(this).balance;
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(to, amount);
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

    // ---- ERC-721 ----

    function balanceOf(address account) external view returns (uint256) {
        if (account == address(0)) revert ZeroAddress();
        return _balances[account];
    }

    function ownerOf(uint256 tokenId) public view returns (address holder) {
        holder = _owners[tokenId];
        if (holder == address(0)) revert NoToken();
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        ownerOf(tokenId);
        return _approvals[tokenId];
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        ownerOf(tokenId);
        return bytes(baseURI).length == 0 ? "" : string.concat(baseURI, _toString(tokenId));
    }

    function approve(address spender, uint256 tokenId) external {
        address holder = ownerOf(tokenId);
        if (msg.sender != holder && !isApprovedForAll[holder][msg.sender]) revert NotAuthorized();
        _approvals[tokenId] = spender;
        emit Approval(holder, spender, tokenId);
    }

    function setApprovalForAll(address operator, bool approved) external {
        isApprovedForAll[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        address holder = ownerOf(tokenId);
        if (holder != from) revert WrongFrom();
        if (to == address(0)) revert ZeroAddress();
        if (msg.sender != holder && !isApprovedForAll[holder][msg.sender] && _approvals[tokenId] != msg.sender) revert NotAuthorized();
        delete _approvals[tokenId];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        transferFrom(from, to, tokenId);
        if (to.code.length != 0) {
            try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (bytes4 answer) {
                if (answer != IERC721Receiver.onERC721Received.selector) revert UnsafeRecipient();
            } catch {
                revert UnsafeRecipient();
            }
        }
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x01ffc9a7 || id == 0x80ac58cd || id == 0x5b5e139f; // ERC-165, ERC-721, ERC-721 Metadata
    }

    function _toString(uint256 value) private pure returns (string memory) {
        if (value == 0) return "0";
        uint256 digits;
        for (uint256 v = value; v != 0; v /= 10) ++digits;
        bytes memory out = new bytes(digits);
        for (; value != 0; value /= 10) out[--digits] = bytes1(uint8(48 + (value % 10)));
        return string(out);
    }
}
