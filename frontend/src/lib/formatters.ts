const currencyFormatters = new Map<string, Intl.NumberFormat>();

export function getCurrencyFormatter(currency = "BOB"): Intl.NumberFormat {
  const key = currency.toUpperCase();
  let formatter = currencyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("es-BO", {
      style: "currency",
      currency: key,
      maximumFractionDigits: 0,
    });
    currencyFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatCurrency(amount: number, currency = "BOB"): string {
  return getCurrencyFormatter(currency).format(amount);
}
