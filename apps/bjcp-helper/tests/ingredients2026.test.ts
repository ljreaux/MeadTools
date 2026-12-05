import { describe, expect, vi, test } from "vitest";
import {
  fetchSharedIngredients,
  ingredientNameKey,
  normalizeSharedIngredients,
  searchRedirect
} from "../src/lib/mead2026/ingredients";

const row = (
  label: string,
  category2026: string | null,
  category = "Melomel"
) => ({
  label,
  value: label.toLowerCase().replaceAll(" ", "-"),
  category,
  category2026
});

describe("shared 2026 ingredients", () => {
  test("uses independent server groups and preserves legacy records", () => {
    const input = [
      row("Pear", "pome"),
      row("Jalapeno", "vegetable", "shv"),
      row("Hops", "hops", "shv"),
      row("Mango", "stone")
    ];
    const snapshot = JSON.stringify(input);
    const result = normalizeSharedIngredients(input);

    expect(result.find((i) => i.name === "Pear")?.group).toBe("pome");
    expect(result.find((i) => i.name === "Jalapeno")?.group).toBe("vegetable");
    expect(result.find((i) => i.name === "Hops")?.group).toBe("hops");
    expect(result.find((i) => i.name === "Mango")?.group).toBe("stone");
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(result.some((i) => i.name === "Malt")).toBe(true);
    expect(result.some((i) => i.name === "Lactose")).toBe(true);
    expect(result.some((i) => i.name === "Dates")).toBe(false);
    expect(result.some((i) => i.name === "Chile pepper")).toBe(false);
  });

  test("shared classifications win, names are deduplicated without case differences", () => {
    const result = normalizeSharedIngredients([row("BLACK CURRANT", "fruit")]);
    const matches = result.filter(
      (i) => ingredientNameKey(i.name) === "black currant"
    );

    expect(matches).toHaveLength(1);
    expect(matches[0].group).toBe("fruit");
    expect(ingredientNameKey("  Pear  ")).toBe("pear");
  });

  test("does not misclassify process choices as experimental ingredients", () => {
    const result = normalizeSharedIngredients([
      row("Apple", "pome"),
      row("Bocheted Honey", "bochet", "experimental"),
      row("Spirit-Soaked Oak", "barrel", "experimental"),
      row("Unclassified", null)
    ]);

    expect(result.some((i) => i.name === "Bocheted Honey")).toBe(false);
    expect(result.some((i) => i.name === "Spirit-Soaked Oak")).toBe(false);
    expect(result.some((i) => i.name === "Unclassified")).toBe(false);
  });

  const invalidPayloads: unknown[] = [
    [],
    {},
    [null],
    [{ label: "Pear", value: "pear", category: "Melomel" }],
    [row("", "fruit")],
    [row("Something", "constructor")],
    [row("Something", "unknown")]
  ];

  for (const [index, payload] of invalidPayloads.entries()) {
    test(`rejects missing, unversioned or invalid catalog case ${index + 1}`, () => {
      expect(() => normalizeSharedIngredients(payload)).toThrow();
    });
  }

  test("loads the endpoint and rejects HTTP, JSON, and old-server failures", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    try {
      fetchSpy.mockResolvedValueOnce(Response.json([row("Pear", "pome")]));
      const result = await fetchSharedIngredients("https://example.test/");
      expect(fetchSpy.mock.calls[0][0]).toBe(
        "https://example.test/api/bjcp-ingredients"
      );
      expect(result.find((i) => i.name === "Pear")?.group).toBe("pome");

      fetchSpy.mockResolvedValueOnce(
        new Response("Unavailable", { status: 503 })
      );
      await expect(
        fetchSharedIngredients("https://example.test")
      ).rejects.toThrow();
      fetchSpy.mockResolvedValueOnce(new Response("invalid JSON"));
      await expect(
        fetchSharedIngredients("https://example.test")
      ).rejects.toThrow();
      fetchSpy.mockResolvedValueOnce(
        Response.json([{ label: "Pear", value: "pear", category: "Melomel" }])
      );
      await expect(
        fetchSharedIngredients("https://example.test")
      ).rejects.toThrow();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  test("passes cancellation through to the request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (_url, options) => {
        if (options?.signal?.aborted)
          throw new DOMException("Aborted", "AbortError");
        throw new Error("Expected an aborted request");
      }
    );
    const controller = new AbortController();
    controller.abort();

    try {
      await expect(
        fetchSharedIngredients("https://example.test", controller.signal)
      ).rejects.toThrow("Aborted");
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("search redirects", () => {
  test("points processes and settings to the right control", () => {
    expect(searchRedirect("smoked honey")).toContain("Experimental");
    expect(searchRedirect("Brett")).toContain("Experimental");
    expect(searchRedirect("iced")).toContain("Experimental");
    expect(searchRedirect("bourbon barrel")).toContain("Wood & barrel");
    expect(searchRedirect("oak")).toContain("Wood & barrel");
    expect(searchRedirect("bochet")).toContain("Bochet");
    expect(searchRedirect("Trójniak")).toContain("Polish");
    expect(searchRedirect("honey")).toContain("assumed");
  });

  test("ignores ordinary ingredients and partial-word lookalikes", () => {
    for (const query of ["", "rice", "licorice", "honeydew", "woodruff", "pear"])
      expect(searchRedirect(query)).toBeNull();
  });
});
