import { useEffect, useState, type CSSProperties } from "react";
import { useHostLocation, useHostNavigation, usePluginData } from "@paperclipai/plugin-sdk/ui";
import type { PluginPageProps, PluginWidgetProps } from "@paperclipai/plugin-sdk/ui";
import { addDays, dayKey, dayStart, isImage, shift, timeOf, visibleDays, type Post, type View } from "./calendar.js";

type Data = { configured: boolean; site: string | null; posts: Post[] };

const ROUTE = "/lich-dang-bai";
const REFRESH_MS = 60_000;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const COLORS = ["#2563eb", "#d97706", "#059669", "#9333ea", "#db2777", "#0891b2"];
// icon: nét vẽ bên trong vòng tròn chung, nên mọi trạng thái có icon bằng nhau.
const STATES: Record<string, { label: string; icon: string; color: string }> = {
  DRAFT: { label: "Nháp", icon: "M8 12h.01M12 12h.01M16 12h.01", color: "#6b7280" },
  QUEUE: { label: "Chờ đăng", icon: "M12 7v5l3 2", color: "#2563eb" },
  PUBLISHED: { label: "Đã đăng", icon: "M8 12.5l3 3 5.5-6.5", color: "#059669" },
  ERROR: { label: "Lỗi", icon: "M12 7v6M12 16.5h.01", color: "#dc2626" },
};
const stateOf = (state: string) => STATES[state] ?? { label: state, icon: "", color: "#6b7280" };

const muted: CSSProperties = { color: "var(--muted-foreground)" };
const border = "1px solid var(--border)";
const button: CSSProperties = {
  border, borderRadius: 8, padding: "6px 12px", fontSize: 13, background: "transparent", color: "inherit", cursor: "pointer",
};
const dateLabel = (key: string) => key.split("-").reverse().join("/");

function usePosts(companyId: string | null | undefined, from: string, to: string) {
  const result = usePluginData<Data>("posts", {
    companyId,
    from: new Date(dayStart(from)).toISOString(),
    to: new Date(dayStart(to)).toISOString(),
  });
  const { refresh } = result;
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);
  return result;
}

function StateIcon({ state, size, label }: { state: string; size: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ display: "inline-block", flexShrink: 0, verticalAlign: "-2px" }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {label ? <title>{label}</title> : null}
      <circle cx="12" cy="12" r="10" /><path d={stateOf(state).icon} />
    </svg>
  );
}

function Badge({ state }: { state: string }) {
  const s = stateOf(state);
  return (
    <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", color: "#fff", background: s.color, borderRadius: 999, padding: "1px 8px" }}>
      <StateIcon state={state} size={12} /> {s.label}
    </span>
  );
}

function Channel({ post }: { post: Post }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
      {post.logoUrl ? <img src={post.logoUrl} alt={post.network} title={post.network} width={16} height={16} style={{ borderRadius: 3, flexShrink: 0 }} /> : null}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{post.channel}</span>
    </span>
  );
}

function Notice({ data, error, refresh }: { data: Data | null; error: { message: string } | null; refresh(): void }) {
  if (error) {
    return (
      <div role="alert" style={{ border: "1px solid #dc2626", borderRadius: 8, padding: 12, fontSize: 13 }}>
        Chưa lấy được bài từ Postiz: {error.message}{" "}
        <button type="button" style={button} onClick={refresh}>Thử lại</button>
      </div>
    );
  }
  if (data && !data.configured) {
    return <div role="alert" style={{ border, borderRadius: 8, padding: 12, fontSize: 13 }}>Chưa có địa chỉ hoặc khoá API Postiz. Nhập ở phần cài đặt của plugin này.</div>;
  }
  return null;
}

function PostMedia({ companyId, post }: { companyId: string | null | undefined; post: Post }) {
  const { data, loading, error, refresh } = usePluginData<string[]>("media", { companyId, postId: post.id });
  if (error) {
    return <div role="alert" style={{ fontSize: 13 }}>Chưa lấy được ảnh: {error.message} <button type="button" style={button} onClick={refresh}>Thử lại</button></div>;
  }
  if (loading || !data) return <span style={{ ...muted, fontSize: 13 }}>Đang tải ảnh…</span>;
  if (!data.length) return <span style={{ ...muted, fontSize: 13 }}>Bài này không có ảnh.</span>;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {data.map((url, i) => (
        <a key={url} href={url} target="_blank" rel="noreferrer" title="Mở cỡ đầy đủ" style={isImage(url) ? undefined : { ...button, textDecoration: "none" }}>
          {/* CSP của Paperclip chặn video từ tên miền khác, nên tệp không phải ảnh chỉ hiện link. */}
          {isImage(url)
            ? <img src={url} alt={`Ảnh ${i + 1} của bài`} style={{ display: "block", maxWidth: "100%", maxHeight: 420, borderRadius: 8, border }} />
            : `Mở tệp ${i + 1} (video hoặc tài liệu) ↗`}
        </a>
      ))}
    </div>
  );
}

