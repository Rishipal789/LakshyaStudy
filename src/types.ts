export type Language = 'hi' | 'en';

export type AppView =
  | 'today'
  | 'plan120'
  | 'mock'
  | 'groups'
  | 'discipline'
  | 'classes'
  | 'focus'
  | 'streak'
  | 'notes'
  | 'doubt'
  | 'settings';

export type SubjectId = 'math' | 'english' | 'science' | 'hindi' | 'gk' | 'other';

export type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'night';

export type TargetFilter = 'all' | 'pending' | 'completed';

export type TargetPriority = 'high' | 'medium' | 'low';

export interface StudyTarget {
  id: string;
  title: string;
  subject: SubjectId;
  timeSlot: TimeSlot;
  scheduledTime?: string; // HH:MM (24-hour local time)
  durationMinutes: number;
  priority?: TargetPriority;
  smartOrder?: number;
  completed: boolean;
  completedAt?: string;
  notes?: string;
  recurringTemplateId?: string;
  createdAt: string;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  subject: SubjectId;
  timeSlot: TimeSlot;
  scheduledTime?: string; // HH:MM (24-hour local time)
  durationMinutes: number;
  priority?: TargetPriority;
  notes?: string;
  active: boolean;
  createdAt: string;
}

export interface DailyStudyRecord {
  date: string; // YYYY-MM-DD local date
  targets: StudyTarget[];
}

export interface DoubtMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  createdAt: string;
}

export interface DoubtThread {
  id: string;
  title: string;
  subject: SubjectId;
  createdAt: string;
  updatedAt: string;
  messages: DoubtMessage[];
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalCompletedGoals: number;
  totalPlannedGoals: number;
  totalStudyMinutes: number;
  totalClassMinutes: number;
  activeDaysCount: number;
  todayCompleted: number;
  todayTotal: number;
  todayStudiedMinutes: number;
  todayClassMinutes: number;
  todayPlannedMinutes: number;
}

export type NoteAttachmentKind = 'image' | 'pdf' | 'text' | 'audio';

export interface NoteAttachment {
  id: string;
  name: string;
  kind: NoteAttachmentKind;
  mimeType: string;
  sizeBytes: number;
  /** Lightweight compressed thumbnail for images or short text preview */
  previewDataUrl?: string;
  textContent?: string;
  /** Recording length in seconds for audio voice notes */
  durationSeconds?: number;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  subject: SubjectId;
  source: 'personal' | 'ai';
  attachments?: NoteAttachment[];
  createdAt: string;
  updatedAt: string;
}

export type FlashcardStatus = 'unseen' | 'learning' | 'mastered';

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  hint?: string;
  status: FlashcardStatus;
  createdAt: string;
}

export interface FlashcardDeck {
  noteId: string;
  noteTitle: string;
  subject: SubjectId;
  cards: Flashcard[];
  updatedAt: string;
}

export interface FocusSessionLog {
  id: string;
  date: string; // YYYY-MM-DD local date
  title: string;
  subject?: SubjectId;
  durationMinutes: number;
  strictMode: boolean;
  completedAt: string; // ISO timestamp
}

export interface BreakSessionLog {
  id: string;
  date: string; // YYYY-MM-DD local date
  label: string;
  durationMinutes: number;
  completedAt: string; // ISO timestamp
}

export interface LiveBreakTimerState {
  plannedMinutes: number;
  secondsLeft: number;
  running: boolean;
  label: string;
  completedJustNow: boolean;
}

export interface UserProfile {
  name: string;
  targetExam: string;
  photoDataUrl?: string;
  phoneNumber?: string;
  updatedAt: string;
}



