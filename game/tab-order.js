export const defaultTabOrder = ["profile", "chess", "practice", "rankings", "learn", "tools"];

export function normalizeTabOrder(order) {
  const saved = Array.isArray(order) ? order : [];
  return [...new Set([...saved.filter(tab => defaultTabOrder.includes(tab)), ...defaultTabOrder])];
}
