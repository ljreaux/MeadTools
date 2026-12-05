import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatResponse } from "../src/components/ChatResponse";

const render = (text: string) =>
  renderToStaticMarkup(<ChatResponse text={text} />);

describe("chat Markdown replies", () => {
  test("renders emphasis, headings, lists, and official links", () => {
    const html = render(
      "### Suggested style\n\n**M2A** is a *possible fit*.\n\n- Pear\n- Honey\n\n[Cyser](https://www.bjcp.org/style/2026/M2/M2A/cyser/)"
    );

    expect(html).toMatch(/<strong[^>]*>M2A<\/strong>/);
    expect(html).toContain("<em>possible fit</em>");
    expect(html).toContain("<h3");
    expect(html).toContain("<ul");
    expect(html).toContain("<li");
    expect(html).toContain(
      'href="https://www.bjcp.org/style/2026/M2/M2A/cyser/"'
    );
    expect(html).toContain('rel="noopener noreferrer"');
  });

  test("keeps unsupported links as text and blocks HTML and remote images", () => {
    const html = render(
      '[Other](https://example.com) [Unsafe](javascript:alert) ![Tracking](https://example.com/pixel)\n\n<script>alert(1)</script><img src="https://example.com/track">'
    );

    expect(html).toContain("Other");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
  });
});
