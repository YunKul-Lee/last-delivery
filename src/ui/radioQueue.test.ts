import { expect, test } from 'vitest';
import { interrupt } from './radioQueue';

const line = (text: string) => ({ speaker: '하로', text });

test('radio cuts in front and the interrupted line comes back', () => {
  const q = interrupt([{ line: line('a') }], line('b'), false);
  expect(q.map((e) => e.line.text)).toEqual(['b', 'a']);
});

test('replace drops stale radio lines but keeps story lines', () => {
  const q = interrupt(interrupt([{ line: line('story') }], line('danger'), true), line('clear'), true);
  expect(q.map((e) => e.line.text)).toEqual(['clear', 'story']);
});
