// Shared by the server action (validation) and the client (rendering). Order = picker order.
export const FEATURE_ICON_NAMES = [
  "toggle", "sparkles", "rocket", "flask", "zap", "bell", "mail", "card",
  "export", "cart", "users", "shield", "lock", "globe", "chat", "search",
  "chart", "bot", "palette", "gift", "star", "settings", "camera", "truck",
] as const;

export type FeatureIconName = (typeof FEATURE_ICON_NAMES)[number];
