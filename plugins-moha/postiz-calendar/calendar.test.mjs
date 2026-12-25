import assert from "node:assert/strict";
import test from "node:test";
import { addDays, dayKey, isImage, mediaUrls, plainText, shift, timeOf, toPost, visibleDays } from "./src/calendar.ts";

test("bài 23:00 UTC thuộc ngày hôm sau theo giờ Việt Nam", () => {
  assert.equal(dayKey("2026-12-31T23:00:00.000Z"), "2027-01-01");
  assert.equal(timeOf("2026-12-31T23:00:00.000Z"), "06:00");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("lưới ngày bắt đầu thứ Hai và phủ hết tháng", () => {
  assert.deepEqual(visibleDays("week", "2026-12-27"), ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
  const month = visibleDays("month", "2026-12-25");
  assert.equal(month[0], "2026-11-30");
  assert.equal(month.at(-1), "2027-01-03");
  assert.equal(visibleDays("month", "2027-02-10").length, 28);
});

test("chuyển tháng không nhảy cóc ở ngày 31 và qua năm", () => {
  assert.equal(shift("month", "2027-01-31", 1), "2027-02-01");
  assert.equal(shift("month", "2026-12-25", 1), "2027-01-01");
});

test("bỏ thẻ HTML, giữ chữ và dấu nhỏ hơn", () => {
  assert.equal(plainText("<p>A &amp; B</p><p>1 < 2</p>"), "A & B\n1 < 2");
  assert.equal(plainText("&amp;lt;"), "&lt;");
});

test("không nhận link lạ từ dữ liệu Postiz", () => {
  const post = toPost({ id: "x", publishDate: "2026-12-25T00:00:00.000Z", state: "PUBLISHED", content: "a", releaseURL: "javascript:alert(1)" }, "https://p.example");
  assert.equal(post.publishedUrl, null);
  assert.equal(post.previewUrl, "https://p.example/p/x");
});

test("đọc ảnh từ chuỗi JSON, bỏ link không phải https", () => {
  const image = JSON.stringify([{ path: "https://m.example/a.png" }, { path: "javascript:alert(1)" }]);
  assert.deepEqual(mediaUrls([{ image }, { image: null }, { image: "" }, { image: [{ path: "https://m.example/b.mp4" }] }]), ["https://m.example/a.png", "https://m.example/b.mp4"]);
  assert.equal(isImage("https://m.example/a.PNG?x=1"), true);
  assert.equal(isImage("https://m.example/b.mp4"), false);
});

test("logo và tên mạng lấy theo kênh Postiz", () => {
  const of = (integration) => toPost({ id: "x", publishDate: "2026-12-25T00:00:00.000Z", integration }, "https://p.example");
  const page = of({ name: "MOHA", providerIdentifier: "linkedin-page" });
  assert.deepEqual([page.channel, page.network, page.logoUrl], ["MOHA", "LinkedIn", "https://p.example/icons/platforms/linkedin-page.png"]);
  assert.equal(of({ name: "A", providerIdentifier: "threads" }).network, "Threads");
  assert.equal(of(undefined).logoUrl, null);
});
