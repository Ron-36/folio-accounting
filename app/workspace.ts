import { postedInvoice } from "./valuation";
import { checkPosting, numbering, isPosted } from "./posting";
import { currentRecords } from "./coverage";
import { useState, useEffect } from "react";
import { FirebaseApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
} from "firebase/auth";
import {
  createCompany,
  changeMember,
  persist,
  trusted,
  demoWrites,
} from "./spark";
import { getFirestore, collection, doc, onSnapshot } from "firebase/firestore";
import { Row, seed, date } from "./model";
import { setupCheck } from "./india";
import { plan, validate, reviseDraft } from "./policy";
import { check, occurrence } from "./books";
const readKey = (key: string) =>
  JSON.parse(localStorage.getItem(key) || "null");
const putKey = (key: string, value: unknown) =>
  localStorage.setItem(key, JSON.stringify(value));
const sorted = (a: Row, b: Row) => +b.created - +a.created;
export function useWorkspace(app: FirebaseApp | null, prefix = "") {
  const read = (key: string) => readKey(prefix + key),
    put = (key: string, value: unknown) => putKey(prefix + key, value);
  const [uid, user] = useState(""),
    [id, select] = useState(""),
    [companies, list] = useState<Row[]>([]),
    [recordsFor, markRecords] = useState(""),
    [records, set] = useState<Row[]>([]),
    [members, team] = useState<Row[]>([]),
    [logs, log] = useState<Row[]>([]),
    [org, details] = useState<Row>({}),
    [person, personal] = useState<Row>(),
    [error, fail] = useState(""),
    [ready, loaded] = useState(false);
  const current = companies.find((x) => x.id === id),
    role = current?.role || "Viewer",
    revision = records.find((r) => r.id === "_revision")?.token || "",
    rows = currentRecords(person ? [person, ...records] : records);
  const storage = id === "demo" ? "folio" : "folio-" + id;
  useEffect(() => {
    if (!app) {
      const items = read("folio-companies") || [
        {
          id: "demo",
          name: "Studio North",
          role: "Owner",
          trial: String(Date.now() + 14 * 86400000),
        },
      ];
      put("folio-companies", items);
      list(items);
      select(items[0].id);
      personal(
        read("folio-personal") ||
          (prefix ? undefined : read("folio"))?.find(
            (x: Row) => x.Type === "Personal profile",
          ),
      );
      loaded(true);
      return;
    }
    let clean = () => {};
    const db = getFirestore(app);
    const stop = onAuthStateChanged(getAuth(app), (u) => {
      clean();
      loaded(false);
      user(u?.uid || "");
      list([]);
      select("");
      set([]);
      personal(undefined);
      if (!u) return;
      const stop1 = onSnapshot(
        collection(db, "users", u.uid, "companies"),
        (snap) => {
          const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          list(items);
          select((old) =>
            items.some((x) => x.id === old) ? old : items[0]?.id || "",
          );
          loaded(true);
        },
        (e) => fail(e.message),
      );
      const stop2 = onSnapshot(
        doc(db, "users", u.uid),
        (s) => personal(s.data() as Row),
        (e) => fail(e.message),
      );
      clean = () => {
        stop1();
        stop2();
      };
    });
    return () => {
      stop();
      clean();
    };
  }, [app]);
  useEffect(() => {
    set([]);
    markRecords("");
    team([]);
    log([]);
    details({});
    if (!current) return;
    if (!app) {
      const existing: Row[] = read(storage) || (id === "demo" ? seed() : []);
      if (id === "demo" && !existing.some((x) => x.Type === "Company profile"))
        existing.push({
          ...seed().find((x) => x.Type === "Company profile")!,
          id: "company",
        });
      set(existing.filter((r: Row) => r.Type !== "Personal profile"));
      team(
        read(storage + "-members") || [{ email: "Demo owner", role: "Owner" }],
      );
      log(read(storage + "-audit") || []);
      details(current);
      return;
    }
    const db = getFirestore(app),
      ref = doc(db, "companies", id),
      err = (e: Error) => fail(e.message);
    const watch = (name: string, fn: (a: Row[]) => void) =>
      onSnapshot(
        collection(ref, name),
        (s) =>
          fn(
            s.docs.map((d) => ({ ...d.data(), id: d.id }) as Row).sort(sorted),
          ),
        err,
      );
    const stops = [
      watch("records", (data) => {
        set(data);
        markRecords(id);
      }),
      watch("members", team),
      onSnapshot(
        ref,
        (s) =>
          details(
            s.data()?.started
              ? {
                  ...s.data(),
                  trial: String(s.data()?.started.toMillis() + 14 * 86400000),
                }
              : (s.data() as Row) || {},
          ),
        err,
      ),
    ];
    if (role === "Owner") stops.push(watch("audit", log));
    return () => stops.forEach((stop) => stop());
  }, [id, role, uid, app]);
  function audit(action: string, record: string) {
    const next = [
      { action, record, actor: "Demo owner", created: String(Date.now()) },
      ...logs,
    ];
    put(storage + "-audit", next);
    log(next);
  }
  async function create(name: string) {
    check(name.trim(), "Enter a company name");
    if (app) {
      const key = await createCompany(app, name);
      select(key);
      return;
    }
    const item = {
      name,
      id: crypto.randomUUID(),
      trial: String(Date.now() + 14 * 86400000),
      role: "Owner",
    };
    put("folio-companies", [...companies, item]);
    list([...companies, item]);
    select(item.id);
  }
  async function member(email: string, role: string) {
    if (app) {
      if (role !== "Remove" && !members.some((m) => m.id === email))
        check(members.length < plan(org).seats, "Seat limit reached");
      return changeMember(app, id, email.trim(), role);
    }
    check(email && email !== "Demo owner", "Enter team email");
    const next = members.filter((m) => m.email !== email);
    if (role !== "Remove") {
      check(next.length < plan(org).seats, "Seat limit reached");
      next.push({ email, role });
    }
    put(storage + "-members", next);
    team(next);
    audit(role, email);
  }
  async function save(row: Row, remove = false) {
    checkPosting(row, rows);
    const input: Row = { ...row, id: row.id || crypto.randomUUID() };
    if (row.Type === "Invoices" && (!row.Number || row.template))
      input.Number = numbering(row.Date, rows);
    setupCheck(rows, row.Type);
    const revising =
      row.Type === "Invoices" && !!row.id && !remove && !row.template;
    let r = revising
      ? reviseDraft(input, rows, role, crypto.randomUUID())
      : validate(input, rows, role, remove);
    if (r.Reversal && r.Disposition === "Deleted") {
      const inv = rows.find((x) => x.id === r.Reversal);
      check(inv && !isPosted(inv, rows), "Cannot delete a posted invoice");
      r = {
        Type: "Documents",
        id: r.id,
        Name: "Deleted draft " + inv.Number,
        Date: r.Date,
        Reason: r.Reason,
        Disposition: "Deleted",
        Reversal: inv.id,
        version: "1",
        created: r.created,
      };
    }
    if (app && r.Type === "Personal profile")
      return persist(app, id, r, rows, false, revision);
    if (r.Type === "Personal profile") {
      put("folio-personal", r);
      personal(r);
      return;
    }
    if (r.Type === "Invoices" && !revising)
      check(
        rows.filter(
          (x) =>
            x.Type === "Invoices" &&
            x.created &&
            new Date(+x.created).toISOString().startsWith(date().slice(0, 7)),
        ).length < plan(org).invoices,
        "Monthly invoice limit reached",
      );
    if (app && !demoWrites) {
      await trusted(app, { action: "save", id, input, remove, revision });
      return;
    }
    if (app) return persist(app, id, r, rows, remove, revision, row.template);
    const next = records.filter((x) => x.id !== r.id);
    if (r.Dispatched) {
      const idx = next.findIndex((x) => x.id === r.Dispatched);
      next[idx] = postedInvoice(next[idx], rows);
    }
    if (!remove) next.unshift(r);
    if (r.Type === "Invoices" && row.template) {
      const idx = next.findIndex((x) => x.id === row.template);
      next[idx] = { ...next[idx], Run: String(Number(next[idx].Run || 0) + 1) };
    }
    put(storage, next);
    set(next);
    audit(
      (remove
        ? "Deleted "
        : row.id && !row.template
          ? "Updated "
          : "Created ") + r.Type,
      r.Number || r.Name || r.id,
    );
  }
  async function run(template: Row) {
    const next = occurrence(template, date());
    check(next, "No invoice due today");
    await save({ ...next, template: template.id });
  }
  async function verify() {
    if (app) await sendEmailVerification(getAuth(app).currentUser!);
  }
  return {
    ready,
    recordsReady: !app || (recordsFor === id && !!person),
    verify,
    rows,
    uid,
    id,
    select,
    companies,
    members,
    logs,
    org,
    current,
    role,
    save,
    create,
    member,

    run,
    error,
    fail,
  };
}
