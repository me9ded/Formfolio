import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from '../../src/lib/zod';

const SRC = join(process.cwd(), 'src'); // vitest runs from the extension folder
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

describe('zod never builds code from strings', () => {
  it('runs jitless, so it neither probes for nor uses new Function', () => {
    expect(z.config().jitless).toBe(true);
  });

  it('every source file takes z from src/lib/zod.ts, so the setting is in place before any schema exists', () => {
    const direct = files(SRC)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(join('lib', 'zod.ts')))
      .filter((f) => /from\s+['"]zod(\/[^'"]*)?['"]/.test(readFileSync(f, 'utf8')));
    expect(direct).toEqual([]);
  });
});
