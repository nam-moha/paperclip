export interface Post {
  id: string;
  at: string;
  state: string;
  text: string;
  channelId: string;
  channel: string;
  network: string;
  logoUrl: string | null;
  previewUrl: string;
  publishedUrl: string | null;
}

export const DAY = 86_400_000;
const VN_OFFSET = 7 * 3_600_000; // Việt Nam không có giờ mùa hè.

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const dayKey = (at: string | number) =>
  new Date(new Date(at).getTime() + VN_OFFSET).toISOString().slice(0, 10);

export const timeOf = (at: string) =>
  new Date(new Date(at).getTime() + VN_OFFSET).toISOString().slice(11, 16);

/** 0h giờ Việt Nam của một ngày. */
export const dayStart = (key: string) => Date.parse(`${key}T00:00:00+07:00`);

export const addDays = (key: string, days: number) => dayKey(dayStart(key) + days * DAY);

const monday = (key: string) => addDays(key, -((new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7));

export type View = "week" | "month";

/** Các ngày hiển thị: trọn tuần, thứ Hai đứng đầu. */
export function visibleDays(view: View, anchor: string): string[] {
  const first = monday(view === "week" ? anchor : `${anchor.slice(0, 7)}-01`);
  let count = 7;
  if (view === "month") {
    while (addDays(first, count).slice(0, 7) === anchor.slice(0, 7)) count += 7;
  }
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}

export function shift(view: View, anchor: string, step: 1 | -1): string {
  if (view === "week") return addDays(anchor, 7 * step);
  const [year, month] = anchor.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 10);
}

const PROVIDERS: Record<string, string> = {
  linkedin: "LinkedIn",
  "linkedin-page": "LinkedIn",
  facebook: "Facebook",
  "instagram-standalone": "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** Postiz có thể trả nội dung dạng HTML; giao diện chỉ hiện chữ thuần. */
export const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/(p|li|h\d)>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const httpsOrNull = (url: unknown) => (typeof url === "string" && /^https:\/\//.test(url) ? url : null);

/** Link ảnh, video của bài và các phần nối tiếp. Postiz lưu trường `image` dạng chuỗi JSON. */
export function mediaUrls(parts: any[]): string[] {
  return parts.flatMap((part) => {
    const media = typeof part.image === "string" ? JSON.parse(part.image || "[]") : part.image;
    return (Array.isArray(media) ? media : []).map((m) => httpsOrNull(m?.path)).filter((url) => url !== null);
  });
}

export const isImage = (url: string) => /\.(png|jpe?g|gif|webp|avif)$/i.test(new URL(url).pathname);

/** Chỉ giữ các trường giao diện cần, không đẩy cả bản ghi Postiz xuống trình duyệt. */
export function toPost(raw: any, site: string): Post {
  const provider = String(raw.integration?.providerIdentifier ?? "");
  return {
    id: String(raw.id),
    at: String(raw.publishDate),
    state: String(raw.state),
    text: plainText(String(raw.content ?? "")),
    channelId: String(raw.integration?.id ?? ""),
    channel: String(raw.integration?.name ?? "Không rõ kênh"),
    network: PROVIDERS[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1),
    // Postiz có sẵn logo cho mọi mạng nó hỗ trợ.
    logoUrl: provider ? `${site}/icons/platforms/${encodeURIComponent(provider)}.png` : null,
    previewUrl: `${site}/p/${encodeURIComponent(String(raw.id))}`,
    publishedUrl: httpsOrNull(raw.releaseURL),
  };
}
