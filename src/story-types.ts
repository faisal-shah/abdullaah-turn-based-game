export interface Choice {
  text: string;
  target: number;
}

export interface StoryBlock {
  kind: 'paragraph' | 'quote';
  paragraphs: string[];
  attribution?: string;
}

export interface Scene {
  id: number;
  title: string;
  blocks: StoryBlock[];
  choices: Choice[];
  ending: boolean;
  loopTo: number | null;
}
