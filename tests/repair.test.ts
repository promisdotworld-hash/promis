import { describe, it, expect } from "vitest";
import { repair } from "@/lib/anthropic";

const schema = { type: "object", required: ["identity", "creative", "technical"], properties: {
  identity: { type: "object", required: ["name"], properties: { name: { type: "string" }, goals: { type: "array", items: { type: "string" } } } },
  creative: { type: "object", properties: { palette: { type: "object", properties: { accent: { type: "string" } } } } },
  technical: { type: "object", properties: { kind: { type: "string" } } },
} };

describe("repair tool input", () => {
  it("parses nested objects sent as strings", () => {
    const r = repair({ identity: JSON.stringify({ name: "Emberfall", goals: ["play"] }), creative: { palette: '{"accent":"#ff0000"}' }, technical: { kind: "game" } }, schema);
    expect(r).toEqual({ identity: { name: "Emberfall", goals: ["play"] }, creative: { palette: { accent: "#ff0000" } }, technical: { kind: "game" } });
  });
  it("lifts a whole answer packed into the first key", () => {
    const whole = { identity: { name: "Emberfall" }, creative: { palette: { accent: "#ff0000" } }, technical: { kind: "game" } };
    expect(repair({ identity: JSON.stringify(whole) }, schema)).toEqual(whole);
  });
  it("leaves real strings and broken JSON alone", () => {
    expect(repair({ identity: "{not json", creative: {}, technical: {} }, schema)).toEqual({ identity: "{not json", creative: {}, technical: {} });
    expect(repair({ identity: { name: "{a}" } }, schema)).toEqual({ identity: { name: "{a}" } });
  });
});
