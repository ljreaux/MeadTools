import { ExternalLink } from "lucide-react";
import { Streamdown, defaultRehypePlugins, type Components } from "streamdown";
import { isOfficialBjcpLink } from "@/lib/mead2026/chat";

const components: Components = {
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  a: ({ href, children }) =>
    href && isOfficialBjcpLink(href) ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {children}
        <ExternalLink aria-hidden="true" className="ml-1 inline size-3" />
      </a>
    ) : (
      <span>{children}</span>
    ),
  img: () => null
};

// Responses arrive complete. Preserve sanitization without interpreting raw HTML.
const rehypePlugins = [defaultRehypePlugins.sanitize];

export function ChatResponse({ text }: { text: string }) {
  return (
    <Streamdown
      mode="static"
      skipHtml
      controls={false}
      rehypePlugins={rehypePlugins}
      components={components}
      urlTransform={(url, key) =>
        key === "href" && isOfficialBjcpLink(url) ? url : undefined
      }
      className="min-w-0 space-y-3 text-sm leading-relaxed [&_h1]:text-lg [&_h2]:text-base [&_h3]:text-sm"
    >
      {text}
    </Streamdown>
  );
}
