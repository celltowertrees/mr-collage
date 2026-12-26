import { describe, expect, it } from 'vitest';
import Konva from 'konva';
import { withHiddenNodes } from '../utils/stageCapture';

function fakeNode(initialVisible: boolean) {
  let visible = initialVisible;
  return {
    visible(next?: boolean) {
      if (next !== undefined) visible = next;
      return visible;
    },
  } as unknown as Konva.Node;
}

describe('withHiddenNodes', () => {
  it('hides nodes during the callback and restores each node to its prior visibility', () => {
    const shown = fakeNode(true);
    const alreadyHidden = fakeNode(false);

    const seenDuring = withHiddenNodes([shown, alreadyHidden], () => [shown.visible(), alreadyHidden.visible()]);

    expect(seenDuring).toEqual([false, false]);
    expect(shown.visible()).toBe(true);
    expect(alreadyHidden.visible()).toBe(false);
  });

  it('restores visibility even when the callback throws', () => {
    const node = fakeNode(true);
    expect(() =>
      withHiddenNodes([node], () => {
        throw new Error('boom');
      })
    ).toThrow('boom');
    expect(node.visible()).toBe(true);
  });
});
