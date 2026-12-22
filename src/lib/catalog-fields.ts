export function validQuantity(quantity: string) {
  return /^[1-9]\d{0,14}$/.test(quantity);
}
