const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("SettlInvoice", () => {
  let s, tok, m, p;
  const Z = ethers.ZeroAddress, A = ethers.parseEther("10");
  beforeEach(async () => {
    [, m, p] = await ethers.getSigners();
    s = await (await ethers.getContractFactory("SettlInvoice")).deploy();
    tok = await (await ethers.getContractFactory("MockERC20")).deploy();
    await tok.mint(p.address, A * 10n);
    await tok.connect(p).approve(await s.getAddress(), A * 10n);
  });
  const mk = (token, escrow = false, expiry = 0) =>
    s.connect(m).createInvoice(token, A, "memo", expiry, escrow, escrow ? 86400 : 0);

  it("pays native QIE straight to the merchant", async () => {
    await mk(Z);
    await expect(s.connect(p).pay(1, { value: A })).to.changeEtherBalances([p, m], [-A, A]);
    expect((await s.getInvoice(1)).status).to.equal(1);
  });
  it("pays ERC-20 straight to the merchant", async () => {
    await mk(tok.target);
    await expect(s.connect(p).pay(1)).to.changeTokenBalances(tok, [p, m], [-A, A]);
  });
  it("rejects a wrong native amount", async () => {
    await mk(Z);
    await expect(s.connect(p).pay(1, { value: 1 })).to.be.revertedWith("BAD_VALUE");
  });
  it("rejects double payment", async () => {
    await mk(tok.target);
    await s.connect(p).pay(1);
    await expect(s.connect(p).pay(1)).to.be.revertedWith("NOT_OPEN");
  });
  it("rejects payment after expiry", async () => {
    await mk(tok.target, false, (await time.latest()) + 100);
    await time.increase(200);
    await expect(s.connect(p).pay(1)).to.be.revertedWith("EXPIRED");
  });
  it("escrow: buyer releases to merchant", async () => {
    await mk(tok.target, true);
    await s.connect(p).pay(1);
    await expect(s.connect(p).release(1)).to.changeTokenBalance(tok, m, A);
  });
  it("escrow: merchant claims only after timeout", async () => {
    await mk(tok.target, true);
    await s.connect(p).pay(1);
    await expect(s.connect(m).claimAfterTimeout(1)).to.be.revertedWith("TOO_EARLY");
    await time.increase(86401);
    await expect(s.connect(m).claimAfterTimeout(1)).to.changeTokenBalance(tok, m, A);
  });
  it("escrow: merchant refunds buyer", async () => {
    await mk(Z, true);
    await s.connect(p).pay(1, { value: A });
    await expect(s.connect(m).refund(1)).to.changeEtherBalance(p, A);
  });
  it("only the merchant can cancel", async () => {
    await mk(Z);
    await expect(s.connect(p).cancel(1)).to.be.revertedWith("ONLY_MERCHANT");
    await s.connect(m).cancel(1);
    expect((await s.getInvoice(1)).status).to.equal(5);
  });
});
