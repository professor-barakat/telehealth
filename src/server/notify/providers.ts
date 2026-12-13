import "server-only";

/**
 * T-069: outside delivery channels. Each channel has a provider chosen by env
 * (NOTIFY_SMS_PROVIDER, NOTIFY_WHATSAPP_PROVIDER, NOTIFY_EMAIL_PROVIDER). Only the "fake" provider
 * ships today: it records messages in memory and the server log, so the whole flow (templates,
 * opt-out, outbox, retries) runs without accounts. A real provider (an Egyptian SMS gateway,
 * WhatsApp Cloud API, an e-mail service) is one class implementing MessageProvider.
 */
export type Channel = "sms" | "whatsapp" | "email";
export const CHANNELS: Channel[] = ["sms", "whatsapp", "email"];

export interface OutgoingMessage { to: string; subject?: string; text: string }

export interface MessageProvider {
  name: string;
  send(msg: OutgoingMessage): Promise<{ ref: string }>;
}

export const fakeSent: (OutgoingMessage & { channel: Channel; ref: string })[] = [];

class FakeProvider implements MessageProvider {
  name = "fake";
  constructor(private channel: Channel) {}
  async send(msg: OutgoingMessage) {
    if (msg.to.includes("fail-delivery")) throw new Error("fake provider: delivery refused");
    const ref = `fake-${this.channel}-${fakeSent.length + 1}`;
    fakeSent.push({ ...msg, channel: this.channel, ref });
    if (process.env.NODE_ENV !== "test") console.info(`[notify:${this.channel}] to=${msg.to} ${msg.subject ?? ""} ${msg.text}`);
    return { ref };
  }
}

export function providerFor(channel: Channel): MessageProvider {
  const name = (process.env[`NOTIFY_${channel.toUpperCase()}_PROVIDER`] ?? "fake").toLowerCase();
  if (name === "fake") return new FakeProvider(channel);
  throw new Error(`notification provider "${name}" for ${channel} is not set up`);
}

/** Channels that get a copy of in-app notifications. Default: SMS and e-mail. */
export function enabledChannels(): Channel[] {
  const raw = process.env.NOTIFY_CHANNELS ?? "sms,email";
  return raw.split(",").map((s) => s.trim()).filter((s): s is Channel => (CHANNELS as string[]).includes(s));
}
