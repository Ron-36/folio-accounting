import {
  ArrowRight,
  ArrowUpRight,
  Box,
  BookOpen,
  ReceiptText,
  FileText,
  Check,
  TrendingUp,
  Play,
  Layers,
  ChevronDown,
} from "lucide-react";
import { Logo } from "./logo";
const monthly = Number(process.env.FOLIO_PRO_MONTHLY_INR);
const configured = Number.isFinite(monthly) && monthly > 0;
const plans = [
  {
    name: "Free",
    amount: 0,
    users: "1 user",
    invoices: "5 invoices per month",
    description: "For solo businesses that invoice occasionally.",
  },
  {
    name: "Pro",
    amount: configured ? monthly : 499,
    users: "Up to 10 users",
    invoices: "1,000 invoices per month",
    description: "For teams managing regular sales and billing.",
  },
];
const tools = [
  [
    FileText,
    "Invoicing",
    "Create branded GST invoices, download PDFs and track payments.",
    "/demo",
  ],
  [
    ReceiptText,
    "Billing",
    "Record vendor bills, expenses and payments in one place.",
    "/demo",
  ],
  [
    Box,
    "Inventory",
    "Organise items, set opening stock and record inventory adjustments.",
    "/demo",
  ],
  [
    BookOpen,
    "Accounting",
    "Review your ledgers, profit and loss, balance sheet and GST summary.",
    "/demo",
  ],
] as const;
function Illustration() {
  return (
    <div
      className="scene"
      aria-label="Example paid invoice and income chart"
      role="img"
    >
      <div className="orb" />
      <svg className="orbit" aria-hidden="true" viewBox="0 0 550 500">
        <ellipse
          cx="275"
          cy="250"
          rx="289"
          ry="192"
          transform="rotate(-34 275 250)"
          fill="none"
          stroke="#418e70"
          strokeDasharray="5 5"
          strokeWidth="1.2"
        />
      </svg>
      <svg className="spark" viewBox="0 0 90 90">
        <path
          d="M45 0Q47 43 90 45Q47 47 45 90Q43 47 0 45Q43 43 45 0"
          fill="#ffe18b"
        />
      </svg>
      <div className="sheet">
        <div className="between">
          <span className="mini">
            <Layers /> Folio
          </span>
          <span className="paid">
            <Check /> Paid
          </span>
        </div>
        <div className="invoiceHead">
          Invoice <span>#INV-1042</span>
        </div>
        <div className="billto">Billed to</div>
        <b>Studio North</b>
        <div className="sample">
          <div>
            <span>Design services</span>₹40,000
          </div>
          <div>
            <span>GST (18%)</span>₹7,200
          </div>
        </div>
        <div className="between sum">
          Total<span>₹47,200</span>
        </div>
      </div>
      <div className="graph">
        <div className="between">
          Total income
          <TrendingUp />
        </div>
        <b>₹3,85,000</b>
        <svg viewBox="0 0 206 65">
          <defs>
            <linearGradient id="fade" x2="0" y2="1">
              <stop stopColor="#16ae80" stopOpacity=".35" />
              <stop offset="1" stopColor="#16ae80" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            id="curve"
            d="M1 58 C14 54 14 35 29 37 S50 57 66 39 S85 17 99 25 S117 42 132 31 S147 7 165 16 S182 22 201 5"
            stroke="#07976b"
            strokeWidth="3"
            fill="none"
          />
          <path
            d="M1 58 C14 54 14 35 29 37 S50 57 66 39 S85 17 99 25 S117 42 132 31 S147 7 165 16 S182 22 201 5V65H1Z"
            fill="url(#fade)"
          />
          <circle cx="201" cy="5" r="4" fill="#07976b" />
        </svg>
      </div>
      <div className="received">
        <span>
          <Check />
        </span>
        <div>
          Payment received<b>₹47,200</b>
        </div>
      </div>
    </div>
  );
}
export default function Landing() {
  return (
    <div className="public">
      <div className="top">
        <Logo />
        <div className="links">
          <a href="#features">Features</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQs</a>
        </div>
        <div className="links">
          <a href="/login">Log in</a>
          <a className="cta" href="/register">
            Get started <ArrowRight />
          </a>
        </div>
      </div>
      <div className="hero">
        <div>
          <div className="overline">
            <span /> SMALL BUSINESS ACCOUNTING
          </div>
          <h1>
            Your business,
            <br />
            <em>in balance.</em>
          </h1>
          <p>
            Send GST invoices, track bills and manage inventory with accounting
            software built for Indian businesses.
          </p>
          <div className="heroLinks">
            <a className="cta" href="/register">
              Start free trial <ArrowRight />
            </a>
            <a className="cta light" href="/demo">
              <Play /> Explore demo
            </a>
          </div>
          <small>14 days free · No credit card required</small>
        </div>
        <Illustration />
      </div>
      <div className="toolsBand" id="features">
        <div className="wide">
          <h2>One workspace for your daily books</h2>
          <div className="featureGrid">
            {tools.map(([Icon, name, desc]) => (
              <div key={name}>
                <span>
                  <Icon />
                </span>
                <h3>{name}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div id="plans">
        <div className="wide pricing" id="pricing">
          <div className="overline">PRICING</div>
          <h2>Choose a plan for your business</h2>
          <p>
            Start with a 14-day trial for up to 5 users and 100 invoices per
            month. No card required.
          </p>
          <div className="tiers">
            {plans.map(({ name, amount, description, users, invoices }) => (
              <article className="tier" key={name}>
                <div className="between">
                  <h3>{name}</h3>
                  {amount > 0 && !configured && (
                    <span className="examplePrice">Sample price</span>
                  )}
                </div>
                <p>{description}</p>
                <div className="amount">
                  ₹{amount.toLocaleString("en-IN")}{" "}
                  <span>per company / month</span>
                </div>
                <ul>
                  {[
                    users,
                    invoices,
                    "GST invoicing and vendor bills",
                    "Inventory and accounting reports",
                  ].map((label) => (
                    <li key={label}>
                      <Check />
                      {label}
                    </li>
                  ))}
                </ul>
                <a className={amount ? "cta" : "cta light"} href="/register">
                  {amount ? "Start free trial" : "Create free account"}{" "}
                  <ArrowRight />
                </a>
              </article>
            ))}
          </div>
          <small>
            After your trial, your company stays on Free unless you choose Pro.
          </small>
        </div>
      </div>
      <div className="wide info">
        <div id="faq">
          <h2>Common questions</h2>
          {[
            [
              "Can I use Folio on my phone?",
              "Yes. Open Folio in your mobile browser to manage your business on the go.",
            ],
            [
              "Can I manage multiple companies?",
              "Yes. Select the company name in your dashboard to create or switch workspaces. Each company has separate books.",
            ],
            [
              "How can I try it first?",
              "Choose Explore demo for sample records. Registering creates a separate workspace with empty books.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
      <footer className="wide between">
        <Logo />
        <a href="/login">
          Log in <ArrowUpRight />
        </a>
      </footer>
    </div>
  );
}
