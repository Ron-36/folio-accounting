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
      <div className="orbit" />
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
          <a href="#plans">Plans</a>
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
      <div className="wide info" id="plans">
        <div>
          <h2>Start free. Grow at your pace.</h2>
          <p>
            Your trial includes five seats and 100 invoices per month. After 14
            days, stay on Free with one seat and five monthly invoices, or
            upgrade to Pro for ten seats and 1,000 monthly invoices.
          </p>
          <a className="cta" href="/register">
            Create your account <ArrowRight />
          </a>
        </div>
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
