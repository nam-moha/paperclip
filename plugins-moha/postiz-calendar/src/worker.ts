import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";
import { DAY, mediaUrls, toPost } from "./calendar.js";

// Cloudflare chặn User-Agent mặc định của một số thư viện (lỗi 1010).
const USER_AGENT = "moha-paperclip-postiz/1.0";
const siteOf = (config: Record<string, unknown>) =>
  new URL(String(config.postizUrl)).origin;

const plugin = definePlugin({
  async setup(ctx) {
    ctx.data.register("posts", async (params) => {
      const companyId = String(params.companyId ?? "");
      const from = Date.parse(String(params.from));
      const to = Date.parse(String(params.to));
      if (!companyId) throw new Error("Thiếu companyId");
      if (!(to > from) || to - from > 62 * DAY) throw new Error("Khoảng ngày không hợp lệ");

      const config = await ctx.config.get(companyId);
      if (!config.apiKey || !config.postizUrl) return { configured: false, site: null, posts: [] };
      const site = siteOf(config);
      const key = await ctx.secrets.resolve(config.apiKey as never, { companyId, configPath: "apiKey" });

      const query = new URLSearchParams({
        startDate: new Date(from).toISOString(),
        endDate: new Date(to).toISOString(),
      });
      const res = await ctx.http.fetch(`${site}/api/public/v1/posts?${query}`, {
        headers: { Authorization: key, "User-Agent": USER_AGENT },
      });
      if (!res.ok) throw new Error(`Postiz trả lỗi ${res.status}`);
      const body = (await res.json()) as { posts?: unknown[] };
      if (!Array.isArray(body.posts)) throw new Error("Postiz trả dữ liệu lạ, không có danh sách bài");
      const posts = body.posts.map((raw) => toPost(raw, site)).sort((a, b) => a.at.localeCompare(b.at));
      return { configured: true, site, posts };
    });

    // API danh sách không kèm ảnh; API của trang xem trước thì có, và không cần khoá.
    ctx.data.register("media", async (params) => {
      const companyId = String(params.companyId ?? "");
      const postId = String(params.postId ?? "");
      if (!companyId || !/^[\w-]+$/.test(postId)) throw new Error("Thiếu companyId hoặc id bài");
      const site = siteOf(await ctx.config.get(companyId));
      const res = await ctx.http.fetch(`${site}/api/public/posts/${postId}`, { headers: { "User-Agent": USER_AGENT } });
      if (!res.ok) throw new Error(`Postiz trả lỗi ${res.status}`);
      const parts = await res.json();
      return mediaUrls(Array.isArray(parts) ? parts : []);
    });
  },
  async onHealth() {
    return { status: "ok", message: "Sẵn sàng" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
