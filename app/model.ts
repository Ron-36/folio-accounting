import { vendorFields, addressKeys } from "./purchase";
import { tax } from "./books";
export type Row = Record<string, string>;
export const sales = [
    "Customers",
    "Quotes",
    "Sales Orders",
    "Invoices",
    "Recurring Invoices",
    "Delivery Challans",
    "Payments Received",
    "Credit Notes",
  ],
  buying = [
    "Vendors",
    "Expenses",
    "Recurring Expenses",
    "Purchase Orders",
    "Bills",
    "Recurring Bills",
    "Payments Made",
    "Vendor Debit Notes",
    "Vendor Credits",
  ];
const contact = "Name,Email?,Phone?,GSTIN?,Address?,Payment terms?",
  repeat = "Frequency,End date?",
  payment = "Date,Amount,Method,Reference?",
  invoice = "Customer,Number,Date,Due date,Supply,Lines",
  bill = invoice.replace("Customer", "Vendor"),
  expense = "Vendor?,Date,Category,Amount,Method";
export const forms: Record<string, string> = {
  Journals: "Date,Number,Debit,Credit,Amount,Reason",
  Items:
    "Name,SKU?,Unit?,UQC?,Rate?,Kind?,Cost?,Opening stock?,Opening date?,Reorder level?,Tax %?,HSN/SAC?,Description?,Purchase description?,Preferred vendor?,Tax preference?",
  Taxes: "Name,Rate",
  Salespersons: "Name",
  "Inventory Adjustments": "Item,Date,Quantity change,Reason",
  Customers:
    contact +
    ",State?,Shipping address?,Place of supply?,GST treatment?,Default tax?,Customer type?,Salutation?,First name?,Last name?,Company name?,Work phone?,Language?,Communication?,PAN?,Contact persons?,Custom fields?,Reporting tags?,Remarks?,Work code?,Mobile code?,Tax preference?,Currency?,Opening balance?,Date?,Portal?,Attachments?," +
    ["Billing", "Shipping"]
      .flatMap((side) =>
        [...addressKeys, "Code"].map((k) => side + " " + k + "?"),
      )
      .join(","),
  Quotes: "Customer,Number,Date,Expiry date,Supply,Lines",
  "Sales Orders": "Customer,Number,Date,Delivery date?,Supply,Lines",
  Invoices:
    invoice +
    ",Terms?,Order number?,Salesperson?,Conditions?,Withholding?,Percent?,Adjustment?,Round?,File?",
  "Recurring Invoices": invoice + "," + repeat,
  "Delivery Challans": "Customer,Number,Date,Destination,Supply,Lines",
  "Payments Received": "Customer,Invoice?," + payment,
  "Credit Notes": "Customer,Invoice,Number,Date,Reason,Treatment?,Supply,Lines",
  Vendors: contact + "," + vendorFields,
  Expenses: expense,
  "Recurring Expenses": expense + "," + repeat,
  "Purchase Orders": "Vendor,Number,Date,Delivery date?,Supply,Lines",
  Bills:
    bill +
    ",Source,Destination,Terms,Order number?,Reverse?,Pricing,DiscountMode,Discount?,Withholding?,Percent?,Adjustment?,Attachments?,Custom fields?",
  "Recurring Bills": bill + "," + repeat,
  "Payments Made": "Vendor,Bill?," + payment,
  "Vendor Debit Notes": "Vendor,Bill,Number,Date,Reason,Treatment,Supply,Lines",
  "Vendor Credits":
    "Vendor,Bill,Number,Date,Reason,Treatment?,Supply,Lines,DebitNote?",
  Documents: "Name,Date,File",
  "Personal profile": "Name,Email,Phone?,Job title?",
  "Company profile":
    "Name,Email,Phone?,Address?,State?,GSTIN?,Website?,Brand colour?,Invoice footer?,Reminders?,Industry?,Country?,City?,PIN code?,Primary contact?,PAN?,Organisation language?,Communication language?,Time zone?,Currency?,Fiscal year?,Closed through?,Units?",
};
export const categories = [
  "Operations",
  "Payroll",
  "Marketing",
  "Software",
  "Other",
];
export const date = (d = new Date()) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const month = (offset: number) =>
  new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1);
