export interface SpeechItem {
  id: string;
  text: string;
}

/**
 * Reads one item at a time. When more than `max` items wait, the oldest waiting ones are dropped:
 * on a busy LIVE a late comment is worth less than a current one.
 */
export class SpeechQueue<T extends SpeechItem> {
  private waiting: T[] = [];
  private current: T | null = null;

  constructor(
    private readonly speak: (item: T) => Promise<boolean>,
    private readonly on: { start: (item: T) => void; end: (item: T, spoken: boolean) => void; drop: (item: T) => void },
  ) {}

  get size() {
    return this.waiting.length;
  }

  push(item: T, max: number) {
    this.waiting.push(item);
    while (this.waiting.length > max) this.on.drop(this.waiting.shift()!);
    void this.next();
  }

  clear() {
    for (const item of this.waiting.splice(0)) this.on.drop(item);
  }

  private async next() {
    if (this.current) return;
    const item = this.waiting.shift();
    if (!item) return;
    this.current = item;
    this.on.start(item);
    const spoken = await this.speak(item).catch(() => false);
    this.current = null;
    this.on.end(item, spoken);
    void this.next();
  }
}
