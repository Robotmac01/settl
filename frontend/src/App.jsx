import { useCallback, useEffect, useState } from "react";
import { BrowserProvider, Contract, JsonRpcProvider, ZeroAddress, formatUnits, parseUnits } from "ethers";
import qrcode from "qrcode-generator";
import { ABI, ERC20_ABI } from "./abi";
import { CHAIN, CONTRACT, CONTRACT_CONFIGURED, TOKENS, tokenOf } from "./config";
import { supabase } from "./supabase";

const ST = ["Open", "Paid", "In escrow", "Released", "Refunded", "Cancelled"];
const KEY = CONTRACT.toLowerCase();
const reader = new Contract(CONTRACT, ABI, new JsonRpcProvider(CHAIN.rpc, CHAIN.id));
const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();
const GENERIC_ERROR = "We couldn't complete that request. Please try again.";

function friendlyError(error) {
  if (error?.code === 4001 || error?.code === "ACTION_REJECTED") {
    return "The request was cancelled in your wallet.";
  }
  if (error?.code === "INSUFFICIENT_FUNDS") {
    return "Your wallet doesn't have enough funds to complete this transaction.";
  }
  return GENERIC_ERROR;
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="brand-gradient" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f044a1" />
          <stop offset="1" stopColor="#a80b70" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#brand-gradient)" />
      <path d="M21.5 10.25h-8a3.25 3.25 0 1 0 0 6.5h5a3.25 3.25 0 1 1 0 6.5h-8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="10.5" cy="10.25" r="1.25" fill="#fff" />
      <circle cx="21.5" cy="23.25" r="1.25" fill="#fff" />
    </svg>
  );
}

async function switchChain() {
  const chainId = "0x" + CHAIN.id.toString(16);
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (e) {
    if (e.code !== 4902 && e.code !== -32603) throw e;
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: CHAIN.name, nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 }, rpcUrls: [CHAIN.rpc], blockExplorerUrls: [CHAIN.explorer] }],
    });
  }
}
async function writer() {
  await switchChain();
  return new Contract(CONTRACT, ABI, await new BrowserProvider(window.ethereum).getSigner());
}

const useHash = () => {
  const [h, setH] = useState(location.hash.slice(1) || "/");
  useEffect(() => {
    const f = () => setH(location.hash.slice(1) || "/");
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
};
function useSession() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    if (!supabase) return setUser(null);
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}
function useWallet() {
  const [account, setAccount] = useState(null);
  const connect = useCallback(async () => {
    if (!window.ethereum) throw new Error("Install QIE Wallet or MetaMask.");
    const [a] = await window.ethereum.request({ method: "eth_requestAccounts" });
    await switchChain();
    setAccount(a);
  }, []);
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;
    eth.request({ method: "eth_accounts" }).then((a) => a[0] && setAccount(a[0]));
    eth.on?.("accountsChanged", (a) => setAccount(a[0] || null));
  }, []);
  return { account, connect };
}
function useTx() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (fn) => {
    setBusy(true);
    setErr("");
    try { return await fn(); } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return { busy, err, run };
}

export default function App() {
  const route = useHash();
  const user = useSession();
  const w = useWallet();
  const [, p, id] = route.split("/");
  const gated = p === "app" || p === "create";
  useEffect(() => { scrollTo(0, 0); }, [route]);
  useEffect(() => {
    if (user === undefined) return;
    if (gated && !user) location.hash = "/signin";
    if ((p === "signin" || p === "signup") && user) location.hash = "/app";
  }, [user, p]);
  if (user === undefined) return null;
  return (
    <>
      <nav className="snav"><div className="in">
        <a className="logo" href="#/" aria-label="Settl home"><BrandMark /><span>Settl</span></a>
        {user ? (<>
          <a className="lk" href="#/app">Invoices</a><a className="lk" href="#/create">New invoice</a>
          <button className="btn out" onClick={async () => { await supabase.auth.signOut(); location.hash = "/"; }}>Sign out</button>
        </>) : (<><a className="lk" href="#/signin">Sign in</a><a className="btn" href="#/signup">Get started</a></>)}
      </div></nav>
      {p === "app" && user ? <Dashboard user={user} />
        : p === "create" && user ? <Create user={user} {...w} />
        : p === "pay" ? <Pay id={id} {...w} />
        : p === "signin" || p === "signup" ? <Auth mode={p} />
        : gated ? null : <Landing user={user} />}
    </>
  );
}

