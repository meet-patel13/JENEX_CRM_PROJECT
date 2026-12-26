// Catalog products retain their ID. Inquiry-only products use their category and name.
export function productLineKey(line) {
  return JSON.stringify([
    line.product || '',
    ...(line.product ? [] : [line.category || '', line.productName || '']),
    line.variant || '',
    line.unit || '',
  ]);
}
