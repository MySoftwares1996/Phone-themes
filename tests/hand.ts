// A finger as React Native tells of it: who is asked, in which order, and who has it. PanResponder does its own arithmetic.
import { act, type ReactTestInstance } from 'react-test-renderer';

type Said = ((event: unknown) => unknown) | undefined;

/** Everything drawn round this, itself first, outwards. */
const outwards = (from: ReactTestInstance | null) => {
  const all: ReactTestInstance[] = [];
  for (let n = from; n; n = n.parent) if (typeof n.type === 'string') all.push(n);
  return all;
};

export class Hand {
  has: ReactTestInstance | null = null;
  private readonly on: ReactTestInstance[];
  private at = { x: 0, y: 0 };
  private from = { x: 0, y: 0 };
  private was = { x: 0, y: 0 };
  private now = 1000;

  constructor(on: ReactTestInstance) {
    this.on = outwards(on);
  }

  private event(up = false) {
    const touch = { pageX: this.at.x, pageY: this.at.y, locationX: this.at.x, locationY: this.at.y, timestamp: this.now, identifier: 0 };
    const spot = {
      touchActive: !up, startPageX: this.from.x, startPageY: this.from.y, startTimeStamp: 1000, currentPageX: this.at.x, currentPageY: this.at.y,
      currentTimeStamp: this.now, previousPageX: this.was.x, previousPageY: this.was.y, previousTimeStamp: this.now - 16,
    };
    return {
      nativeEvent: { ...touch, touches: up ? [] : [touch], changedTouches: [touch] },
      touchHistory: { touchBank: [spot], numberActiveTouches: up ? 0 : 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: this.now },
      persist: () => {}, stopPropagation: () => {}, preventDefault: () => {}, isPropagationStopped: () => false,
    };
  }

  private tell(who: ReactTestInstance | null, what: string, up = false) {
    return (who?.props[`onResponder${what}`] as Said)?.(this.event(up));
  }

  /** As in React Native's own code: the one that asks is told that it has the finger before the one that has it is asked. */
  private ask(kind: 'Start' | 'Move') {
    const asked = this.has ? this.on.slice(this.on.indexOf(this.has) + 1) : this.on;
    const says = (n: ReactTestInstance, when: string) => (n.props[`on${kind}ShouldSetResponder${when}`] as Said)?.(this.event()) === true;
    const wants = [...asked].reverse().find((n) => says(n, 'Capture')) ?? asked.find((n) => says(n, ''));
    if (!wants) return;
    this.tell(wants, 'Grant');
    if (this.has) {
      if (this.has.props.onResponderTerminationRequest && !this.tell(this.has, 'TerminationRequest')) return void this.tell(wants, 'Reject');
      this.tell(this.has, 'Terminate');
    }
    this.has = wants;
  }

  down(x: number, y: number) {
    this.at = this.from = this.was = { x, y };
    act(() => {
      this.ask('Start');
      this.tell(this.has, 'Start');
    });
  }

  /** By this much, in steps of a few dp. */
  move(dx: number, dy: number, steps = 10) {
    const { x, y } = this.at;
    for (let i = 1; i <= steps; i++) {
      this.was = this.at;
      this.at = { x: x + (dx * i) / steps, y: y + (dy * i) / steps };
      this.now += 16;
      act(() => {
        this.ask('Move');
        this.tell(this.has, 'Move');
      });
    }
  }

  up() {
    this.now += 16;
    act(() => {
      this.tell(this.has, 'End', true);
      this.tell(this.has, 'Release', true);
    });
    this.has = null;
  }
}
