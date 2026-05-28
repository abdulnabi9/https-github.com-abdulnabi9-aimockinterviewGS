export enum AppState {
  UPLOAD = 'UPLOAD',
  ANALYZING = 'ANALYZING',
  INTERVIEW = 'INTERVIEW',
  REPORT = 'REPORT',
}

export interface InterviewSettings {
  focusArea: string;
  difficulty: string;
}

export interface InterviewAnalysis {
  candidateName: string;
  summary: string;
  keySkills: string[];
  suggestedQuestions: string[];
  settings: InterviewSettings;
}

export interface TranscriptItem {
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface EvaluationSection {
  score: number;
  feedback: string;
}

export interface InterviewReport {
  technicalKnowledge: EvaluationSection;
  communicationSkills: EvaluationSection;
  confidencePresence: EvaluationSection;
  problemSolving: EvaluationSection;
  genuineness: EvaluationSection;
  finalScore: number;
  overallSummary: string;
}

export interface FileData {
  mimeType: string;
  data: string; // base64
}