function Landing({ user }) {
  const cta = user ? "#/create" : "#/signup";
  return (<>
    <main>
      <section className="hero">
        <div className="hero-grid" aria-hidden="true"></div>
        <div className="in hero-layout">
          <div className="hero-copy">
            <div className="eyebrow"><span></span>PAYMENTS ON QIE</div>
            <h1 className="sh">Payments,<br /><span>settled.</span></h1>
            <p className="hero-sub">Invoices and escrow on QIE.</p>
            <a className="btn hero-cta" href={cta}>Create an invoice <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-stage" aria-label="Example invoice payment preview">
            <div className="stage-glow"></div>
            <div className="invoice-preview">
              <div className="preview-top"><span>SETTL <i>/</i> INVOICE</span><span>#0042</span></div>
              <div className="preview-content">
                <div className="preview-label">PAYMENT RECEIVED</div>
                <div className="preview-amount">150.00 <small>QUSDC</small></div>
                <div className="preview-description">Brand identity</div>
              </div>
              <div className="preview-bottom">
                <span className="settled-check" aria-hidden="true">✓</span>
                <span><b>Settled</b><small>Confirmed on QIE</small></span>
                <span className="preview-status">PAID</span>
              </div>
            </div>
            <div className="chain-chip"><span></span>ON-CHAIN CONFIRMED</div>
          </div>
        </div>
      </section>
    </main>
    <footer className="landing-footer"><div className="in"><span className="footer-brand"><BrandMark />Settl</span><span>BUILT ON QIE</span></div></footer>
  </>);
}

