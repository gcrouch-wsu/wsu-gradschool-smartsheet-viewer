import { describe, expect, it } from "vitest";
import {
  columnTitleMap,
  diffRowCells,
  mergeAcceptedCells,
  pickRowLabel,
} from "@/lib/local-sheets/conflicts";

describe("local-sheets import conflicts", () => {
  it("detects only changed cells between local DB and incoming Smartsheet", () => {
    const cols = columnTitleMap([
      { id: 10, title: "Program" },
      { id: 20, title: "Coordinator Email" },
      { id: 30, title: "Phone" },
    ]);

    const local = [
      { columnId: 10, value: "Computer Science", displayValue: "Computer Science" },
      { columnId: 20, value: "old@wsu.edu", displayValue: "old@wsu.edu" },
    ];
    const incoming = [
      { columnId: 10, value: "Computer Science", displayValue: "Computer Science" },
      { columnId: 20, value: "new@wsu.edu", displayValue: "new@wsu.edu" },
      { columnId: 30, value: "509-555-0100" },
    ];

    const changes = diffRowCells(cols, local, incoming);
    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      columnId: 20,
      columnTitle: "Coordinator Email",
      localDisplay: "old@wsu.edu",
      incomingDisplay: "new@wsu.edu",
    });
    expect(changes[1]).toMatchObject({
      columnId: 30,
      columnTitle: "Phone",
      localDisplay: "(empty)",
      incomingDisplay: "509-555-0100",
    });
  });

  it("merges only accepted column cells while keeping unaccepted local cells intact", () => {
    const existing = [
      { columnId: 10, value: "Keep Me" },
      { columnId: 20, value: "old@wsu.edu" },
    ];
    const merged = mergeAcceptedCells(existing, [
      { columnId: 20, value: "new@wsu.edu" },
      { columnId: 30, value: "509-555-0100" },
    ]);

    expect(merged).toEqual([
      { columnId: 10, value: "Keep Me" },
      { columnId: 20, value: "new@wsu.edu" },
      { columnId: 30, value: "509-555-0100" },
    ]);
  });

  it("picks a readable row label", () => {
    expect(pickRowLabel([{ columnId: 1, value: "Biology PhD" }], 4, "r-4")).toBe("Biology PhD");
    expect(pickRowLabel([], 4, "r-4")).toBe("Row #4");
  });
});
