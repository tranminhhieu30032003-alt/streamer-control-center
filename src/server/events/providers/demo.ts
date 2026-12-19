import { BaseProvider } from "../provider";
import { randomDemoEvent } from "../demo-data";

/**
 * Demo Provider: emits a steady stream of synthetic events so every overlay can be tested
 * without a real TikTok connection. Reports status DEMO – never CONNECTED.
 */
export class DemoProvider extends BaseProvider {
  readonly id = "demo";
  readonly isDemo = true;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly intervalMs: [number, number] = [1500, 4000]) {
    super();
  }

  protected connectedStatus() {
    return "DEMO" as const;
  }

  protected async doConnect() {
    this.schedule();
  }

  protected async doDisconnect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule() {
    const [min, max] = this.intervalMs;
    this.timer = setTimeout(() => {
      if (!this.wantConnected) return;
      this.emit(randomDemoEvent());
      this.schedule();
    }, min + Math.random() * (max - min));
  }
}
