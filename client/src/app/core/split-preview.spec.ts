import { previewSplit } from './split-preview';

describe('previewSplit', () => {
  const memberOrder = ['cole', 'sean', 'sam'];

  it('splits evenly and gives leftover cents to the payer', () => {
    const result = previewSplit({
      items: [{ amountCents: 1000, memberIds: ['cole', 'sean', 'sam'] }],
      fees: [],
      totalCents: 1000,
      payerId: 'cole',
      memberOrder,
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.shares.get('cole')).toBe(334); // 333 + the 1 leftover cent
    expect(result.shares.get('sean')).toBe(333);
    expect(result.shares.get('sam')).toBe(333);
  });

  it('shares always add up to the receipt total', () => {
    const result = previewSplit({
      items: [
        { amountCents: 3000, memberIds: ['cole', 'sean', 'sam'] },
        { amountCents: 1550, memberIds: ['cole', 'sean'] },
      ],
      fees: [{ amountCents: 300 }],
      totalCents: 4850,
      payerId: 'cole',
      memberOrder,
    });
    if (!result.ok) throw new Error(result.message);
    const sum = [...result.shares.values()].reduce((a, b) => a + b, 0);
    expect(sum).toBe(4850);
    expect(result.shares.get('cole')).toBe(1893);
  });

  it('explains the problem when items and fees do not match the total', () => {
    const result = previewSplit({
      items: [{ amountCents: 1000, memberIds: ['cole'] }],
      fees: [],
      totalCents: 1500,
      payerId: 'cole',
      memberOrder,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('$10.00');
  });
});
