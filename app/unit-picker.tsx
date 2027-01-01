import { useState } from "react";
import { units, codes, type Unit } from "./units";
import type { Row } from "./model";
import { Button } from "./button";
export function UnitSettings({
  company,
  save,
  close,
}: {
  company: Row;
  save: (r: Row) => Promise<void>;
  close: (before: Unit[], after: Unit[]) => void;
}) {
  const [source] = useState(company);
  const [original] = useState(() => units(source.Units));
  const [draft, set] = useState(original),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  return (
    <form
      className="unitSettings"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        lock(true);
        try {
          const next = units(JSON.stringify(draft));
          await save({ ...source, Units: JSON.stringify(next) });
          close(original, next);
        } catch (err) {
          fail(String(err));
          lock(false);
        }
      }}
    >
      <h3>Configure units</h3>
      <p>
        Changes apply to new selections across this company. Saved items keep
        their original units.
      </p>
      <fieldset disabled={busy}>
        <div className="unitRow">
          <strong>Unit *</strong>
          <strong>Unique quantity code (UQC)</strong>
        </div>
        {draft.map(([name, code], i) => (
          <div className="unitRow" key={i}>
            <input
              required
              maxLength={32}
              aria-label={"Unit " + (i + 1)}
              value={name}
              onChange={(e) =>
                set(
                  draft.map((pair, j) =>
                    i === j ? [e.target.value, code] : pair,
                  ),
                )
              }
            />
            <select
              aria-label={"UQC " + (i + 1)}
              value={code}
              onChange={(e) =>
                set(
                  draft.map((pair, j) =>
                    i === j ? [name, e.target.value] : pair,
                  ),
                )
              }
            >
              {codes.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        ))}
        <button
          type="button"
          className="link"
          disabled={draft.length >= 200}
          onClick={(e) => {
            const form = e.currentTarget.form;
            set([...draft, ["", "OTH"]]);
            requestAnimationFrame(() =>
              form
                ?.querySelector<HTMLInputElement>(
                  '[aria-label="Unit ' + (draft.length + 1) + '"]',
                )
                ?.focus(),
            );
          }}
        >
          + Add new
        </button>
        <small>Use OTH (Others) when no specific code applies.</small>
        {error && <p role="alert">{error}</p>}
        <div className="actions flex">
          <Button
            variant="outline"
            type="button"
            onClick={() => close(original, original)}
          >
            Back
          </Button>
          <Button>Save units</Button>
        </div>
      </fieldset>
    </form>
  );
}
