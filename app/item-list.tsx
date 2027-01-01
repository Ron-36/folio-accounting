import { useState, useEffect, useRef } from "react";
import type { Row } from "./model";
import { inventory } from "./operations";
import { validate } from "./policy";

export function ItemList({
  items,
  posted,
  rows,
  role,
  open,
  save,
}: {
  items: Row[];
  posted: Row[];
  rows: Row[];
  role: string;
  open: (item: Row) => void;
  save?: (item: Row, remove: boolean) => Promise<void>;
}) {
  const stock = new Map(inventory(posted).items.map((x) => [x[0], x[3]]));
  const [selection, select] = useState<string[]>([]),
    [queue, enqueue] = useState<Row[]>([]),
    [error, fail] = useState("");
  const busy = queue.length > 0;
  const pending = useRef("");
  const selected = items.filter((x) => selection.includes(x.id));
  const all = items.length > 0 && selected.length === items.length;
  function remove() {
    fail("");
    for (const item of selected) {
      try {
        validate(item, rows, role, true);
      } catch (e) {
        fail(item.Name + " — " + (e as Error).message);
        return;
      }
    }
    if (
      confirm(
        "Delete " +
          selected.length +
          " selected item(s)? This cannot be undone.",
      )
    )
      enqueue(selected);
  }
  // Wait for the updated workspace revision before writing the next record.
  useEffect(() => {
    const item = queue[0];
    if (!item || !save) return;
    if (!rows.some((x) => x.id === item.id)) {
      if (pending.current === item.id) return;
      pending.current = "";
      select((ids) => ids.filter((id) => id !== item.id));
      enqueue(queue.slice(1));
      return;
    }
    if (pending.current) return;
    pending.current = item.id;
    save(item, true).then(
      () => {
        pending.current = "saved:" + item.id;
        enqueue([...queue]);
      },
      (err) => {
        pending.current = "";
        fail(item.Name + " — " + String(err));
        enqueue([]);
      },
    );
  }, [queue, rows, save]);
  const toggleAll = () => select(all ? [] : items.map((x) => x.id));
  return (
    <>
      {save && items.length > 0 && (
        <div className="itemTools">
          <button className="itemMobile" disabled={busy} onClick={toggleAll}>
            {all ? "Clear selection" : "Select all"}
          </button>
          {selected.length > 0 && (
            <button className="itemRemove" disabled={busy} onClick={remove}>
              {busy ? "Deleting…" : "Delete selected (" + selected.length + ")"}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <table className="itemGrid">
        <thead>
          <tr>
            <th>
              <input
                type="checkbox"
                aria-label="Select all items"
                ref={(el) => {
                  if (el) el.indeterminate = !all && selected.length > 0;
                }}
                checked={all}
                disabled={!save || busy || !items.length}
                onChange={toggleAll}
              />
            </th>
            <th>Product name</th>
            <th>Stock on hand</th>
            <th>HSN/SAC code</th>
            <th>Unit</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} onClick={() => !busy && open(item)}>
              <td onClick={(e) => e.stopPropagation()}>
                <input
                  aria-label={"Select " + item.Name}
                  type="checkbox"
                  disabled={!save || busy}
                  checked={selection.includes(item.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selection, item.id]
                        : selection.filter((id) => id !== item.id),
                    )
                  }
                />
              </td>
              <td>
                <button disabled={busy}>{item.Name}</button>
              </td>
              <td data-label="Stock on hand">
                {item.Kind === "Service" ? "—" : (stock.get(item.Name) ?? 0)}
              </td>
              <td data-label="HSN/SAC code">{item["HSN/SAC"] || "—"}</td>
              <td data-label="Unit">{item.Unit || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && rows.some((x) => x.Type === "Items") && (
        <p>No matching records</p>
      )}
    </>
  );
}
