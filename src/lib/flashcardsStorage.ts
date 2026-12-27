import type { Flashcard, FlashcardDeck, SubjectId } from '../types';

const FLASHCARDS_STORAGE_KEY = 'lakshyastudy_flashcard_decks_v1';

export type FlashcardDeckMap = Record<string, FlashcardDeck>;

export function loadFlashcardDecks(): FlashcardDeckMap {
  try {
    const raw = localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as FlashcardDeckMap;
  } catch {
    return {};
  }
}

export function saveFlashcardDecks(decks: FlashcardDeckMap): void {
  try {
    localStorage.setItem(FLASHCARDS_STORAGE_KEY, JSON.stringify(decks));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function upsertNoteFlashcardDeck(
  decks: FlashcardDeckMap,
  noteId: string,
  noteTitle: string,
  subject: SubjectId,
  cards: Flashcard[]
): FlashcardDeckMap {
  const next: FlashcardDeckMap = {
    ...decks,
    [noteId]: {
      noteId,
      noteTitle,
      subject,
      cards,
      updatedAt: new Date().toISOString(),
    },
  };
  saveFlashcardDecks(next);
  return next;
}

export function removeNoteFlashcardDeck(
  decks: FlashcardDeckMap,
  noteId: string
): FlashcardDeckMap {
  if (!decks[noteId]) return decks;
  const next = { ...decks };
  delete next[noteId];
  saveFlashcardDecks(next);
  return next;
}
