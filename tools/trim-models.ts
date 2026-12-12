import { NodeIO } from '@gltf-transform/core';
import { fileURLToPath } from 'node:url';
import { characterClips, playerClips } from '../src/animation-names.ts';

const needed = new Set<string>(Object.values(characterClips));
const playerOnly = new Set<string>(Object.values(playerClips));
const io = new NodeIO();
for (const model of ['player', 'mage', 'guard', 'hooded', 'skeleton']) {
  const file = fileURLToPath(new URL(`../public/models/${model}.glb`, import.meta.url));
  const asset = await io.read(file);
  const root = asset.getRoot();
  for (const clip of root.listAnimations()) {
    const name = clip.getName();
    if (needed.has(name) && (model === 'player' || !playerOnly.has(name))) continue;
    clip.listChannels().forEach((channel) => channel.dispose());
    clip.listSamplers().forEach((sampler) => sampler.dispose());
    clip.dispose();
  }
  for (const accessor of root.listAccessors()) {
    if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();
  }
  await io.write(file, asset);
}
