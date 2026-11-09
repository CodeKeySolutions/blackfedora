import { test } from 'node:test';
import assert from 'node:assert/strict';

test('client: player and family autocomplete resolves names to IDs and rejects incomplete or ambiguous targets', async () => {
  const load = (name: string) => import('../../client/' + name + '.js');
  const [state, picker, messages, stash, mod] = await Promise.all([
    load('core/state'), load('components/entity-picker'),
    load('features/messages/actions'), load('features/stash/actions'),
    load('features/mod/actions'),
  ]);
  state.setCurrentPlayer({ uid: 'self', state: {}, messaging: { canSend: true } });
  state.worldState.players = {
    self: { name: 'Myself' }, alice: { name: 'Alice <Ace>' }, bob: { name: 'Bob' },
  };
  state.worldState.fams = { family1: { name: 'The Aces', tag: 'ACE' } };
  const fields: Record<string, string> = {
    'pm-to': '  ALICE <ACE>  ', 'pm-body': 'Hello', sto: 'Bob', sq: '1',
    modplayer: 'Alice <Ace>', modfam: 'The Aces [ACE]',
  };
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const oldFetch = globalThis.fetch;
  const calls: any[] = [];
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { getElementById: (id: string) => ({ value: fields[id] || '' }) },
  });
  globalThis.fetch = async (_url, init) => {
    calls.push(JSON.parse(init!.body as string));
    return new Response(JSON.stringify({ state: {}, result: { ok: false } }));
  };
  try {
    const choices = picker.playerChoices();
    assert.ok(!choices.some(([id]: string[]) => id === 'self'));
    assert.ok(picker.playerChoices(true).some(([id]: string[]) => id === 'self'));
    const html = picker.entityPicker('pm-to', 'Recipient', choices, 'alice');
    assert.match(html, /list="pm-to-suggestions"/);
    assert.match(html, /value="Alice &lt;Ace&gt;"/);
    assert.doesNotMatch(html, /<select|Alice <Ace>/);

    await messages.messageActions.pmsend();
    assert.equal(calls.at(-1).args.tid, 'alice');
    await stash.stashActions.send();
    assert.equal(calls.at(-1).args.to, 'bob');
    await mod.modActions.modmute({});
    assert.equal(calls.at(-1).args.uid, 'alice');
    await mod.modActions.modfamrename();
    assert.equal(calls.at(-1).args.fid, 'family1');
    fields.modfam = 'ace';
    await mod.modActions.modclearcrest();
    assert.equal(calls.at(-1).args.fid, 'family1');

    for (const value of ['', 'Ali', 'Unknown']) {
      fields['pm-to'] = fields.sto = fields.modplayer = fields.modfam = value;
      const count = calls.length;
      assert.equal((await messages.messageActions.pmsend()).ok, false);
      assert.equal((await stash.stashActions.send()).ok, false);
      assert.equal((await mod.modActions.modmute({})).ok, false);
      assert.equal((await mod.modActions.modfamrename()).ok, false);
      assert.equal(calls.length, count, 'invalid names never submit an action');
    }
    state.worldState.players.other = { name: 'Bob' };
    fields.sto = 'Bob';
    assert.equal(picker.selectedEntity('sto', picker.playerChoices()), '');
    fields.sto = 'bob';
    assert.equal(picker.selectedEntity('sto', picker.playerChoices()), '');
    fields.sto = 'alice';
    assert.equal(picker.selectedEntity('sto', picker.playerChoices()), 'alice');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
