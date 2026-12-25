import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "moha.postiz-calendar",
  apiVersion: 1,
  version: "0.4.1",
  displayName: "Lịch đăng bài",
  description: "Lịch và trạng thái các bài mạng xã hội trong Postiz (chỉ xem).",
  author: "MOHA Software",
  categories: ["ui", "connector"],
  capabilities: [
    "http.outbound",
    "secrets.read-ref",
    "ui.page.register",
    "ui.action.register",
    "ui.dashboardWidget.register",
  ],
  entrypoints: { worker: "./dist/worker.js", ui: "./dist/ui" },
  instanceConfigSchema: {
    type: "object",
    properties: {
      postizUrl: {
        type: "string",
        title: "Địa chỉ Postiz",
        description: "Ví dụ: https://postiz.example.com",
      },
      apiKey: {
        type: "string",
        format: "secret-ref",
        title: "Khoá API Postiz",
        description: "Lấy trong Postiz: Settings, Public API. Được lưu thành secret của company.",
      },
    },
    required: ["postizUrl", "apiKey"],
  },
  ui: {
    slots: [
      { type: "page", id: "calendar-page", displayName: "Lịch đăng bài", exportName: "CalendarPage", routePath: "lich-dang-bai" },
      // Menu kiểu Coordinator không có slot sidebar cho plugin; thanh trên cùng thì có ở mọi trang.
      { type: "globalToolbarButton", id: "calendar-button", displayName: "Lịch đăng bài", exportName: "ToolbarButton" },
      { type: "dashboardWidget", id: "calendar-widget", displayName: "Lịch đăng bài", exportName: "DashboardWidget" },
    ],
  },
};

export default manifest;
