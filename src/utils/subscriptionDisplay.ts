/**
 * Yıllık abonelikte ayda birim fiyat (App Store “price per unit if appropriate”).
 */
export function formatMonthlyEquivalentYearly(product: {
  price: string;
  currency: string;
}): string | null {
  const raw = String(product.price ?? '').replace(',', '.');
  const n = parseFloat(raw);
  if (Number.isNaN(n) || n <= 0) return null;
  const perMonth = n / 12;
  const cur = (product.currency || '').trim();
  return cur ? `${cur} ${perMonth.toFixed(2)}` : perMonth.toFixed(2);
}
