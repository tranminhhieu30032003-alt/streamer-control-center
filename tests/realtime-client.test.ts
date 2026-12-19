import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RealtimeClient } from "@/lib/realtime/client";
import { WS_CLOSE } from "@/lib/realtime/protocol";

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(d: string) {
    this.sent.push(d);
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
}

describe("RealtimeClient", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
  });
  afterEach(() => vi.useRealTimers());

  const make = () =>
    new RealtimeClient({
      baseUrl: "https://overlay.example.com",
      token: "tok_abcdefghijklmnopqrstuvwxyz",
      WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
      heartbeatMs: 1000,
    });

  it("builds a wss URL with the token", () => {
    const c = make();
    expect(c.url()).toBe("wss://overlay.example.com/ws?token=tok_abcdefghijklmnopqrstuvwxyz");
  });

  it("reconnects with backoff after an unexpected close", () => {
    const c = make();
    const states: string[] = [];
    c.onState((s) => states.push(s));
    c.start();
    FakeSocket.instances[0].open();
    FakeSocket.instances[0].close(1006);
    expect(c.state).toBe("reconnecting");
    vi.advanceTimersByTime(600);
    expect(FakeSocket.instances.length).toBe(2);
    FakeSocket.instances[1].open();
    expect(c.state).toBe("open");
    expect(states).toContain("reconnecting");
    c.stop();
  });

  it("stops for good when the token is revoked", () => {
    const c = make();
    c.start();
    FakeSocket.instances[0].open();
    FakeSocket.instances[0].close(WS_CLOSE.TOKEN_REVOKED);
    expect(c.state).toBe("unauthorized");
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances.length).toBe(1);
  });

  it("recycles a half-open socket when pongs stop arriving", () => {
    const c = make();
    c.start();
    FakeSocket.instances[0].open();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.instances[0].sent.some((s) => s.includes('"ping"'))).toBe(true);
    vi.advanceTimersByTime(3000); // > 2.5 × heartbeat without any message
    expect(c.state).toBe("reconnecting");
    c.stop();
  });

  it("delivers parsed messages and ignores pongs", () => {
    const c = make();
    const got: unknown[] = [];
    c.onMessage((m) => got.push(m));
    c.start();
    FakeSocket.instances[0].open();
    FakeSocket.instances[0].onmessage?.({ data: JSON.stringify({ t: "pong", ts: 1 }) });
    FakeSocket.instances[0].onmessage?.({ data: JSON.stringify({ t: "stats", reason: "x" }) });
    FakeSocket.instances[0].onmessage?.({ data: "not json" });
    expect(got).toEqual([{ t: "stats", reason: "x" }]);
    c.stop();
  });
});
