import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { db } from '../../src/lib/db';

it('Einträge aus Version 1 der Datenbank bleiben erhalten', async () => {
  const alt = new Dexie('tellerblick');
  alt.version(1).stores({ meals: 'id, datum, zeit', photos: 'id', weights: 'datum', targets: 'ab', settings: 'id' });
  await alt.table('meals').put({ id: 'm', datum: '2026-12-28', zeit: 1 });
  await alt.table('settings').put({ id: 'ich', code: 'x' });
  alt.close();
  expect(await db.meals.count()).toBe(1);
  expect((await db.settings.get('ich'))?.code).toBe('x');
  expect(await db.volleTage.count()).toBe(0);
  expect(await db.uebertragen.count()).toBe(0);
});
