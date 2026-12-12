import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Choice, Scene, StoryBlock } from '../src/story-types.ts';

const heading = /^## Scene (\d+) — ([^\n]+)$/gm;
const paragraphs = (text: string) => text.trim().split(/\n\s*\n/).map((part) => part.replace(/\s*\n\s*/g, ' '));

function parseBlocks(text: string): StoryBlock[] {
  return text.trim().split(/\n\s*\n/).map((part) => {
    if (!part.startsWith('>')) return { kind: 'paragraph', paragraphs: paragraphs(part) };
    const lines = part.split('\n').map((line) => {
      if (!line.startsWith('>')) throw new Error(`Invalid block quote: ${line}`);
      return line.replace(/^> ?/, '');
    });
    const attribution = lines.at(-1)?.startsWith('— ') ? lines.pop() : undefined;
    return { kind: 'quote', paragraphs: paragraphs(lines.join('\n')), attribution };
  });
}

function parseChoices(text: string, id: number): Choice[] {
  if (!/^1\. /.test(text)) throw new Error(`Scene ${id} has an invalid choice list`);
  return text.split(/\n(?=\d+\. )/).map((choice, index) => {
    const entry = /^(\d+)\. (.+?)\s*→ Scene (\d+)$/.exec(choice.replace(/\s*\n\s*/g, ' '));
    if (!entry || Number(entry[1]) !== index + 1) throw new Error(`Scene ${id} has an invalid choice: ${choice}`);
    return { text: entry[2], target: Number(entry[3]) };
  });
}

export function parseStory(markdown: string): Scene[] {
  markdown = markdown.replaceAll('\r\n', '\n');
  const matches = [...markdown.matchAll(heading)];
  if (!matches.length || matches.length !== [...markdown.matchAll(/^## Scene\b/gm)].length) {
    throw new Error('Missing or malformed scene headings');
  }
  const scenes = matches.map((match, index): Scene => {
    const id = Number(match[1]);
    const body = markdown.slice(match.index + match[0].length, matches[index + 1]?.index).trim();
    const ending = /\n\*\*The End\.(?: \(Or the beginning: go to Scene (\d+)\.\))?\*\*$/.exec(body);
    const [prose, choices] = (ending ? body.slice(0, ending.index) : body).split(/\n\*\*Choices\*\*\n/);
    if (!prose.trim() || Boolean(ending) === Boolean(choices) || prose.includes('→ Scene')) {
      throw new Error(`Scene ${id} needs prose and exactly one ending or choice list`);
    }
    return {
      id,
      title: match[2],
      blocks: parseBlocks(prose),
      choices: choices ? parseChoices(choices.trim(), id) : [],
      ending: Boolean(ending),
      loopTo: ending?.[1] ? Number(ending[1]) : null,
    };
  });
  const ids = new Set(scenes.map(({ id }) => id));
  if (ids.size !== scenes.length || !ids.has(1)) throw new Error('Missing opening scene or duplicate scene number');
  for (const scene of scenes) {
    const targets = scene.choices.map(({ target }) => target);
    if (scene.loopTo !== null) targets.push(scene.loopTo);
    for (const target of targets) {
      if (!ids.has(target)) throw new Error(`Scene ${scene.id} points to missing scene ${target}`);
    }
  }
  return scenes;
}

if (import.meta.main) {
  const source = new URL('../notes/completed-story.md', import.meta.url);
  const output = new URL('../src/data/story.json', import.meta.url);
  const story = parseStory(readFileSync(source, 'utf8'));
  mkdirSync(new URL('.', output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(story, null, 2)}\n`);
}