export const money = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const total = (lines: Row[], supply?: string) =>
  tax(lines, supply).gross / 100;
export function seed() {
  const names = [
      "Acme Studios",
      "Pixelcraft Labs",
      "Northstar Co.",
      "Vertex Solutions",
      "Bluewave Design",
    ],
    vendors = ["Figma", "WeWork", "Razorpay", "Google Ads", "Notion"];
  let rows: Row[] = [];
  function add(Type: string, data: Row) {
    rows.push({ Type, id: String(rows.length), ...data });
  }
  add("Company profile", {
    Name: "Studio North",
    Address: "Ahmedabad",
    Email: "demo@example.com",
    State: "Gujarat",
  });
  names.forEach((Name, i) => {
    add("Customers", { Name });
    add("Vendors", { Name: vendors[i] });
  });
  add("Items", {
    Name: "Design services",
    SKU: "DS-01",
    Kind: "Service",
    Unit: "Project",
    Rate: "25000",
  });
  for (let i = 0; i < 12; i++) {
    let Date = date(month(-i)),
      income = [
        385000, 312000, 354000, 238000, 280000, 164000, 185000, 144000, 195000,
        150000, 110000, 90000,
      ][i],
      cost = [
        165000, 135000, 156000, 98000, 124000, 72000, 94000, 58000, 63000,
        72000, 58000, 44000,
      ][i];
    function doc(Type: string, Amount: number, j: number) {
      add(Type, {
        [Type === "Invoices" ? "Customer" : "Vendor"]:
          Type === "Invoices" ? names[j] : vendors[j],
        ...(Type === "Invoices" && i !== 0
          ? { SentAt: String(+new globalThis.Date(Date)) }
          : {}),
        Date,
        Number: (Type === "Invoices" ? "INV-" : "BILL-") + (1054 - i * 3 - j),
        "Due date": date(month(1 - i)),
        Amount: String(Amount),
        Lines: JSON.stringify([
          {
            Item: "Design services",
            Quantity: "1",
            Rate: String(Amount),
            Tax: "0",
          },
        ]),
      });
    }
    doc("Invoices", income + (i === 1 ? 0 : 24000), 0);
    doc("Bills", cost * 0.4 + 12000, 1);
    add("Payments Made", {
      Vendor: vendors[1],
      Date,
      Amount: String(cost * 0.4),
      Method: "Bank transfer",
      Bill: "BILL-" + (1053 - i * 3),
    });
    [0.3, 0.15, 0.1, 0.05].forEach((p, j) =>
      add("Expenses", {
        Date,
        Vendor: vendors[[2, 3, 0, 4][j]],
        Category: categories[j + 1],
        Method: "Card",
        Amount: String(cost * p),
      }),
    );
    add("Payments Received", {
      Customer: names[0],
      Date,
      Amount: String(income),
      Method: "Bank transfer",
      Invoice: "INV-" + (1054 - i * 3),
    });
  }
  add("Items", {
    Name: "Cotton roll",
    Kind: "Goods",
    SKU: "CT-01",
    "HSN/SAC": "5208",
    Rate: "12000",
    Cost: "8500",
    Unit: "roll",
    "Tax %": "0",
  });
  add("Invoices", {
    Number: "INV-1055",
    Customer: names[1],
    Date: date(),
    Terms: "Due on receipt",
    "Due date": date(),
    Supply: "Intra-state",
    Amount: "24000",
    Lines: JSON.stringify([
      {
        Item: "Cotton roll",
        HSN: "5208",
        Quantity: "2",
        Unit: "roll",
        Rate: "12000",
        Tax: "0",
        Code: "GST0 [0%]",
      },
    ]),
  });
  return rows.reverse();
}
