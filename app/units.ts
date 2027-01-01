export type Unit = [string, string];
export const defaults: Unit[] = [
  ["box", "BOX"],
  ["cm", "CMS"],
  ["dz", "DOZ"],
  ["ft", "FTS"],
  ["g", "GMS"],
  ["in", "INC"],
  ["kg", "KGS"],
  ["km", "KME"],
  ["lb", "LBS"],
  ["mg", "MGS"],
  ["ml", "MLT"],
  ["m", "MTR"],
  ["pcs", "PCS"],
];
export const codes =
  "BAG BAL BDL BKL BOU BOX BTL BUN CAN CBM CCM CMS CTN DOZ DRM FTS GMS GRS GYD INC KGS KLR KME LBS LTR MGS MLT MTR MTS NOS OTH PAC PCS PRS QTL ROL SET SQF SQM SQY TBS TGM THD TON TUB UGS UNT YDS".split(
    " ",
  );
export function units(json?: string): Unit[] {
  if (!json) return defaults;
  const rows = JSON.parse(json);
  if (!Array.isArray(rows) || !rows.length || rows.length > 200)
    throw Error("Use 1 to 200 units.");
  const names = new Set<string>();
  return rows.map((row) => {
    if (
      !Array.isArray(row) ||
      row.length !== 2 ||
      typeof row[0] !== "string" ||
      !row[0].trim() ||
      row[0].length > 32 ||
      !codes.includes(row[1])
    )
      throw Error("Enter a unit name and select a valid UQC.");
    const name = row[0].trim(),
      key = name.toLowerCase();
    if (names.has(key)) throw Error("Duplicate unit: " + name);
    names.add(key);
    return [name, row[1]];
  });
}
