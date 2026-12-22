// The data model of a comparison and the decoder for the binary layout written
// by src-wasm/src/encode.rs.

export type RowType = "added" | "removed" | "modified" | "unchanged";

/** Indexed by the status byte of the binary format */
const COLUMN_STATUSES = [
  "both",
  "source-only",
  "target-only",
  "renamed",
] as const;

export type ColumnStatus = (typeof COLUMN_STATUSES)[number];

export interface DiffColumn {
  name: string;
  /** Source name of a renamed column */
  oldName: string | null;
  status: ColumnStatus;
}

export interface CellChange {
  column: number;
  oldValue: string;
}

export interface DiffRow {
  type: RowType;
  /** One value per column: the target cell, or the source cell where there is none */
  values: Array<string>;
  /** Only set on modified rows */
  changes?: Array<CellChange>;
}

export interface DiffResult {
  columns: Array<DiffColumn>;
  /** Grouped as modified, added, removed, unchanged */
  rows: Array<DiffRow>;
  counts: Record<RowType, number>;
}

export function decodeDiff(bytes: Uint8Array): DiffResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let position = 0;

  const u32 = () => {
    const value = view.getUint32(position, true);
    position += 4;
    return value;
  };
  const string = () => {
    const length = u32();
    if (position + length > bytes.length) {
      throw new Error("Truncated comparison result");
    }
    const value = decoder.decode(bytes.subarray(position, position + length));
    position += length;
    return value;
  };

  const columns = Array.from({ length: u32() }, (): DiffColumn => {
    const status = COLUMN_STATUSES[bytes[position++]];
    const name = string();
    const oldName = string();
    return { name, oldName: status === "renamed" ? oldName : null, status };
  });

  const counts = {
    modified: u32(),
    added: u32(),
    removed: u32(),
    unchanged: u32(),
  };

  const rows: Array<DiffRow> = [];
  for (const type of ["modified", "added", "removed", "unchanged"] as const) {
    for (let i = 0; i < counts[type]; i++) {
      const values = columns.map(string);
      if (type !== "modified") {
        rows.push({ type, values });
        continue;
      }
      const changes = Array.from({ length: u32() }, () => ({
        column: u32(),
        oldValue: string(),
      }));
      rows.push({ type, values, changes });
    }
  }

  return { columns, rows, counts };
}
