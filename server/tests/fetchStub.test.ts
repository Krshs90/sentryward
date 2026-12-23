import { describe, expect, it } from "vitest";
import { fetchStub } from "./helpers/fetchStub.ts";

describe("fetchStub", () => {
  it.each([204, 205, 304])("returns a null-body Response for status %i", async (status) => {
    const stub = fetchStub([
      { method: "DELETE", url: /\/hooks\/1$/, status, body: "" },
      { method: "DELETE", url: /\/hooks\/2$/, status },
      { method: "DELETE", url: /\/hooks\/3$/, status, body: { ignored: true } },
    ]);

    for (const id of [1, 2, 3]) {
      const res = await stub.fetch(`https://example.test/hooks/${id}`, { method: "DELETE" });
      expect(res.status).toBe(status);
      expect(res.body).toBeNull();
    }
    expect(stub.calls).toHaveLength(3);
  });

  it("serializes JSON and string bodies for standard statuses", async () => {
    const stub = fetchStub([
      { url: /\/json$/, body: { ok: true } },
      { url: /\/text$/, status: 201, body: "created" },
    ]);

    const jsonRes = await stub.fetch("https://example.test/json");
    expect(jsonRes.status).toBe(200);
    expect(await jsonRes.json()).toEqual({ ok: true });

    const textRes = await stub.fetch("https://example.test/text");
    expect(textRes.status).toBe(201);
    expect(await textRes.text()).toBe("created");
  });
});
