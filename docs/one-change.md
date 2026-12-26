# One change, step by step

[Léelo en español](un-cambio.md)

What happens between `node scripts/produccion.mjs ship 3` and change 3 being live, in the order the program does it.
The code is in Spanish. This is the same function with its names translated, so you can read it here and then open
[the real one](../scripts/lib/produccion.mjs): look for `subirlo`, which means "ship it".

Before this, the person has signed the list, Claude has written the change on its own branch, and the reviewer has read
that exact commit, or is reading it: steps 1 to 5 don't touch production, so they don't wait.

If changes 1 and 2 are underneath and haven't shipped, they go with it. The recipe is the same: `join` puts each one in
its own commit, and everything after that happens once for all three. What happens when they can't go together is in
[`tanda.mjs`](../scripts/lib/produccion/tanda.mjs) and in `subir`, right above `subirlo`.

```js
/** Each step returns null to go on, or what to say if this is as far as it gets. */
async function shipIt(root, sig, change, branch) {
  // 1. Is it this one's turn? If it was cut off halfway last time, that gets finished first
  const pending = notItsTurn(sig, change) ?? (await finishWhatWasCut(root, sig, change));
  if (pending) return pending;
  // If an earlier rehearsal touched production, nothing else goes out until the list is signed again
  if (sig.rehearse && sig.rehearsalNo) return wait(root, sig, change, sig.rehearsalNo);

  // 2. It's the same commit the reviewer has read, or is reading, with no key in it and nothing that needs its own yes
  const reviewed = whatWasReviewed(sig, change, branch);
  if ('no' in reviewed) return reviewed;
  if (reviewed.waits) return wait(root, sig, change, reviewed.waits, reviewed.wayOut);

  // 3. Production is healthy before touching it. If not, later nobody could tell who broke it
  const broken = await alreadyBroken(sig);
  if (broken) return broken;

  // 4. The tests run on the change joined with the latest production, which is what will really ship
  bringUpToDate(sig);
  const joined = join(root, sig, change, reviewed);
  if ('no' in joined) return joined;
  const ship = { ...reviewed, ...joined };
  const result = await run(sig.tests, sig.folder, { extra: { CI: '1' } });
  if (!result.ok) return testsFailed(sig, change, ship, result);

  // 5. The rehearsal on a copy, if they signed where
  const notReady = sig.rehearse ? await rehearse(root, sig, change, ship) : null;
  if (notReady) return notReady;

  // 6. Without the reviewer's "pass" it doesn't go out. If it's still reading, wait for it
  const without = await waitForTheReviewer(root, sig, change);
  if (without) return doesNotShip(sig, ship.reviewedBranch, without, change);

  // 7. Out it goes: as a pull request for someone on the team, or to production
  if (sig.byPr) return leaveItInAPr(root, sig, change, { ...ship, result });
  const refused = toTheRemote(root, sig, change, ship);
  if (refused) return refused;

  // 8. Deploy it and look. If it isn't healthy, it goes back to the version before on its own
  return deployAndLook(root, sig, change);
}
```

## Why each step is there

| | In the code | What it prevents | The test that proves it |
|---|---|---|---|
| 1 | `noLeToca`, `terminarLoCortado` | Two changes at once, or a second one on top of a site that isn't healthy | [`produccion-cortes`](../scripts/pruebas/produccion-cortes.test.mjs) |
| 2 | `loRevisado` | Getting one version approved and shipping another. If one letter changes, the commit changes, and it has to be reviewed again. If it's only a few words, whoever changed them reads them again ([`solo-texto.mjs`](../scripts/lib/produccion/solo-texto.mjs)) | [`produccion-sube`](../scripts/pruebas/produccion-sube.test.mjs) |
| 3 | `yaEstabaMala` | Blaming the change for something that was already wrong | [`produccion-dana`](../scripts/pruebas/produccion-dana.test.mjs) |
| 4 | `juntar`, `noPasoLasPruebas` | Tests that pass on the branch and fail next to what someone else shipped yesterday | [`produccion-cuida`](../scripts/pruebas/produccion-cuida.test.mjs) |
| 5 | `ensayar` | Finding out in production what no test covers | [`produccion-ensayo`](../scripts/pruebas/produccion-ensayo.test.mjs), [`produccion-tanda-falla`](../scripts/pruebas/produccion-tanda-falla.test.mjs) |
| 6 | `esperarAlGuardian` | Shipping something nobody else looked at, or before the answer comes | [`produccion-revisor`](../scripts/pruebas/produccion-revisor.test.mjs) |
| 7 | `dejarEnUnPr`, `alRemoto` | Pushing over someone's work, or to a branch that only takes pull requests | [`produccion-pr`](../scripts/pruebas/produccion-pr.test.mjs) |
| 8 | `desplegarYMirar`, `volverALaSana` | Calling it done because the deploy command ended well | [`produccion-encima`](../scripts/pruebas/produccion-encima.test.mjs) |

## Four questions worth asking

**What if the program dies between the push and the deploy?** Before each step that leaves this computer, it writes down
where it is: `alRemoto` saves the change as `subiendo` ("going up") before the push, and `desplegarYMirar` saves the step
before the deploy. The next run starts in `terminarLoCortado`, which doesn't trust the note alone: it asks the remote
whether the commit got there. If it did and the deploy isn't on record, it deploys again. Doing that twice harms nothing;
calling it live when it never went out does. If someone pushed on top in the meantime, it deploys nothing, because nobody
tested the two together.

**What if someone pushes to `main` while the tests run?** `join` wrote down where production was. `alRemoto` checks that
it is still there before moving anything, and the push isn't forced, so the remote refuses it too. Nothing ships, and the
next run starts from the new production.

**Who says the person signed?** `sinSuFirmo`, before any of this. It looks for their "I sign" in the file where Claude
Code keeps that conversation. A signature file that some program left behind isn't enough. What a program running as you
could still forge is in [the known limits](architecture.md#what-it-does-not-do-and-what-gets-past-it).

**What gets past all eight?** A mistake that no test covers, the reviewer doesn't see and the page doesn't show. The
reviewer is also Claude, so it can miss what Claude missed. Healthy means that the address answers three times in a row
with the phrase you chose, if you chose one, and nothing more. That's why the changes are small, and each one is a single
commit that can be taken out.

What the signature and a change hold, field by field: [`tipos.d.mts`](../scripts/lib/produccion/tipos.d.mts).
The rest of the design: [how Atajo is built](architecture.md).
