import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Check, ChevronRight, Search, X } from "lucide-react";
import { money, type Row } from "./model";
import { statement } from "./operations";
import { postedRows } from "./posting";
import { todayIST, status, displayDate } from "./delivery";
const words: Record<string, [string, string]> = {
  Dashboard: ["डैशबोर्ड", "ડેશબોર્ડ"],
  Items: ["वस्तुएँ", "વસ્તુઓ"],
  Inventory: ["स्टॉक", "સ્ટોક"],
  Sales: ["बिक्री", "વેચાણ"],
  Purchases: ["खरीद", "ખરીદી"],
  Reports: ["रिपोर्ट", "અહેવાલો"],
  Settings: ["सेटिंग्स", "સેટિંગ્સ"],
  Customers: ["ग्राहक", "ગ્રાહકો"],
  Vendors: ["विक्रेता", "વિક્રેતાઓ"],
  Invoices: ["चालान", "ઇન્વૉઇસ"],
  Bills: ["खरीद बिल", "ખરીદી બિલ"],
  Expenses: ["खर्च", "ખર્ચ"],
  Documents: ["दस्तावेज़", "દસ્તાવેજો"],
  Journals: ["जर्नल", "જર્નલ"],
  "Business tools": ["व्यापार के साधन", "વ્યવસાયનાં સાધનો"],
  "Stock ledger": ["स्टॉक खाता", "સ્ટોક ખાતું"],
  "Inventory Adjustments": ["स्टॉक समायोजन", "સ્ટોક ફેરફાર"],
  "Payments Received": ["प्राप्त भुगतान", "મળેલ ચુકવણી"],
  "Payments Made": ["किए गए भुगतान", "કરેલ ચુકવણી"],
  "Personal profile": ["व्यक्तिगत प्रोफ़ाइल", "વ્યક્તિગત પ્રોફાઇલ"],
  "Company profile": ["कंपनी प्रोफ़ाइल", "કંપની પ્રોફાઇલ"],
  "Sales Orders": ["बिक्री आदेश", "વેચાણ ઓર્ડર"],
  "Purchase Orders": ["खरीद आदेश", "ખરીદી ઓર્ડર"],
  "Credit Notes": ["क्रेडिट नोट", "ક્રેડિટ નોટ"],
  "Vendor Debit Notes": ["विक्रेता डेबिट नोट", "વિક્રેતા ડેબિટ નોટ"],
  "Vendor Credits": ["विक्रेता क्रेडिट", "વિક્રેતા ક્રેડિટ"],
  "Recurring Invoices": ["आवर्ती चालान", "આવર્તક ઇન્વૉઇસ"],
  "Recurring Bills": ["आवर्ती बिल", "આવર્તક બિલ"],
  "Recurring Expenses": ["आवर्ती खर्च", "આવર્તક ખર્ચ"],
  "Delivery Challans": ["डिलीवरी चालान", "ડિલિવરી ચલણ"],
  Quotes: ["कोटेशन", "ક્વોટેશન"],
  Workspace: ["कार्यक्षेत्र", "કાર્યક્ષેત્ર"],
  Salespersons: ["विक्रय प्रतिनिधि", "વેચાણ પ્રતિનિધિ"],
  Taxes: ["कर", "કર"],
  "Party statements": ["खाता विवरण", "ખાતાનું નિવેદન"],
  Margins: ["मार्जिन", "માર્જિન"],
  "Bank reconciliation": ["बैंक मिलान", "બેંક મેળવણી"],
  "GST reconciliation": ["GST मिलान", "GST મેળવણી"],
  "Payment reminders": ["भुगतान अनुस्मारक", "ચુકવણી યાદ અપાવો"],
  "Total income": ["कुल आय", "કુલ આવક"],
  "Total expenses": ["कुल खर्च", "કુલ ખર્ચ"],
  Receivables: ["लेना बाकी", "લેવાના બાકી"],
  Payables: ["देना बाकी", "દેવાના બાકી"],
  "Quick create": ["नया बनाएँ", "નવું બનાવો"],
  New: ["नया", "નવું"],
  "Account created": ["खाता बनाया", "ખાતું બન્યું"],
  "Set up your business": ["व्यापार शुरू करें", "વ્યવસાય શરૂ કરો"],
  "Complete company profile": ["कंपनी प्रोफ़ाइल पूरी करें", "કંપની પ્રોફાઇલ પૂર્ણ કરો"],
  "Add a customer": ["ग्राहक जोड़ें", "ગ્રાહક ઉમેરો"],
  "Add an item": ["वस्तु जोड़ें", "વસ્તુ ઉમેરો"],
  "Create your first invoice": ["पहला चालान बनाएँ", "પ્રથમ ઇન્વૉઇસ બનાવો"],
  "Review and send": ["जाँचें और भेजें", "ચકાસો અને મોકલો"],
  "Save draft": ["ड्राफ्ट सहेजें", "ડ્રાફ્ટ સાચવો"],
  Preview: ["पूर्वावलोकन", "પૂર્વદર્શન"],
  "Add line": ["पंक्ति जोड़ें", "પંક્તિ ઉમેરો"],
  "Customer name": ["ग्राहक का नाम", "ગ્રાહકનું નામ"],
  "Vendor name": ["विक्रेता का नाम", "વિક્રેતાનું નામ"],
  "Invoice number": ["चालान संख्या", "ઇન્વૉઇસ નંબર"],
  "Invoice date": ["चालान की तारीख", "ઇન્વૉઇસ તારીખ"],
  "Due date": ["देय तिथि", "ચુકવણીની તારીખ"],
  "Order number": ["ऑर्डर संख्या", "ઓર્ડર નંબર"],
  "Invoice items": ["चालान की वस्तुएँ", "ઇન્વૉઇસની વસ્તુઓ"],
  "Item details": ["वस्तु विवरण", "વસ્તુની વિગતો"],
  Save: ["सहेजें", "સાચવો"],
  Cancel: ["रद्द करें", "રદ કરો"],
  Name: ["नाम", "નામ"],
  Quantity: ["मात्रा", "જથ્થો"],
  Rate: ["दर", "ભાવ"],
  Amount: ["राशि", "રકમ"],
  Date: ["तारीख", "તારીખ"],
  Status: ["स्थिति", "સ્થિતિ"],
  Total: ["कुल", "કુલ"],
  Unit: ["इकाई", "એકમ"],
  Address: ["पता", "સરનામું"],
  State: ["राज्य", "રાજ્ય"],
  Phone: ["फ़ोन", "ફોન"],
  Email: ["ईमेल", "ઈમેલ"],
  Cost: ["लागत", "ખરીદી કિંમત"],
  "Post bill": ["बिल दर्ज करें", "બિલ નોંધો"],
  "Save vendor": ["विक्रेता सहेजें", "વિક્રેતા સાચવો"],
  Search: ["खोजें", "શોધો"],
  "Filter records": ["रिकॉर्ड खोजें", "નોંધ શોધો"],
  "Recent transactions": ["हाल के लेनदेन", "તાજેતરની લેવડદેવડ"],
  "View all": ["सभी देखें", "બધું જુઓ"],
  "Sign out": ["लॉग आउट", "લૉગ આઉટ"],
  "Create purchase bill": ["खरीद बिल बनाएँ", "ખરીદી બિલ બનાવો"],
  "Adjust quantity": ["मात्रा बदलें", "જથ્થો બદલો"],
  Available: ["उपलब्ध", "ઉપલબ્ધ"],
  "Short by": ["कमी", "ઘટ"],
  "Purchase bill required": ["खरीद बिल आवश्यक", "ખરીદી બિલ જરૂરી"],
};
export function translator(language: string) {
  return (label: string) =>
    language === "en"
      ? label
      : words[label]?.[language === "hi" ? 0 : 1] || label;
}
export const Guide = createContext({
  owner: false,
  scope: "",
  t: translator("en"),
});
export const useGuide = () => useContext(Guide);
export function Setup({
  rows,
  complete,
  action,
  owner,
}: {
  rows: Row[];
  complete: boolean;
  owner: boolean;
  action: (type: string) => void;
}) {
  const { t } = useGuide();
  const steps = [
    ["Account created", ""],
    ["Complete company profile", "Company profile"],
    ["Add a customer", "Customers"],
    ["Add an item", "Items"],
    ["Create your first invoice", "Invoices"],
  ];
  const done = steps.map(
    ([, type], i) =>
      !i ||
      (i === 1
        ? complete
        : rows.some(
            (x) => x.Type === type && !rows.some((y) => y.Reversal === x.id),
          )),
  );
  const percent = done.filter(Boolean).length * 20;
  if (percent === 100) return null;
  return (
    <section className="setup">
      <div className="between">
        <h3>{t("Set up your business")}</h3>
        <b>{percent}%</b>
      </div>
      <progress value={percent} max={100} />
      <div>
        {steps.map(([label, type], i) => (
          <button
            key={label}
            disabled={done[i] || (!complete && i > 1) || (!owner && i === 1)}
            onClick={() => action(type)}
          >
            <i>{done[i] ? <Check /> : i + 1}</i>
            {t(label)}
            {!done[i] && <ChevronRight />}
          </button>
        ))}
      </div>
      {!complete && (
        <small>
          {owner
            ? "Enter your company name, email, address and state to unlock transactions."
            : "Ask the owner to complete the company profile."}
        </small>
      )}
    </section>
  );
}
export function History({
  party,
  rows,
  open,
}: {
  party: Row;
  rows: Row[];
  open: (row: Row) => void;
}) {
  const customer = party.Type === "Customers",
    field = customer ? "Customer" : "Vendor";
  const records = rows
    .filter((r) => r[field] === party.Name)
    .sort((a, b) => b.Date?.localeCompare(a.Date) || 0);
  const balance = statement(
    postedRows(rows),
    party.Type,
    party.Name,
    "",
    todayIST(),
  ).balance;
  return (
    <div className="history">
      <div className="between">
        <b>{party.Name}</b>
        <span>
          {customer ? "Receivable" : "Payable"} today · {money(balance / 100)}
        </span>
      </div>
      <details open={records.length > 0}>
        <summary>Transaction history ({records.length})</summary>
        {records.map((x) => (
          <button key={x.id} onClick={() => open(x)}>
            <span>
              {x.Type} · {x.Number || x.Reference || displayDate(x.Date)}
              <small>
                {displayDate(x.Date)}{" "}
                {["Invoices", "Bills"].includes(x.Type) &&
                  status(x, rows).label}
              </small>
            </span>
            <strong>{x.Amount ? money(+x.Amount) : "—"}</strong>
          </button>
        ))}
        {!records.length && <small>No linked transactions yet.</small>}
      </details>
    </div>
  );
}
export function Finder({
  children,
  label,
  choices,
  select,
}: {
  children: ReactNode;
  label: string;
  choices: Row[];
  select: (r: Row) => void;
}) {
  const [query, search] = useState<string | null>(null);
  const { t } = useGuide();
  const hits =
    query === null
      ? []
      : choices.filter((x) =>
          [x.Name, x.SKU, x.Phone, x.Email, x.GSTIN, x["HSN/SAC"]]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        );
  return (
    <div className="finder">
      {children}
      {choices.length > 0 && (
        <button
          className="findToggle"
          type="button"
          aria-label={"Search " + label}
          aria-expanded={query !== null}
          onClick={() => search(query === null ? "" : null)}
        >
          {query === null ? <Search /> : <X />}
        </button>
      )}
      {query !== null && (
        <div
          className="findBox"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              search(null);
            }
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              if (hits.length) {
                select(hits[0]);
                search(null);
              }
            }
          }}
        >
          <input
            type="search"
            autoFocus
            aria-label={"Find " + label}
            placeholder={t("Search") + "…"}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {hits.slice(0, 30).map((x) => (
            <button
              key={x.id || x.Name}
              type="button"
              onClick={() => {
                select(x);
                search(null);
              }}
            >
              {x.Name} {x.SKU || x.GSTIN}
            </button>
          ))}
          {!hits.length && (
            <small>No matches. Use the selector to create a new record.</small>
          )}
          {hits.length > 30 && (
            <small>Showing 30 of {hits.length}. Type to narrow results.</small>
          )}
        </div>
      )}
    </div>
  );
}
type Copy = { record: Row; lines: Row[] };
export function useRecovery(
  active: boolean,
  initial: Row,
  record: Row,
  lines: Row[],
  resume: (data: Copy) => void,
) {
  const { scope } = useGuide();
  const key =
    "folio-recovery-" +
    JSON.stringify([
      scope,
      initial.Type,
      initial.id || "new",
      initial.version,
      initial.id ? null : initial.Lines,
    ]);
  const [backup, offer] = useState<Copy | undefined>(() => {
    if (active && scope)
      try {
        return JSON.parse(sessionStorage.getItem(key) || "null");
      } catch {}
  });
  const [message, note] = useState("");
  const [base] = useState(() => JSON.stringify([record, lines]));
  function clear() {
    try {
      sessionStorage.removeItem(key);
    } catch {}
    offer(undefined);
    note("");
  }
  useEffect(() => {
    if (!active || !scope || backup) return;
    if (base === JSON.stringify([record, lines])) {
      clear();
      return;
    }
    try {
      const { File, Filename, Attachments, ...fields } = record;
      sessionStorage.setItem(key, JSON.stringify({ record: fields, lines }));
      note("Autosaved in this tab · Attachments excluded");
    } catch {
      note("Autosave unavailable. Save before closing.");
    }
  }, [active, scope, key, record, lines, backup, base]);
  const banner =
    active &&
    scope &&
    (backup ? (
      <div className="recovery">
        Restore or discard your previous work to resume autosaving in this tab.
        <button
          type="button"
          onClick={() => {
            resume({ ...backup, record: { ...initial, ...backup.record } });
            offer(undefined);
          }}
        >
          Restore
        </button>
        <button type="button" onClick={clear}>
          Discard
        </button>
      </div>
    ) : message ? (
      <small role="status">{message}</small>
    ) : null);
  return { clear, banner };
}
