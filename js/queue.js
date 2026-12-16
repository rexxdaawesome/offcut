// Hand-off from site pages to the editor through localStorage.
export function queue(key, item, same = (a, b) => JSON.stringify(a) === JSON.stringify(b)) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    if (!list.some((x) => same(x, item))) list.push(item);
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch { return false; }
}
export function take(key) {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); localStorage.removeItem(key); return v; } catch { return []; }
}