function Auth({ mode }) {
  const up = mode === "signup";
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setMsg(""), [mode]);
  const submit = async (e) => {
    e.preventDefault();
    if (!supabase) return setMsg("Sign-in is temporarily unavailable. Please try again later.");
    setBusy(true);
    setMsg("");
    try {
      const f = new FormData(e.target);
      const creds = { email: f.get("email"), password: f.get("pw") };
      const { data, error } = up ? await supabase.auth.signUp(creds) : await supabase.auth.signInWithPassword(creds);
      if (error?.status === 429) {
        return setMsg(up
          ? "Sign-up emails are temporarily limited. Please wait a while and try again."
          : "Too many sign-in attempts. Please wait a while and try again.");
      }
      if (error?.code === "email_not_confirmed") return setMsg("Confirm your email before signing in. Check your inbox.");
      if (error) return setMsg(up
        ? "We couldn't create your account. If you already have an account, sign in instead."
        : "We couldn't sign you in. Check your email and password and try again.");
      if (up && !data.session) {
        return setMsg(data.user?.identities?.length === 0
          ? "An account may already exist for this email. Try signing in instead."
          : "Check your email to confirm your account.");
      }
    } catch {
      setMsg("Authentication is temporarily unavailable. Please try again later.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="in"><form className="card auth" onSubmit={submit}>
      <h1>{up ? "Create account" : "Sign in"}</h1>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="pw" type="password" required minLength={6} autoComplete={up ? "new-password" : "current-password"} /></label>
      {msg && <p className="err" role="alert">{msg}</p>}
      <button className="btn w" disabled={busy}>{busy ? "Please wait…" : up ? "Create account" : "Sign in"}</button>
      <p className="mu" style={{ margin: 0 }}>{up ? <>Have an account? <a href="#/signin" style={{ color: "var(--acc)" }}>Sign in</a></> : <>New here? <a href="#/signup" style={{ color: "var(--acc)" }}>Create account</a></>}</p>
    </form></div>
  );
}

function Dashboard({ user }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!supabase) {
      setRows([]);
      return;
    }
    (async () => {
      try {
        const { data } = await supabase.from("invoices").select("chain_id").eq("user_id", user.id).eq("contract", KEY).order("created_at", { ascending: false });
        setRows(await Promise.all((data || []).map(async (r) => ({ id: r.chain_id, inv: await reader.getInvoice(r.chain_id) }))));
      } catch (e) {
        setRows([]);
        console.error("Could not load invoice history:", e);
      }
    })();
  }, [user.id]);
  const sum = (sts) => {
    const m = {};
    (rows || []).filter((r) => sts.includes(Number(r.inv.status))).forEach((r) => { const t = tokenOf(r.inv.token); m[t.symbol] = (m[t.symbol] || 0) + Number(formatUnits(r.inv.amount, t.decimals)); });
    return Object.entries(m).map(([k, v]) => v + " " + k).join(" + ") || "0";
  };
  return (
    <div className="in pg">
      <div className="head"><h1>Invoices</h1><a className="btn" href="#/create">New invoice</a></div>
      <div className="stats">
        <div className="card stat"><p>Received</p><b>{sum([1, 3])}</b></div>
        <div className="card stat"><p>In escrow</p><b>{sum([2])}</b></div>
        <div className="card stat"><p>Awaiting payment</p><b>{(rows || []).filter((r) => Number(r.inv.status) === 0).length}</b></div>
      </div>
      {!rows ? <p className="mu">Loading…</p> : rows.length ? (
        <div className="card"><div className="rowl th"><span>Invoice</span><span>Amount</span><span>Status</span></div>
          {rows.map(({ id, inv }) => { const t = tokenOf(inv.token), s = Number(inv.status); return (
            <a key={id} className="rowl" href={"#/pay/" + id}><span><b>#{String(id)}</b> {inv.memo}</span><span>{formatUnits(inv.amount, t.decimals)} {t.symbol}</span><span className={"badge b" + s}>{ST[s]}</span></a>); })}
        </div>
      ) : <div className="card" style={{ textAlign: "center", padding: 40 }}><p className="mu">No invoices yet.</p><a className="btn" href="#/create">Create invoice</a></div>}
    </div>
  );
}

function Create({ user, account, connect }) {
  const [f, setF] = useState({ token: 0, amount: "", memo: "", escrow: false, hold: "3" });
  const { busy, err, run } = useTx();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const t = TOKENS[f.token];
  if (!supabase || !CONTRACT_CONFIGURED) {
    return (
      <div className="in pg">
        <div className="head"><h1>New invoice</h1></div>
        <div className="card"><p className="mu" role="status">Invoice creation is temporarily unavailable. Please try again later.</p></div>
      </div>
    );
  }
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (!account) await connect();
      const c = await writer();
      const hold = f.escrow ? Math.floor(Number(f.hold) * 86400) : 0;
      const tx = await c.createInvoice(t.address, parseUnits(f.amount, t.decimals), f.memo, 0, f.escrow, hold);
      const rc = await tx.wait();
      const log = rc.logs.map((l) => { try { return c.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === "InvoiceCreated");
      await supabase.from("invoices").insert({ user_id: user.id, contract: KEY, chain_id: Number(log.args.id), tx_hash: tx.hash });
      location.hash = "/pay/" + log.args.id;
    });
  };
  return (
    <div className="in pg"><div className="head"><h1>New invoice</h1></div>
      <div className="two">
        <form className="card" onSubmit={submit}>
          <label>Description<input required maxLength={140} value={f.memo} onChange={set("memo")} /></label>
          <div className="g2">
            <label>Amount<input required type="number" min="0" step="any" value={f.amount} onChange={set("amount")} /></label>
            <label>Currency<select value={f.token} onChange={set("token")}>{TOKENS.map((x, i) => <option key={x.symbol} value={i}>{x.symbol}</option>)}</select></label>
          </div>
          <label className="ck"><input type="checkbox" checked={f.escrow} onChange={set("escrow")} /> Escrow</label>
          {f.escrow && <label>Auto-release after (days)<input type="number" min="0.01" step="any" value={f.hold} onChange={set("hold")} /></label>}
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? "Confirm in wallet…" : "Create invoice"}</button>
        </form>
        <div className="card"><p className="mu" style={{ margin: 0 }}>Preview</p><h2 style={{ margin: "6px 0" }}>{f.memo || "Description"}</h2><div className="amt">{f.amount || "0"} {t.symbol}</div></div>
      </div>
    </div>
  );
}

function Pay({ id, account, connect }) {
  const [inv, setInv] = useState(null);
  const [missing, setMissing] = useState(false);
  const [tx, setTx] = useState(null);
  const [copied, setCopied] = useState(false);
  const { busy, err, run } = useTx();
  const load = useCallback(() => {
    if (!CONTRACT_CONFIGURED) {
      setMissing(true);
      return Promise.resolve();
    }
    return reader.getInvoice(id).then(setInv).catch(() => setMissing(true));
  }, [id]);
  useEffect(() => {
    setInv(null); setMissing(false); load();
    supabase?.from("invoices").select("tx_hash").eq("contract", KEY).eq("chain_id", id).maybeSingle().then(({ data }) => setTx(data?.tx_hash || null));
  }, [load, id]);
  if (missing) return (
    <div className="in pg">
      <div className="card pay">
        <h1>{CONTRACT_CONFIGURED ? "Not found" : "Invoice unavailable"}</h1>
        {!CONTRACT_CONFIGURED && <p className="mu">This payment page is temporarily unavailable. Please contact the invoice sender.</p>}
      </div>
    </div>
  );
  if (!inv) return <div className="in pg"><p className="mu">Loading…</p></div>;

  const t = tokenOf(inv.token), s = Number(inv.status);
  const isM = same(account, inv.merchant), isP = same(account, inv.payer);
  const unlock = Number(inv.paidAt) + Number(inv.releaseAfter);
  const amount = formatUnits(inv.amount, t.decimals);
  const link = location.origin + location.pathname + "#/pay/" + id;
  const q = qrcode(0, "M"); q.addData(link); q.make();
  const wa = "https://wa.me/?text=" + encodeURIComponent(`Invoice #${id}: ${inv.memo} - ${amount} ${t.symbol}\n${link}`);

  const pay = () => run(async () => {
    if (!account) await connect();
    const c = await writer();
    if (inv.token === ZeroAddress) await (await c.pay(id, { value: inv.amount })).wait();
    else {
      const signer = c.runner;
      const erc = new Contract(inv.token, ERC20_ABI, signer);
      if ((await erc.allowance(await signer.getAddress(), CONTRACT)) < inv.amount) await (await erc.approve(CONTRACT, inv.amount)).wait();
      await (await c.pay(id)).wait();
    }
    load();
  });
  const act = (name) => () => run(async () => { const c = await writer(); await (await c[name](id)).wait(); load(); });
  const paidAt = new Date(Number(inv.paidAt) * 1000).toLocaleString();

  return (
    <div className="in pg"><div className="card pay">
      <div className="mer"><div style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="av"></span><b>Invoice #{String(id)}</b></div><span className={"badge b" + s}>{ST[s]}</span></div>
      <div className="mu">{inv.memo}</div><div className="amt">{amount} {t.symbol}</div>
      <div className="kv"><span>Payment</span><span>{inv.escrow ? "Escrow" : "Direct"}</span></div>
      {err && <p className="err" role="alert">{err}</p>}
      <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
        {s === 0 && !isM && (account ? <button className="btn w" disabled={busy} onClick={pay}>{busy ? "Confirm in wallet…" : `Pay ${amount} ${t.symbol}`}</button> : <button className="btn w" onClick={() => run(connect)}>Connect wallet to pay</button>)}
        {s === 0 && isM && <button className="btn out w" disabled={busy} onClick={act("cancel")}>Cancel</button>}
        {s === 2 && isP && <button className="btn w" disabled={busy} onClick={act("release")}>Confirm delivery</button>}
        {s === 2 && isM && <button className="btn w" disabled={busy || Date.now() / 1000 < unlock} onClick={act("claimAfterTimeout")}>Claim funds</button>}
        {s === 2 && isM && <button className="btn out w" disabled={busy} onClick={act("refund")}>Refund buyer</button>}
      </div>
      <ul className="tl">
        <li className="on">Created</li>
        {s >= 1 && s <= 4 && <li className="on">Payment confirmed <span className="mu">{paidAt}</span></li>}
        {s === 3 && <li className="on">Released to merchant</li>}{s === 4 && <li className="on">Refunded to buyer</li>}{s === 5 && <li className="on">Cancelled</li>}
        {s === 0 && <li>Waiting for payment</li>}
        {s === 2 && <li>Waiting for buyer <span className="cd">{new Date(unlock * 1000).toLocaleDateString()}</span></li>}
      </ul>
      <div className="qr"><div dangerouslySetInnerHTML={{ __html: q.createSvgTag({ scalable: true }) }} /><b>Scan to pay</b></div>
      <div className="acts noprint">
        <button className="btn out" onClick={() => { navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button>
        <a className="btn out" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
        <button className="btn out" onClick={() => print()}>Print</button>
      </div>
      <p className="noprint" style={{ textAlign: "center", margin: "14px 0 0" }}>
        <a style={{ color: "var(--acc)" }} href={tx ? `${CHAIN.explorer}/tx/${tx}` : `${CHAIN.explorer}/address/${CONTRACT}`} target="_blank" rel="noreferrer">{tx ? "View transaction" : "View contract"}</a>
      </p>
    </div></div>
  );
}
