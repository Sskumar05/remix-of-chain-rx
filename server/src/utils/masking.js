export function maskDisplayName(name) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) return "Verified Customer";
  return trimmed
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? "*" : `${part[0]}${"*".repeat(Math.min(part.length - 1, 4))}`))
    .join(" ");
}
