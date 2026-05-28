import React, { useState, useEffect } from 'react';
import { AppState, InterviewAnalysis, InterviewReport, TranscriptItem, FileData, InterviewSettings } from './types';
import ResumeUploader from './components/ResumeUploader';
import LiveInterview from './components/LiveInterview';
import ReportCard from './components/ReportCard';
import { analyzeResume, generateInterviewReport } from './services/geminiService';
import { Loader2, KeyRound, Wifi } from 'lucide-react';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.UPLOAD);
  const [analysis, setAnalysis] = useState<InterviewAnalysis | null>(null);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [apiKeyMissing, setApiKeyMissing] = useState(false);

  useEffect(() => {
    // Check if API key is configured in the build environment
    if (!process.env.API_KEY) {
      setApiKeyMissing(true);
    }
  }, []);

  const handleStartInterview = async (fileData: FileData | null, settings: InterviewSettings) => {
    setIsProcessing(true);
    try {
      const result = await analyzeResume(fileData, settings);
      setAnalysis(result);
      setAppState(AppState.INTERVIEW);
    } catch (error) {
      alert("Failed to analyze/prepare interview. Please check your network and API key.");
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEndInterview = async (transcript: TranscriptItem[]) => {
    // Save transcript to local storage for persistence
    localStorage.setItem('latest_interview_transcript', JSON.stringify(transcript));
    
    setAppState(AppState.REPORT); 
    setIsProcessing(true);
    try {
      const result = await generateInterviewReport(transcript);
      setReport(result);
    } catch (error) {
       alert("Failed to generate report.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestart = () => {
    setAnalysis(null);
    setReport(null);
    setAppState(AppState.UPLOAD);
  };

  if (apiKeyMissing) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-red-900/50 rounded-2xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <KeyRound className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-4">API Key Missing</h1>
          <p className="text-slate-400 mb-6">
            To make this app <strong>Live</strong>, you must configure the Google Gemini API Key.
          </p>
          <div className="bg-slate-950 p-4 rounded-lg text-left text-sm font-mono text-slate-300 border border-slate-800 mb-6">
            <p className="mb-2 text-gray-500">// .env file</p>
            <p>API_KEY=AIzaSy...</p>
          </div>
          <p className="text-xs text-slate-500">
            Get your key from <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">Google AI Studio</a>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col font-sans">
      {/* Header */}
      <header className="p-4 md:p-6 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 md:gap-3">
            <div className="w-8 h-8 md:w-10 md:h-10 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-lg md:rounded-xl flex items-center justify-center font-bold text-white shadow-lg shadow-blue-900/20">AI</div>
            <span className="font-semibold text-base md:text-xl tracking-tight">Mock Interviewer</span>
          </div>
          
          <div className="flex items-center gap-2 px-3 py-1 bg-slate-900 rounded-full border border-slate-800 shadow-sm">
            <div className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </div>
            <span className="text-[10px] md:text-xs font-medium text-slate-400 uppercase tracking-wider">System Ready</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-2 md:p-4 relative overflow-hidden">
        {/* Ambient Background Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full max-w-4xl pointer-events-none z-0">
           <div className="absolute top-[10%] left-[20%] w-48 h-48 md:w-72 md:h-72 bg-blue-600/10 rounded-full blur-[80px] md:blur-[100px]"></div>
           <div className="absolute bottom-[20%] right-[20%] w-64 h-64 md:w-96 md:h-96 bg-indigo-600/10 rounded-full blur-[80px] md:blur-[100px]"></div>
        </div>

        <div className="relative z-10 w-full">
          {appState === AppState.UPLOAD && (
            <ResumeUploader onStart={handleStartInterview} isAnalyzing={isProcessing} />
          )}

          {appState === AppState.INTERVIEW && analysis && (
            <LiveInterview analysis={analysis} onEndInterview={handleEndInterview} />
          )}

          {appState === AppState.REPORT && isProcessing && !report && (
            <div className="text-center py-10">
              <Loader2 className="w-12 h-12 md:w-16 md:h-16 text-blue-500 animate-spin mx-auto mb-4" />
              <h2 className="text-xl md:text-2xl font-bold">Generating Evaluation Report...</h2>
              <p className="text-gray-400 mt-2 text-sm md:text-base">The AI is analyzing your performance.</p>
            </div>
          )}

          {appState === AppState.REPORT && report && (
            <ReportCard report={report} onRestart={handleRestart} />
          )}
        </div>
      </main>

      <footer className="p-4 md:p-6 text-center text-slate-700 text-xs md:text-sm relative z-10 bg-slate-950">
        <p>© 2025 AI Mock Interviewer. Powered by Gemini Live API.</p>
      </footer>
    </div>
  );
};

export default App;