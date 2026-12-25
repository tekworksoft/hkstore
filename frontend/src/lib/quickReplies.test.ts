import { describe, expect, it } from 'vitest';
import { fillReply } from './quickReplies';

describe('fillReply', () => {
  it('puts the first name in place of {name}', () => {
    expect(fillReply('Salam {name}, your order is on the way.', 'Sana Malik')).toBe('Salam Sana, your order is on the way.');
  });
  it('reads cleanly when there is no name', () => {
    expect(fillReply('Salam {name}, thank you.', null)).toBe('Salam, thank you.');
  });
});
