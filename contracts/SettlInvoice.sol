// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Settl — invoices and pay links with optional escrow on QIE.
/// token == address(0) means native QIE.
contract SettlInvoice is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { Open, Paid, Escrowed, Released, Refunded, Cancelled }

    struct Invoice {
        address merchant;
        address token;
        uint256 amount;
        string memo;
        uint64 expiry;       // 0 = never expires
        bool escrow;
        uint64 releaseAfter; // seconds after payment the merchant may claim
        address payer;
        uint64 paidAt;
        Status status;
    }

    uint256 public count;
    mapping(uint256 => Invoice) private invoices;
    mapping(address => uint256[]) private byMerchant;

    event InvoiceCreated(uint256 indexed id, address indexed merchant, address token, uint256 amount, bool escrow);
    event InvoicePaid(uint256 indexed id, address indexed payer, bool escrowed);
    event InvoiceReleased(uint256 indexed id);
    event InvoiceRefunded(uint256 indexed id);
    event InvoiceCancelled(uint256 indexed id);

    function createInvoice(
        address token,
        uint256 amount,
        string calldata memo,
        uint64 expiry,
        bool escrow,
        uint64 releaseAfter
    ) external returns (uint256 id) {
        require(amount > 0, "ZERO_AMOUNT");
        require(expiry == 0 || expiry > block.timestamp, "BAD_EXPIRY");
        require(!escrow || releaseAfter > 0, "NEED_TIMEOUT");
        id = ++count;
        invoices[id] = Invoice(msg.sender, token, amount, memo, expiry, escrow, releaseAfter, address(0), 0, Status.Open);
        byMerchant[msg.sender].push(id);
        emit InvoiceCreated(id, msg.sender, token, amount, escrow);
    }

    function pay(uint256 id) external payable nonReentrant {
        Invoice storage i = _get(id);
        require(i.status == Status.Open, "NOT_OPEN");
        require(i.expiry == 0 || block.timestamp <= i.expiry, "EXPIRED");
        i.payer = msg.sender;
        i.paidAt = uint64(block.timestamp);
        i.status = i.escrow ? Status.Escrowed : Status.Paid;
        if (i.token == address(0)) {
            require(msg.value == i.amount, "BAD_VALUE");
            if (!i.escrow) _payout(address(0), i.merchant, i.amount);
        } else {
            require(msg.value == 0, "NO_NATIVE");
            IERC20(i.token).safeTransferFrom(msg.sender, i.escrow ? address(this) : i.merchant, i.amount);
        }
        emit InvoicePaid(id, msg.sender, i.escrow);
    }

    /// Buyer confirms delivery; escrowed funds go to the merchant.
    function release(uint256 id) external nonReentrant {
        Invoice storage i = _get(id);
        require(i.status == Status.Escrowed, "NOT_ESCROWED");
        require(msg.sender == i.payer, "ONLY_PAYER");
        i.status = Status.Released;
        _payout(i.token, i.merchant, i.amount);
        emit InvoiceReleased(id);
    }

    /// Merchant claims escrowed funds once the timeout has passed.
    function claimAfterTimeout(uint256 id) external nonReentrant {
        Invoice storage i = _get(id);
        require(i.status == Status.Escrowed, "NOT_ESCROWED");
        require(msg.sender == i.merchant, "ONLY_MERCHANT");
        require(block.timestamp >= uint256(i.paidAt) + i.releaseAfter, "TOO_EARLY");
        i.status = Status.Released;
        _payout(i.token, i.merchant, i.amount);
        emit InvoiceReleased(id);
    }

    /// Merchant sends escrowed funds back to the buyer.
    function refund(uint256 id) external nonReentrant {
        Invoice storage i = _get(id);
        require(i.status == Status.Escrowed, "NOT_ESCROWED");
        require(msg.sender == i.merchant, "ONLY_MERCHANT");
        i.status = Status.Refunded;
        _payout(i.token, i.payer, i.amount);
        emit InvoiceRefunded(id);
    }

    function cancel(uint256 id) external {
        Invoice storage i = _get(id);
        require(msg.sender == i.merchant, "ONLY_MERCHANT");
        require(i.status == Status.Open, "NOT_OPEN");
        i.status = Status.Cancelled;
        emit InvoiceCancelled(id);
    }

    function getInvoice(uint256 id) external view returns (Invoice memory) {
        return _get(id);
    }

    function getMerchantInvoices(address merchant) external view returns (uint256[] memory) {
        return byMerchant[merchant];
    }

    function _get(uint256 id) private view returns (Invoice storage i) {
        i = invoices[id];
        require(i.merchant != address(0), "NOT_FOUND");
    }

    function _payout(address token, address to, uint256 amount) private {
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}("");
            require(ok, "SEND_FAIL");
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
    }
}
