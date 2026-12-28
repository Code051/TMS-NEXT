import { useCallback, useEffect, useState, type FormEvent } from "react";

type Role = "user" | "admin" | "super_admin";
type User = { id: string; email: string; displayName: string; role: Role };
type Tokens = { accessToken: string; refreshToken: string; expiresIn: number; user: User };
type Overview = { totalUsers: number; totalNodes: number; onlineNodes: number; activeSubscriptions: number };
type NodeRecord = { id: string; code: string; displayName: string; regionCode: string; status: string; endpointHost: string | null };

const apiBase = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ?? "";
async function api<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBase}${path}`, { ...init, headers });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(payload?.error?.message ?? `خطای سرور (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [nodes, setNodes] = useState<NodeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [nodeCode, setNodeCode] = useState("");
  const [nodeName, setNodeName] = useState("");
  const [regionCode, setRegionCode] = useState("EU");
  const [endpointHost, setEndpointHost] = useState("");

  const loadDashboard = useCallback(async (accessToken: string) => {
    const [overviewResult, nodeResult] = await Promise.all([
      api<{ overview: Overview }>("/v1/admin/overview", {}, accessToken),
      api<{ nodes: NodeRecord[] }>("/v1/admin/nodes", {}, accessToken)
    ]);
    setOverview(overviewResult.overview);
    setNodes(nodeResult.nodes);
  }, []);

  useEffect(() => {
    if (!tokens) return;
    void loadDashboard(tokens.accessToken).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "دریافت اطلاعات ناموفق بود.");
    });
  }, [tokens, loadDashboard]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true); setError(""); setSuccess("");
    try {
      const result = await api<Tokens>("/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      if (result.user.role !== "admin" && result.user.role !== "super_admin") {
        setError("این حساب دسترسی مدیریت ندارد.");
        return;
      }
      setTokens(result);
      setSuccess("ورود امن انجام شد.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ورود انجام نشد.");
    } finally { setLoading(false); }
  }

  async function handleCreateNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tokens) return;
    setLoading(true); setError(""); setSuccess("");
    try {
      await api("/v1/admin/nodes", {
        method: "POST",
        body: JSON.stringify({
          code: nodeCode, displayName: nodeName, regionCode,
          ...(endpointHost.trim() ? { endpointHost: endpointHost.trim() } : {})
        })
      }, tokens.accessToken);
      setNodeCode(""); setNodeName(""); setEndpointHost("");
      await loadDashboard(tokens.accessToken);
      setSuccess("سرور جدید با وضعیت «در حال آماده‌سازی» ثبت شد.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ثبت سرور انجام نشد.");
    } finally { setLoading(false); }
  }

  async function handleLogout() {
    if (tokens) {
      try {
        await api("/v1/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken: tokens.refreshToken }) });
      } catch { /* Local sign-out must still complete. */ }
    }
    setTokens(null); setOverview(null); setNodes([]); setPassword(""); setSuccess("از حساب خارج شدید.");
  }

  if (!tokens) {
    return <main className="auth-shell">
      <div className="auth-glow" />
      <section className="auth-card">
        <div className="brand-mark">T<span>•</span></div>
        <p className="eyebrow">SECURE NETWORK CONTROL</p>
        <h1>مرکز فرماندهی <em>NEXT</em></h1>
        <p className="muted">برای ورود به پنل مدیریت، ایمیل و رمز عبور حساب مدیر را وارد کنید.</p>
        <form onSubmit={handleLogin} className="auth-form">
          <label>ایمیل سازمانی<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@example.com" required /></label>
          <label>رمز عبور<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="حداقل ۱۲ کاراکتر" required /></label>
          <button className="primary-button" disabled={loading}>{loading ? "در حال بررسی..." : "ورود به پنل"} <span>←</span></button>
        </form>
        {error && <p className="notice error">{error}</p>}
        {success && <p className="notice success">{success}</p>}
        <div className="auth-foot"><span className="pulse" /> اتصال امن · احراز هویت ایمیل و رمز</div>
      </section>
      <footer>© 2026 TMS NEXT · CONTROL PLANE</footer>
    </main>;
  }

  return <main className="dashboard-shell">
    <aside className="sidebar">
      <div className="brand-row"><div className="brand-small">T<span>•</span></div><div><strong>TMS NEXT</strong><small>CONTROL CENTER</small></div></div>
      <div className="side-label">مدیریت شبکه</div>
      <a className="nav-item active" href="#overview"><span>◈</span> نمای کلی</a>
      <a className="nav-item" href="#nodes"><span>⌘</span> سرورها و نودها</a>
      <div className="sidebar-bottom">
        <div className="operator"><div className="avatar">{tokens.user.displayName.slice(0, 1)}</div><div><strong>{tokens.user.displayName}</strong><small>{tokens.user.role === "super_admin" ? "مدیر ارشد" : "مدیر سیستم"}</small></div></div>
        <button className="logout-button" onClick={handleLogout}>خروج از حساب ↗</button>
      </div>
    </aside>
    <section className="main-content" id="overview">
      <header className="topbar"><div><p className="eyebrow">NETWORK INTELLIGENCE / OVERVIEW</p><h1>نمای کلی سیستم</h1></div><div className="top-status"><span className="pulse" /> پنل فعال <span className="divider-v" /> <small>{tokens.user.email}</small></div></header>
      {error && <p className="notice error">{error}</p>}
      {success && <p className="notice success">{success}</p>}
      <div className="welcome-strip"><div><span className="eyebrow">خوش آمدید</span><h2>{tokens.user.displayName}، شبکه تحت کنترل شماست.</h2><p>وضعیت زیرساخت و ظرفیت سرویس را از یک نقطه مدیریت کنید.</p></div><div className="orb"><span>NX</span></div></div>
      <div className="metrics-grid">
        <Metric label="کل کاربران" value={overview?.totalUsers} icon="◉" />
        <Metric label="کل سرورها" value={overview?.totalNodes} icon="⌘" />
        <Metric label="سرورهای آنلاین" value={overview?.onlineNodes} icon="⌁" />
        <Metric label="اشتراک‌های فعال" value={overview?.activeSubscriptions} icon="◇" />
      </div>
      <section className="panel" id="nodes">
        <div className="panel-heading"><div><span className="eyebrow">INFRASTRUCTURE</span><h2>مدیریت سرورها</h2></div><span className="count-chip">{nodes.length} سرور</span></div>
        <form className="node-form" onSubmit={handleCreateNode}>
          <label>شناسه سرور<input value={nodeCode} onChange={e => setNodeCode(e.target.value)} placeholder="eu-central-01" required minLength={2} maxLength={64} /></label>
          <label>نام نمایشی<input value={nodeName} onChange={e => setNodeName(e.target.value)} placeholder="فرانکفورت ۰۱" required minLength={2} /></label>
          <label>منطقه<input value={regionCode} onChange={e => setRegionCode(e.target.value.toUpperCase())} placeholder="EU" required maxLength={8} /></label>
          <label>آدرس میزبان <small>(اختیاری)</small><input value={endpointHost} onChange={e => setEndpointHost(e.target.value)} placeholder="vpn.example.com" /></label>
          <button className="primary-button" disabled={loading}>افزودن سرور <span>＋</span></button>
        </form>
        <div className="table-wrap"><table><thead><tr><th>سرور</th><th>شناسه</th><th>منطقه</th><th>آدرس</th><th>وضعیت</th></tr></thead><tbody>
          {nodes.length === 0 ? <tr><td colSpan={5} className="empty">هنوز سروری ثبت نشده است.</td></tr> : nodes.map(node => <tr key={node.id}><td>{node.displayName}</td><td className="mono">{node.code}</td><td><span className="region">{node.regionCode}</span></td><td className="mono">{node.endpointHost ?? "—"}</td><td><span className={`status ${node.status}`}>{node.status === "online" ? "آنلاین" : node.status === "provisioning" ? "در حال آماده‌سازی" : node.status === "maintenance" ? "تعمیرات" : "آفلاین"}</span></td></tr>)}
        </tbody></table></div>
      </section>
      <p className="disclaimer">وضعیت آنلاین تنها پس از اتصال Agent سرور و دریافت heartbeat معتبر ثبت می‌شود؛ ثبت نود به‌تنهایی به معنی آماده بودن تونل VPN نیست.</p>
    </section>
  </main>;
}

function Metric({ label, value, icon }: { label: string; value?: number; icon: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><b>{icon}</b></div><strong>{value === undefined ? "—" : value.toLocaleString("fa-IR")}</strong><small>داده زنده از پایگاه داده</small></article>;
}
