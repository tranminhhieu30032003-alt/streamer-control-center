/** Bounded LRU set used as a fast first line of duplicate detection (DB unique key is the second). */
export class LruSet {
  private map = new Map<string, true>();
  constructor(private readonly max = 5000) {}

  /** Returns true if the key was already present; otherwise records it. */
  seen(key: string): boolean {
    if (this.map.has(key)) {
      this.map.delete(key);
      this.map.set(key, true);
      return true;
    }
    this.map.set(key, true);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
    return false;
  }

  delete(key: string) {
    this.map.delete(key);
  }

  get size() {
    return this.map.size;
  }
}
