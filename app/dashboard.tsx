import { useGuide } from "./guidance";
import { Row, month, date, categories, money } from "./model";
import { ArrowDownLeft, ArrowUpRight, Wallet, Clock3 } from "lucide-react";
const colors = ["#07966c", "#7966ee", "#ffb447", "#4ba3ef", "#d9dfe8"];
export function summary(rows: Row[]) {
  const sum = (type: string, allocated = false) =>
    rows
      .filter((r) => r.Type === type && (!allocated || !r.Advance))
      .reduce((n, r) => n + Math.round(+r.Amount * 100), 0) / 100;
  const income = sum("Payments Received"),
    expense = sum("Expenses") + sum("Payments Made");
  return [
    income,
    expense,
    sum("Invoices") +
      rows
        .filter((r) => r.Type === "Customers")
        .reduce((sum, r) => sum + Number(r["Opening balance"] || 0), 0) -
      sum("Payments Received", true) -
      sum("Credit Notes"),
    sum("Bills") +
      rows
        .filter((r) => r.Type === "Vendors")
        .reduce((n, r) => n + Number(r["Opening balance"] || 0), 0) -
      sum("Payments Made", true) -
      sum("Vendor Credits"),
  ];
}
function path(data: number[], max: number, w: number, h: number) {
  let step = w / (data.length - 1),
    y = (i: number) => h - (data[i] / max) * h;
  return (
    "M0 " +
    y(0) +
    data
      .slice(1)
      .map(
        (_, i) =>
          " C" +
          [
            (i + 0.5) * step,
            y(i),
            (i + 0.5) * step,
            y(i + 1),
            (i + 1) * step,
            y(i + 1),
          ].join(" "),
      )
      .join("")
  );
}
export function Dashboard({ rows, count }: { rows: Row[]; count: number }) {
  const { t } = useGuide();
  const months = Array.from({ length: count }, (_, i) => month(i - count + 1));
  const series = months.map((m) =>
    summary(rows.filter((r) => r.Date?.startsWith(date(m).slice(0, 7)))),
  );
  const values = summary(rows),
    max = Math.max(
      4000,
      Math.ceil(Math.max(...series.flatMap((a) => a.slice(0, 2))) / 40000) *
        40000,
    );
  const costs = categories.map(
    (c) => summary(rows.filter((r) => (r.Category || "Operations") === c))[1],
  );
  let start = 0;
  return (
    <>
      <div className="cards">
        {["Total income", "Total expenses", "Receivables", "Payables"].map(
          (label, i) => {
            const Icon = [ArrowDownLeft, ArrowUpRight, Wallet, Clock3][i],
              color = [colors[0], colors[1], colors[3], "#ec9024"][i],
              data = series.map((a) => a[i]),
              prev = data[count - 2],
              change = prev
                ? Math.round(((data[count - 1] - prev) / prev) * 100)
                : 0;
            return (
              <section key={label}>
                <div className="flex">
                  <i style={{ color, background: color + "16" }}>
                    <Icon />
                  </i>
                  <span>{t(label)}</span>
                </div>
                <strong>{money(values[i])}</strong>
                <div className="between">
                  <small>
                    {i < 2 ? (
                      <>
                        <b
                          style={{
                            color:
                              change > 0 && i === 1 ? "#d76345" : "#07865e",
                          }}
                        >
                          {change >= 0 ? "↗" : "↘"} {Math.abs(change)}%
                        </b>{" "}
                        MoM
                      </>
                    ) : (
                      "Net for period"
                    )}
                  </small>
                  <svg
                    className="sparkline"
                    viewBox="0 0 72 32"
                    aria-hidden="true"
                  >
                    <path
                      d={path(data, Math.max(1, ...data.map(Math.abs)), 70, 14)}
                      transform="translate(1 9)"
                      stroke={color}
                      strokeWidth="2"
                      fill="none"
                    />
                  </svg>
                </div>
              </section>
            );
          },
        )}
      </div>
      <div className="charts">
        <section>
          <div className="between">
            <h3>Cash flow</h3>
            <div className="flex">
              {["Income", "Expenses"].map((s, i) => (
                <small key={s}>
                  <em style={{ background: colors[i] }} />
                  {s}
                </small>
              ))}
            </div>
          </div>
          <div className="plot">
            {[4, 3, 2, 1, 0].map((n) => (
              <div key={n}>
                <small>₹{(max * n) / 4000}k</small>
              </div>
            ))}
            <svg viewBox="0 0 600 200" preserveAspectRatio="none">
              {[0, 1].map((i) => {
                const d = path(
                  series.map((a) => a[i]),
                  max,
                  600,
                  200,
                );
                return (
                  <g key={i}>
                    <linearGradient id={"g" + i} x2="0" y2="1">
                      <stop stopColor={colors[i]} stopOpacity=".2" />
                      <stop
                        offset="1"
                        stopColor={colors[i]}
                        stopOpacity=".01"
                      />
                    </linearGradient>
                    <path d={d + " L600 200 H0 Z"} fill={"url(#g" + i + ")"} />
                    <path
                      d={d}
                      stroke={colors[i]}
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                      fill="none"
                    />
                  </g>
                );
              })}
            </svg>
            <div className="between labels">
              {months.map((m, i) => (
                <small
                  key={i}
                  title={series[i].slice(0, 2).map(money).join(" / ")}
                >
                  {m.toLocaleString("en", {
                    month: count > 8 ? "narrow" : "short",
                  })}
                </small>
              ))}
            </div>
          </div>
        </section>
        <section>
          <h3>Expense breakdown</h3>
          <div className="breakdown">
            <div
              className="ring"
              style={{
                background: values[1]
                  ? "conic-gradient(" +
                    costs
                      .map((v, i) => {
                        let old = start;
                        start += (v / values[1]) * 100;
                        return colors[i] + " " + old + "% " + start + "%";
                      })
                      .join(",") +
                    ")"
                  : "#eee",
              }}
            >
              <div>
                <small>Total</small>
                <h3>{money(values[1])}</h3>
              </div>
            </div>
            <div>
              {categories.map((c, i) => (
                <div key={c} className="between">
                  <span>
                    <em style={{ background: colors[i] }} />
                    {c}
                  </span>
                  <b>{Math.round((costs[i] / (values[1] || 1)) * 100)}%</b>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
