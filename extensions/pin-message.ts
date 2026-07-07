import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type PinState = { entryId?: string; role?: string; text?: string; cleared?: boolean };

const CUSTOM_TYPE = "pin-message";
const WIDGET_ID = "pin-message";

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block: any) => block?.type === "text")
    .map((block: any) => block.text)
    .join("\n")
    .trim();
}

function preview(text: string, max = 90): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

function widgetLines(pin?: PinState): string[] | undefined {
  if (!pin?.text || pin.cleared) return undefined;
  const lines = pin.text.split("\n").slice(0, 8);
  if (pin.text.split("\n").length > lines.length) lines.push("…");
  return [`📌 pinned ${pin.role ?? "message"} (${pin.entryId ?? ""})`, ...lines];
}

function candidates(ctx: any) {
  return ctx.sessionManager
    .getBranch()
    .slice()
    .reverse()
    .filter((entry: any) => entry.type === "message" && ["user", "assistant"].includes(entry.message?.role))
    .map((entry: any) => {
      const text = textOf(entry.message.content);
      return text
        ? {
            id: entry.id,
            role: entry.message.role,
            text,
            label: `${entry.id} ${entry.message.role}: ${preview(text)}`,
          }
        : undefined;
    })
    .filter(Boolean);
}

export default function (pi: ExtensionAPI) {
  let pin: PinState | undefined;

  const applyWidget = (ctx: any) => ctx.ui.setWidget(WIDGET_ID, widgetLines(pin));

  pi.on("session_start", (_event, ctx) => {
    pin = undefined;
    for (const entry of ctx.sessionManager.getEntries() as any[]) {
      if (entry.type === "custom" && entry.customType === CUSTOM_TYPE) pin = entry.data;
    }
    if (ctx.hasUI) applyWidget(ctx);
  });

  pi.registerCommand("pin", {
    description: "Pin a previous user or assistant message above the editor",
    handler: async (_args, ctx) => {
      const items = candidates(ctx);
      if (!items.length) return ctx.ui.notify("No messages to pin", "warning");

      const choice = await ctx.ui.select("Pin which message?", items.map((item: any) => item.label));
      const item = items.find((item: any) => item.label === choice);
      if (!item) return;

      pin = { entryId: item.id, role: item.role, text: item.text };
      pi.appendEntry(CUSTOM_TYPE, pin);
      applyWidget(ctx);
      ctx.ui.notify("Pinned message", "info");
    },
  });

  pi.registerCommand("pin-clear", {
    description: "Clear the pinned message widget",
    handler: async (_args, ctx) => {
      pin = { cleared: true };
      pi.appendEntry(CUSTOM_TYPE, pin);
      applyWidget(ctx);
      ctx.ui.notify("Cleared pinned message", "info");
    },
  });
}
