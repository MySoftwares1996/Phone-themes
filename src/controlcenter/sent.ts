/**
 * The levels a finger has set since it came down. What the phone said before that is old by then: slid up and back again,
 * the first level counted as the one that was there, and the sound stayed as loud as it had been on the way.
 */
export class Sent {
  private readonly last = new Map<string, number>();
  isNew(name: string, level: number, before: number) {
    if ((this.last.get(name) ?? before) === level) return false;
    this.last.set(name, level);
    return true;
  }
  clear() {
    this.last.clear();
  }
}
