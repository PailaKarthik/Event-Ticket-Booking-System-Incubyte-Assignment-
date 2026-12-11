import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';

test('SQLite preserves a value after closing and reopening the file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ticket-booking-'));
  const filename = join(directory, 'setup.sqlite');

  try {
    const writer = new DatabaseSync(filename);
    try {
      writer.exec('CREATE TABLE setup_check (value TEXT NOT NULL)');
      writer.prepare('INSERT INTO setup_check (value) VALUES (?)').run('persisted');
    } finally {
      writer.close();
    }

    const reader = new DatabaseSync(filename, { readOnly: true });
    try {
      expect(reader.prepare('SELECT value FROM setup_check').get()?.value).toBe('persisted');
    } finally {
      reader.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
});
