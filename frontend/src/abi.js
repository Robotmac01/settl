export const ABI = [
  "function createInvoice(address token,uint256 amount,string memo,uint64 expiry,bool escrow,uint64 releaseAfter) returns (uint256)",
  "function pay(uint256 id) payable",
  "function release(uint256 id)",
  "function claimAfterTimeout(uint256 id)",
  "function refund(uint256 id)",
  "function cancel(uint256 id)",
  "function getInvoice(uint256 id) view returns (tuple(address merchant,address token,uint256 amount,string memo,uint64 expiry,bool escrow,uint64 releaseAfter,address payer,uint64 paidAt,uint8 status))",
  "function getMerchantInvoices(address merchant) view returns (uint256[])",
  "event InvoiceCreated(uint256 indexed id,address indexed merchant,address token,uint256 amount,bool escrow)",
];
export const ERC20_ABI = [
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
];
