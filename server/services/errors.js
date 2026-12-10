export function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
