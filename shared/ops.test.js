import { describe, expect, test } from 'vitest';
import { applyOp, validPath } from './ops.js';

const files = [
  { path: 'a/x.py', content: '1' },
  { path: 'a/nested/y.py', content: '2' },
  { path: 'b.py', content: '3' },
];

describe('shared/ops.js', () => {
  test('validPath allows clean paths and rejects traversal/invalid ones', () => {
    expect(validPath('src/main.cpp')).toBe(true);
    expect(validPath('dir/.keep')).toBe(true);
    expect(validPath('../etc/passwd')).toBe(false);
    expect(validPath('/abs/path.py')).toBe(false);
    expect(validPath('a\\b.py')).toBe(false);
    expect(validPath('a//b.py')).toBe(false);
    expect(validPath('')).toBe(false);
  });

  test('write creates and updates files immutably', () => {
    const updated = applyOp(files, { type: 'write', path: 'a/x.py', content: '99' });
    expect(updated.find((f) => f.path === 'a/x.py').content).toBe('99');
    expect(files[0].content).toBe('1');

    const created = applyOp(files, { type: 'write', path: 'c/new.js', content: 'hi' });
    expect(created).toHaveLength(4);
  });

  test('rename folder moves children and blocks self-nested move', () => {
    const moved = applyOp(files, { type: 'rename', from: 'a', to: 'z' });
    expect(moved.map((f) => f.path)).toEqual(['z/x.py', 'z/nested/y.py', 'b.py']);

    const selfMoved = applyOp(files, { type: 'rename', from: 'a', to: 'a/sub' });
    expect(selfMoved).toEqual(files);
  });

  test('delete folder removes children without affecting siblings', () => {
    expect(applyOp(files, { type: 'delete', path: 'a' })).toEqual([{ path: 'b.py', content: '3' }]);
  });
});
