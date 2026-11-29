import { mcpEndpoint } from "@/lib/platform";

import { CopyField } from "./copy-field";

/**
 * How to connect an agent (MC9) — the same few lines on Settings and on
 * Connected agents, so "where is the MCP address?" has one answer wherever a
 * person looks. Three ways in, each one line: a client that speaks OAuth (it
 * signs in by itself from the address), Claude Code, and a personal token.
 */
export function ConnectSteps() {
  const endpoint = mcpEndpoint();
  return (
    <div className="flex flex-col gap-3" data-mcp-connect>
      <CopyField value={endpoint} label="The MCP address" />
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-[14px] leading-[1.55] text-copy">
        <li>
          <span className="font-semibold text-foreground">Claude, or any app that connects to MCP:</span> add a custom connector with
          this address. It sends you here to choose what it may do and which listings it may touch.
        </li>
        <li>
          <span className="font-semibold text-foreground">Claude Code:</span>{" "}
          <span className="break-all font-mono text-[13px]">claude mcp add --transport http openproduct {endpoint}</span>, then{" "}
          <span className="font-mono text-[13px]">/mcp</span> to sign in.
        </li>
        <li>
          <span className="font-semibold text-foreground">A script:</span> make a personal token below and send it as{" "}
          <span className="font-mono text-[13px]">Authorization: Bearer …</span>.
        </li>
      </ol>
      <p className="m-0 text-[13px] text-muted-foreground">
        Every tool, every scope, and what is not a tool:{" "}
        <a href="/docs/mcp" className="underline underline-offset-[3px] hover:text-foreground">
          /docs/mcp
        </a>
        .
      </p>
    </div>
  );
}
