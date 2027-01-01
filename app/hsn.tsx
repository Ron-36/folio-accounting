import type { Row } from "./model";
export function HsnField({
  line,
  item,
  index,
  set,
}: {
  line: Row;
  item?: Row;
  index: number;
  set: (value: string) => void;
}) {
  const expected = item?.["HSN/SAC"] || "";
  const error =
    item &&
    (expected !== (line.HSN || "")
      ? "HSN/SAC does not match. Check the item code again."
      : !expected && item.Kind !== "Service"
        ? "Enter the HSN in Items first."
        : "");
  return (
    <label>
      HSN/SAC
      <input
        aria-label={"HSN/SAC " + (index + 1)}
        inputMode="numeric"
        maxLength={8}
        value={line.HSN || ""}
        required={!!expected}
        aria-invalid={!!error}
        onChange={(e) => set(e.target.value)}
      />
      {error && (
        <small role="alert" style={{ color: "#a52525" }}>
          {error}
        </small>
      )}
    </label>
  );
}
