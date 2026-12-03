export const defaultTabOrder = ["profile", "chess", "practice", "rankings", "learn"];

export function normalizeTabOrder(order) {
  const saved = Array.isArray(order) ? order : [];
  return [...new Set([...saved.filter(tab => defaultTabOrder.includes(tab)), ...defaultTabOrder])];
}
