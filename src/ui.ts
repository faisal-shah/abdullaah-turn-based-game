import type { StoryBlock } from './story-types';

export function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function appendProse(parent: HTMLElement, text: string): void {
  for (const token of text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)) {
    const strong = token.startsWith('**') && token.endsWith('**');
    const emphasis = token.startsWith('*') && token.endsWith('*');
    if (!strong && !emphasis) {
      parent.append(token);
      continue;
    }
    const span = document.createElement(strong ? 'strong' : 'em');
    const markerLength = strong ? 2 : 1;
    span.textContent = token.slice(markerLength, -markerLength);
    parent.append(span);
  }
}

export function renderBlock(block: StoryBlock): HTMLElement {
  const group = document.createElement(block.kind === 'quote' ? 'blockquote' : 'div');
  group.className = block.attribution ? 'epigraph' : 'prose-block';
  if (block.paragraphs[0]?.startsWith('*(New scene.')) group.classList.add('script-note');
  for (const text of block.paragraphs) {
    const paragraph = document.createElement('p');
    appendProse(paragraph, text);
    group.append(paragraph);
  }
  if (block.attribution) {
    const cite = document.createElement('cite');
    appendProse(cite, block.attribution);
    group.append(cite);
  }
  return group;
}

export function choiceButton(text: string, action: () => void, key?: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'choice';
  const marker = document.createElement('span');
  marker.className = 'choice-marker';
  marker.textContent = key ? String(key) : '↺';
  marker.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  appendProse(label, text);
  const arrow = document.createElement('span');
  arrow.className = 'choice-arrow';
  arrow.textContent = '→';
  arrow.setAttribute('aria-hidden', 'true');
  button.append(marker, label, arrow);
  button.addEventListener('click', action);
  if (key) button.setAttribute('aria-keyshortcuts', String(key));
  return button;
}
