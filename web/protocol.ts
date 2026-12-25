/** Thư trao đổi giữa giao diện và phần chạy ván, thay cho đường truyền tới máy chủ */
export type ToHost = { id: number; ev: string; data: Record<string, unknown> }
export type FromHost = { id: number; reply: unknown } | { ev: string; data?: unknown }
