export const defaultTabOrder = ["profile", "chess", "4-player-chess", "practice", "rankings", "learn"];

export function normalizeTabOrder(order) {
  const saved = Array.isArray(order) ? order : [];
  return [...new Set([...saved.filter(tab => defaultTabOrder.includes(tab)), ...defaultTabOrder])];
}
