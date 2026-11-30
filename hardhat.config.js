require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();
const accounts = process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [];
module.exports = {
  solidity: { version: "0.8.24", settings: { evmVersion: "paris", optimizer: { enabled: true, runs: 200 } } },
  networks: {
    qieTestnet: { url: process.env.QIE_TESTNET_RPC || "https://rpc1testnet.qie.digital/", chainId: 1983, accounts },
    qieMainnet: {
      url: process.env.QIE_MAINNET_RPC || "https://rpc2mainnet.qie.digital/",
      chainId: 1990,
      accounts,
      timeout: 120000,
    },
  },
};