function PostDetail({ companyId, post, onClose }: { companyId: string | null | undefined; post: Post; onClose(): void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <section aria-label="Nội dung bài" style={{ border, borderRadius: 12, padding: 16, background: "var(--card)", display: "grid", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Badge state={post.state} />
        <strong style={{ fontSize: 14 }}>{timeOf(post.at)} ngày {dateLabel(dayKey(post.at))}</strong>
        <span style={{ ...muted, fontSize: 13, minWidth: 0 }}><Channel post={post} /></span>
        <button type="button" autoFocus style={{ ...button, marginLeft: "auto" }} onClick={onClose}>Đóng</button>
      </div>
      <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 14, lineHeight: 1.6, maxHeight: 360, overflowY: "auto" }}>{post.text}</div>
      <PostMedia companyId={companyId} post={post} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <a style={{ ...button, textDecoration: "none" }} href={post.previewUrl} target="_blank" rel="noreferrer">Xem trong Postiz ↗</a>
        {post.publishedUrl ? <a style={{ ...button, textDecoration: "none" }} href={post.publishedUrl} target="_blank" rel="noreferrer">Mở bài đã đăng ↗</a> : null}
      </div>
    </section>
  );
}

export function CalendarPage({ context }: PluginPageProps) {
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(() => dayKey(Date.now()));
  const [openId, setOpenId] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const days = visibleDays(view, anchor);
  const last = days[days.length - 1]!;
  const { data, loading, error, refresh } = usePosts(context.companyId, days[0]!, addDays(last, 1));

  const posts = data?.posts ?? [];
  const channels = [...new Map(posts.map((p) => [p.channelId, p])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const colorOf = (id: string) => COLORS[channels.findIndex(([key]) => key === id) % COLORS.length];
  const shown = posts.filter((p) => !hidden.includes(p.channelId));
  const open = posts.find((p) => p.id === openId);
  const today = dayKey(Date.now());

  return (
    <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <h1 style={{ fontSize: 20, fontWeight: 600, marginRight: "auto" }}>
          {view === "month" ? `Tháng ${anchor.slice(5, 7)}/${anchor.slice(0, 4)}` : `${dateLabel(days[0]!)} – ${dateLabel(last)}`}
          {loading ? <span style={{ ...muted, fontSize: 13, fontWeight: 400 }}> Đang tải…</span> : null}
        </h1>
        <button type="button" style={button} aria-label={view === "month" ? "Tháng trước" : "Tuần trước"} onClick={() => setAnchor(shift(view, anchor, -1))}>←</button>
        <button type="button" style={button} onClick={() => setAnchor(today)}>Hôm nay</button>
        <button type="button" style={button} aria-label={view === "month" ? "Tháng sau" : "Tuần sau"} onClick={() => setAnchor(shift(view, anchor, 1))}>→</button>
        {(["week", "month"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} style={{ ...button, background: view === v ? "var(--accent)" : "transparent" }} onClick={() => setView(v)}>
            {v === "week" ? "Tuần" : "Tháng"}
          </button>
        ))}
        {data?.site ? <a style={{ ...button, textDecoration: "none" }} href={data.site} target="_blank" rel="noreferrer">Mở Postiz ↗</a> : null}
      </header>

      <Notice data={data} error={error} refresh={refresh} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {channels.map(([id, post]) => {
          const on = !hidden.includes(id);
          return (
            <button key={id} type="button" aria-pressed={on} style={{ ...button, display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", opacity: on ? 1 : 0.45 }} onClick={() => setHidden(on ? [...hidden, id] : hidden.filter((x) => x !== id))}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, flexShrink: 0, background: colorOf(id) }} />
              <Channel post={post} />
            </button>
          );
        })}
      </div>

      {open ? <PostDetail key={open.id} companyId={context.companyId} post={open} onClose={() => setOpenId(null)} /> : null}

      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(120px, 1fr))", minWidth: 840, borderTop: border, borderLeft: border }}>
          {WEEKDAYS.map((name) => <div key={name} style={{ ...muted, fontSize: 12, fontWeight: 600, padding: "6px 8px", borderRight: border, borderBottom: border }}>{name}</div>)}
          {days.map((day) => (
            <div key={day} style={{ minHeight: view === "week" ? 320 : 104, padding: 6, borderRight: border, borderBottom: border, display: "flex", flexDirection: "column", gap: 4, minWidth: 0, background: day === today ? "var(--accent)" : "transparent" }}>
              <span aria-current={day === today ? "date" : undefined} style={{ fontSize: 12, fontWeight: day === today ? 700 : 400, ...(view === "month" && day.slice(0, 7) !== anchor.slice(0, 7) ? muted : {}) }}>
                {day.slice(8)}/{day.slice(5, 7)}
              </span>
              {shown.filter((p) => dayKey(p.at) === day).map((p) => {
                const s = stateOf(p.state);
                return (
                  <button key={p.id} type="button" title={`${s.label} · ${p.channel} · ${p.network}`} onClick={() => setOpenId(p.id)}
                    style={{ textAlign: "left", fontSize: 12, lineHeight: 1.4, padding: "4px 6px", borderRadius: 6, border: p.state === "ERROR" ? "1px solid #dc2626" : border, borderLeft: `4px solid ${colorOf(p.channelId)}`, background: "var(--card)", color: "inherit", cursor: "pointer", minWidth: 0 }}>
                    <span style={{ display: "block" }}><strong>{timeOf(p.at)}</strong> <span style={{ color: s.color, fontWeight: 600 }}><StateIcon state={p.state} size={12} /> {s.label}</span></span>
                    <span style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: view === "week" ? 5 : 2, overflow: "hidden", overflowWrap: "anywhere" }}>{p.text}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p style={{ ...muted, fontSize: 12 }}>Giờ Việt Nam. Tự cập nhật mỗi phút.</p>
    </div>
  );
}

export function DashboardWidget({ context }: PluginWidgetProps) {
  const nav = useHostNavigation();
  // Dashboard không truyền companyPrefix cho widget, nên lấy từ địa chỉ trang (/MOH/dashboard).
  const prefix = useHostLocation().pathname.split("/")[1];
  const today = dayKey(Date.now());
  const { data, loading, error, refresh } = usePosts(context.companyId, addDays(today, -7), addDays(today, 15));
  const posts = data?.posts ?? [];
  const failed = posts.filter((p) => p.state === "ERROR");
  // Bài đã đăng hoặc lỗi gần nhất, rồi tới các bài sắp lên. Bài nháp chỉ xem ở trang lịch.
  const listed = [
    ...posts.filter((p) => p.state === "PUBLISHED" || p.state === "ERROR").slice(-3),
    ...posts.filter((p) => p.state === "QUEUE").slice(0, 4),
  ];
  return (
    <div style={{ display: "grid", gap: 10, fontSize: 13 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong>Lịch đăng bài</strong>
        <a {...nav.linkProps(`/${prefix}${ROUTE}`)} style={{ textDecoration: "underline" }}>Xem lịch</a>
      </div>
      <Notice data={data} error={error} refresh={refresh} />
      {loading && !data ? <span style={muted}>Đang tải…</span> : null}
      {data?.configured && !error ? (
        <>
          {failed.length ? <span style={{ color: "#dc2626", fontWeight: 600 }}>! {failed.length} bài lỗi từ 7 ngày trước tới nay</span> : null}
          {listed.length ? listed.map((p) => (
            <a key={p.id} href={p.previewUrl} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "none", minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 8, ...muted }}>
                <span style={{ display: "inline-flex", color: stateOf(p.state).color }}><StateIcon state={p.state} size={16} label={stateOf(p.state).label} /></span>
                <span style={{ whiteSpace: "nowrap" }}>{timeOf(p.at)} {dateLabel(dayKey(p.at)).slice(0, 5)}</span>
                <Channel post={p} />
              </span>
              <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.text}</span>
            </a>
          )) : <span style={muted}>Không có bài nào trong 7 ngày qua và 14 ngày tới.</span>}
        </>
      ) : null}
    </div>
  );
}

export function ToolbarButton() {
  const nav = useHostNavigation();
  const active = useHostLocation().pathname.endsWith(ROUTE);
  return (
    <a {...nav.linkProps(ROUTE)} aria-current={active ? "page" : undefined}
      style={{ ...button, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", textDecoration: "none", whiteSpace: "nowrap", background: active ? "var(--accent)" : "transparent" }}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      Lịch đăng bài
    </a>
  );
}
