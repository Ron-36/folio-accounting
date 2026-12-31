import type { Row } from "./model";
export const treatment = [
  "Registered business – Regular",
  "Registered business – Composition",
  "Unregistered business",
  "Consumer",
  "Overseas",
  "Special Economic Zone",
  "Deemed export",
  "Tax deductor",
  "SEZ developer",
];
export const addressKeys = [
  "Attention",
  "Country",
  "Street 1",
  "Street 2",
  "City",
  "State",
  "PIN code",
  "Phone",
  "Fax",
];
export const address = (r: Row, side: string) =>
  addressKeys
    .slice(0, 7)
    .map((k) => r[side + " " + k])
    .filter(Boolean)
    .join(", ") ||
  r[side === "Billing" ? "Address" : "Shipping address"] ||
  "";
export const vendorFields = [
  "Salutation",
  "First name",
  "Last name",
  "Company name",
  "Mobile",
  "Work code",
  "Mobile code",
  "GST treatment",
  "Legal name",
  "Trade name",
  "State",
  "PAN",
  "MSME",
  "Udyam number",
  "Opening balance",
  "Date",
  "Shipping address",
  "Contacts",
  "Bank",
  "Account holder",
  "Account number",
  "IFSC",
  "Custom fields",
  "Reporting tags",
  "Remarks",
  ...["Billing", "Shipping"].flatMap((s) =>
    addressKeys.map((k) => s + " " + k),
  ),
]
  .map((k) => k + "?")
  .join(",");
export const expenseAccounts = ["Purchases", "Expenses"];
export const modes = ["Tax exclusive", "Tax inclusive"];
export const discountModes = ["Transaction discount", "Line discount"];
