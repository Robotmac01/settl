const hre = require("hardhat");
const fs = require("fs");

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  const chainId = Number(network.chainId);
  if (chainId !== 1983 && chainId !== 1990) {
    throw new Error(`Expected QIE Testnet (1983) or Mainnet (1990), got chain ${chainId}`);
  }

  const signers = await hre.ethers.getSigners();
  if (signers.length === 0) {
    throw new Error("PRIVATE_KEY is missing. Add a funded deployer key to .env.");
  }
  const [deployer] = signers;
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  if (balance === 0n) {
    throw new Error(`Deployer ${deployer.address} has no QIE for gas`);
  }

  const F = await hre.ethers.getContractFactory("SettlInvoice");
  const c = await F.deploy();
  await c.waitForDeployment();
  const address = await c.getAddress();
  fs.writeFileSync("frontend/src/deployment.json", JSON.stringify({ address, chainId: Number(chainId) }, null, 2));
  console.log(`SettlInvoice deployed to ${address} (chain ${chainId})`);
  console.log("Verify the source on the QIE explorer, then run the frontend.");
}
main().catch((e) => { console.error(e); process.exit(1); });
