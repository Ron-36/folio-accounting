import type { Row } from "./model";
export const states =
  "Andaman and Nicobar Islands|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal".split(
    "|",
  );
export const terms = [
  "Due on receipt",
  "Net 7",
  "Net 15",
  "Net 30",
  "Net 45",
  "Net 60",
  "Net 90",
  "Custom",
];
export function due(start: string, term: string) {
  if (!start) return "";
  return new Date(
    Date.parse(start) + (Number(term.split(" ")[1]) || 0) * 86400000,
  )
    .toISOString()
    .slice(0, 10);
}
export const categoriesGST = ["Non-taxable", "Out of scope", "Non-GST supply"];
export const gst = (n: string) => "GST" + n + " [" + n + "%]";
export const taxes = (rows: Row[]) => [
  ...categoriesGST.map((Name) => ({ Name, Rate: "0" })),
  ...[0, 5, 12, 18, 28].map((n) => ({ Name: gst(String(n)), Rate: String(n) })),
  ...rows
    .filter((x) => x.Type === "Taxes")
    .map((x) => ({ Name: x.Name, Rate: x.Rate })),
];
export function ready(rows: Row[]) {
  const c = rows.find((x) => x.Type === "Company profile");
  return !!(
    c?.Name?.trim() &&
    c.Email?.trim() &&
    c.Address?.trim() &&
    states.includes(c.State)
  );
}
export function setupCheck(rows: Row[], t: string) {
  if (!["Personal profile", "Company profile"].includes(t) && !ready(rows))
    throw Error("Complete your company profile first.");
}
export function supplyFor(c: Row, customer?: Row) {
  const state = customer?.["Place of supply"] || customer?.State;
  return state ? (state === c.State ? "Intra-state" : "Inter-state") : "";
}
