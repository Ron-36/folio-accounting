import { useState } from "react";
import { useWorkspace } from "./workspace";
import { plan } from "./policy";
import { Button } from "./button";
import { date } from "./model";
export async function attempt(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    alert(String(e));
  }
}
export function Admin({
  w,
  close,
}: {
  w: ReturnType<typeof useWorkspace>;
  close: () => void;
}) {
  const [tab, pick] = useState("Companies");
  const tier = plan(w.org),
    demo = !w.uid;
  return (
    <div className="admin">
      <div className="flex">
        {[
          "Companies",
          "Team",
          "Subscription",
          ...(w.role === "Owner" ? ["Audit log"] : []),
        ].map((s) => (
          <button
            key={s}
            className={s === tab ? "active" : ""}
            onClick={() => pick(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {demo && (
        <small>
          Local demo · Team members are simulated. Payments and email are
          disabled.
        </small>
      )}
      {tab === "Companies" && (
        <>
          {w.companies.map((c) => (
            <button
              className={w.id === c.id ? "active" : ""}
              key={c.id}
              onClick={() => {
                w.select(c.id);
                close();
              }}
            >
              {c.name} · {c.role}
            </button>
          ))}
          <form
            className="flex"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name"));
              attempt(async () => {
                await w.create(name);
                close();
              });
            }}
          >
            <input required name="name" placeholder="New company name" />
            <Button>Create company</Button>
          </form>
          {!demo && (
            <Button
              variant="outline"
              onClick={() =>
                attempt(async () => {
                  await w.verify();
                  alert("Check your inbox. Sign in again after verification.");
                })
              }
            >
              Send verification email
            </Button>
          )}
        </>
      )}
      {tab === "Team" && (
        <>
          <small>
            {w.members.length} of {tier.seats} seats ·{" "}
            {demo ? "Use a test email." : "Your Folio account ID is " + w.uid}
          </small>
          {w.members.map((m) => (
            <div key={m.id || m.email} className="between">
              <span>{m.id || m.email}</span>
              {w.role === "Owner" && m.role !== "Owner" ? (
                <select
                  value={m.role}
                  onChange={(e) => {
                    const role = e.target.value;
                    if (role !== "Remove" || confirm("Revoke company access?"))
                      attempt(() => w.member(m.id || m.email, role));
                  }}
                >
                  <option>Viewer</option>
                  <option>Accountant</option>
                  <option>Remove</option>
                </select>
              ) : (
                m.role
              )}
            </div>
          ))}
          {w.role === "Owner" && (
            <form
              className="flex"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                attempt(() =>
                  w.member(String(data.get("email")), String(data.get("role"))),
                );
              }}
            >
              <input
                type={demo ? "email" : "text"}
                required
                name="email"
                placeholder={demo ? "Team email" : "Teammate account ID"}
              />
              <select name="role">
                <option>Viewer</option>
                <option>Accountant</option>
              </select>
              <Button>Add member</Button>
            </form>
          )}
        </>
      )}
      {tab === "Subscription" && (
        <>
          <h3>
            {tier.name}{" "}
            {tier.name !== "Free" &&
              "through " +
                date(
                  new Date(
                    Number(
                      tier.name === "Trial" ? w.org.trial : w.org.paidUntil,
                    ),
                  ),
                )}
          </h3>
          <span>
            {tier.invoices} invoices per month · {tier.seats} seats
          </span>
          <small>
            After the 14-day trial, Free includes 5 invoices per month and one
            seat. Paid plans are unavailable in this build.
          </small>
        </>
      )}
      {tab === "Audit log" && (
        <>
          {!w.logs.length && <small>No activity yet</small>}
          {w.logs.map((l, i) => (
            <div key={i}>
              <b>{l.action}</b> {l.record}
              <br />
              <small>
                {new Date(+l.created).toLocaleString()} · {l.actor}
              </small>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
