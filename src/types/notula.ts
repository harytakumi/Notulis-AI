// Mendefinisikan struktur data sesi rapat dan draf notulensi sesuai Bagian 11 PRD.

export type InputSource = 'MIC' | 'UPLOAD';

export type TemplateType = 'DEFAULT' | 'CUSTOM_DOCX';

export type SessionStatus = 'RECORDING' | 'PROCESSING' | 'DRAFT_READY' | 'EXPORTED' | 'FAILED';

export interface ActionItem {
  id: string;
  task: string;
  pic: string;
  deadline: string;
}

export interface MeetingSession {
  sessionId: string;
  inputSource: InputSource;
  audioFileName: string | null;
  audioFileSize: number | null;
  audioDurationSeconds: number | null;
  templateType: TemplateType;
  templateFileName: string | null;
  detectedPlaceholders: string[];
  status: SessionStatus;
  createdAt: string;
}

export interface MinutesDraft {
  draftId: string;
  sessionId: string;
  rawTranscript: string;
  meetingTitle: string;
  meetingDate: string;
  participants: string;
  discussionSummary: string;
  decisions: string;
  actionItems: ActionItem[];
}
