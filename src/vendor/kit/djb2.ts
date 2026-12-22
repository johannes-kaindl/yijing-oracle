// vendored from code-kit@0.131.0, src/ts/pure/djb2.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// New in code-kit (Welle 48, C7): the same loop stood twice, character for character: vault-retrieval `core/integrator.ts` (`hashText`, the
// value is stored with every link proposal) and yijing-oracle `core/image-scene.ts` (`hashString`, picks the image scene of a question).
//
// THIS IS A DATA CONTRACT: both carriers depend on the exact value, so this computes bit for bit what their loops compute and a test holds
// a copy of the loop against it. It is NOT `fnv1a32` (`pure/fnv1a`): another hash would mark every stored proposal stale and give an old
// question another scene. New code takes `fnv1a32`; this is for values that already exist.
//
// Not a cryptographic hash. Linear in the length.

/** djb2 (`h = h * 33 + code`, start 5381), 32 bit, over the UTF-16 code units of `text`, as an unsigned number. */
export function djb2(text: string): number {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}
