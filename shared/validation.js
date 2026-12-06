export class TaskInputError extends Error {}
export const limits = {
  username: 80,
  title: 200,
  module: 100,
  description: 4000,
  notes: 4000,
  hours: 10000,
  subtasks: 40,
};
export function fieldsOnly(value, keys) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  ) {
    throw new TaskInputError("The request contains an unexpected field or format.");
  }
}
export function plainText(value, label, limit, required = true) {
  if (typeof value !== "string" || (required && !value.trim()) || value.length > limit) {
    throw new TaskInputError(`Enter ${label} using up to ${limit} characters.`);
  }
  return value.trim();
}
export function studyHours(value, optional = false) {
  if (optional && value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > limits.hours ||
    Number(value.toFixed(2)) !== value
  ) {
    throw new TaskInputError("Enter 0 to 10,000 hours with up to two decimal places.");
  }
  return value;
}
