import dep from "./deployment.json";
const env = import.meta.env;
const ZERO = "0x0000000000000000000000000000000000000000";
const NETS = {
  1990: { name: "QIE Mainnet", rpc: "https://rpc2mainnet.qie.digital/", explorer: "https://mainnet.qie.digital" },
  1983: { name: "QIE Testnet", rpc: "https://rpc1testnet.qie.digital/", explorer: "https://testnet.qie.digital" },
};
const id = Number(env.VITE_CHAIN_ID || dep.chainId || 1990);
export const CHAIN = { id, ...(NETS[id] || NETS[1990]) };
export const CONTRACT = env.VITE_CONTRACT || dep.address;
export const CONTRACT_CONFIGURED =
  /^0x[a-fA-F0-9]{40}$/.test(CONTRACT) &&
  CONTRACT.toLowerCase() !== ZERO.toLowerCase();
const sym = env.VITE_STABLE_SYMBOL || "QUSDC";
export const TOKENS = [
  { symbol: "QIE", address: ZERO, decimals: 18 },
  ...(env.VITE_STABLE_ADDRESS
    ? [{ symbol: sym, address: env.VITE_STABLE_ADDRESS, decimals: Number(env.VITE_STABLE_DECIMALS || 18) }]
    : []),
];
export const tokenOf = (a) =>
  TOKENS.find((t) => t.address.toLowerCase() === a.toLowerCase()) || { symbol: "TOKEN", decimals: 18 };
