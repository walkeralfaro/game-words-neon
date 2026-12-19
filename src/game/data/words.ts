import type { WordData } from '../types';

/**
 * Word content for all levels (docs/GDD.md).
 * Letter positions inside each level reference the index in `word`.
 */
export const WORDS: WordData[] = [
  { id: 'cat', word: 'CAT', translationEs: 'gato', iconId: 'cat' },
  { id: 'dog', word: 'DOG', translationEs: 'perro', iconId: 'dog' },
  { id: 'sun', word: 'SUN', translationEs: 'sol', iconId: 'sun' },
  { id: 'moon', word: 'MOON', translationEs: 'luna', iconId: 'moon' },
  { id: 'apple', word: 'APPLE', translationEs: 'manzana', iconId: 'apple' },
  { id: 'house', word: 'HOUSE', translationEs: 'casa', iconId: 'house' },
  { id: 'water', word: 'WATER', translationEs: 'agua', iconId: 'water' },
  { id: 'friend', word: 'FRIEND', translationEs: 'amigo', iconId: 'friend' },
  { id: 'school', word: 'SCHOOL', translationEs: 'escuela', iconId: 'school' },
  { id: 'elephant', word: 'ELEPHANT', translationEs: 'elefante', iconId: 'elephant' },
  { id: 'rocket', word: 'ROCKET', translationEs: 'cohete', iconId: 'rocket' },
  { id: 'bridge', word: 'BRIDGE', translationEs: 'puente', iconId: 'bridge' },
  { id: 'planet', word: 'PLANET', translationEs: 'planeta', iconId: 'planet' },
  { id: 'robot', word: 'ROBOT', translationEs: 'robot', iconId: 'robot' },
  { id: 'galaxy', word: 'GALAXY', translationEs: 'galaxia', iconId: 'galaxy' },
];

export function getWord(id: string): WordData {
  const word = WORDS.find((w) => w.id === id);
  if (!word) {
    throw new Error(`Unknown word id: ${id}`);
  }
  return word;
}
