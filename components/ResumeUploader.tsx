import React, { useState } from 'react';
import { Upload, FileText, Loader2, Settings, Trash2, ArrowRight, User } from 'lucide-react';
import { FileData, InterviewSettings } from '../types';

interface ResumeUploaderProps {
  onStart: (file: FileData | null, settings: InterviewSettings) => void;
  isAnalyzing: boolean;
}

const ResumeUploader: React.FC<ResumeUploaderProps> = ({ onStart, isAnalyzing }) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{ data: FileData; name: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  
  // Settings State
  const [focusArea, setFocusArea] = useState('');
  const [difficulty, setDifficulty] = useState('Senior');

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64Data = result.split(',')[1];
      const mimeType = file.type;
      setSelectedFile({
        data: { mimeType, data: base64Data },
        name: file.name
      });
      setShowSettings(true);
    };
    reader.readAsDataURL(file);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleSkipResume = () => {
    setShowSettings(true);
  };

  const handleSubmit = () => {
    let finalFocus = focusArea.trim();
    if (!selectedFile && !finalFocus) {
        finalFocus = 'General Technical Interview'; 
    }

    onStart(selectedFile ? selectedFile.data : null, {
      focusArea: finalFocus || 'General Technical Interview',
      difficulty,
    });
  };

  const clearFile = () => {
    setSelectedFile(null);
    if (!focusArea) setShowSettings(false); 
  };

  const handleBack = () => {
    setShowSettings(false);
    setSelectedFile(null);
  };

  if (isAnalyzing) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 text-center">
        <Loader2 className="w-12 h-12 md:w-16 md:h-16 text-blue-500 animate-spin mb-6" />
        <h2 className="text-xl md:text-2xl font-bold text-white mb-2">Initializing Session</h2>
        <p className="text-gray-400 max-w-md text-sm md:text-base">
          {selectedFile ? "Analyzing your resume and preparing" : "Preparing"} {difficulty} level questions for {focusArea || 'General Technical Interview'}...
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] p-4 w-full max-w-2xl mx-auto">
      <div className="text-center mb-8 md:mb-10">
        <h1 className="text-3xl md:text-4xl font-bold text-white mb-3">AI Mock Interviewer</h1>
        <p className="text-gray-400 text-base md:text-lg">
          Practice with an adaptive AI that sees, hears, and evaluates you.
        </p>
      </div>

      {!showSettings ? (
        <div className="w-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div 
            className={`
              relative w-full h-60 md:h-72 rounded-3xl border-2 border-dashed transition-all duration-300 ease-in-out flex flex-col items-center justify-center p-6 md:p-8
              ${dragActive ? 'border-blue-500 bg-blue-500/10 scale-[1.02]' : 'border-gray-600 bg-gray-800/50 hover:border-gray-500 hover:bg-gray-800'}
            `}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <Upload className={`w-12 h-12 md:w-16 md:h-16 mb-4 md:mb-6 ${dragActive ? 'text-blue-400' : 'text-gray-500'}`} />
            <h3 className="text-xl md:text-2xl font-semibold text-white mb-2">
              Upload Resume
            </h3>
            <p className="text-gray-400 mb-6 md:mb-8 text-center max-w-xs text-xs md:text-sm">
              We'll analyze your skills and projects to tailor the interview.
            </p>
            <label className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 md:px-8 rounded-full cursor-pointer transition-all transform hover:scale-105 shadow-lg text-sm md:text-base">
              Select Resume
              <input 
                type="file" 
                className="hidden" 
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="relative flex items-center justify-center">
             <div className="absolute inset-0 flex items-center">
               <div className="w-full border-t border-gray-700"></div>
             </div>
             <span className="relative bg-slate-950 px-4 text-gray-500 text-xs md:text-sm uppercase">Or</span>
          </div>

          <button 
            onClick={handleSkipResume}
            className="w-full bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white font-medium py-3 md:py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-3 group text-sm md:text-base"
          >
            <Settings className="w-5 h-5 text-gray-400 group-hover:text-white transition-colors" />
            <span>Configure Focus-Only Interview</span>
            <ArrowRight className="w-4 h-4 text-gray-500 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      ) : (
        <div className="w-full bg-gray-800 rounded-3xl p-6 md:p-8 border border-gray-700 shadow-2xl animate-in zoom-in-95 duration-300">
          <div className="flex items-center justify-between mb-6 md:mb-8 pb-4 md:pb-6 border-b border-gray-700">
            <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-400" />
              Interview Setup
            </h2>
            <button 
              onClick={handleBack}
              className="text-sm text-gray-400 hover:text-white underline decoration-gray-600 hover:decoration-white underline-offset-4"
            >
              Back
            </button>
          </div>

          <div className="space-y-6">
            
            {/* Resume Status */}
            <div className={`rounded-xl p-4 border flex items-center justify-between ${selectedFile ? 'bg-blue-900/20 border-blue-500/30' : 'bg-gray-700/30 border-gray-600 border-dashed'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${selectedFile ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-600/20 text-gray-400'}`}>
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">
                    {selectedFile ? "Resume Uploaded" : "No Resume"}
                  </p>
                  <p className="text-xs text-gray-400 truncate max-w-[200px]">
                    {selectedFile ? selectedFile.name : "Interview will be based on settings"}
                  </p>
                </div>
              </div>
              {selectedFile && (
                <button onClick={clearFile} className="p-2 hover:bg-red-500/10 rounded-full text-gray-400 hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-300">Focus Area / Domain</label>
                <input
                  type="text"
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  placeholder={selectedFile ? "e.g., System Design (Optional)" : "e.g., React, Java, System Design"}
                  className={`w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder-gray-600 text-sm ${!selectedFile && !focusArea ? 'ring-1 ring-yellow-500/30' : ''}`}
                />
                {!selectedFile && (
                   <p className="text-xs text-yellow-500/70">Required for focused interview.</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-300">Difficulty Level</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all appearance-none cursor-pointer text-sm"
                >
                  <option value="Junior">Junior / Entry Level</option>
                  <option value="Mid-Level">Mid-Level</option>
                  <option value="Senior">Senior</option>
                  <option value="Staff/Principal">Staff / Principal</option>
                </select>
              </div>
            </div>

            <div className="pt-4">
              <button
                onClick={handleSubmit}
                disabled={!selectedFile && !focusArea.trim()}
                className={`
                  w-full font-bold py-3 md:py-4 px-6 rounded-xl shadow-lg transition-all transform flex items-center justify-center gap-2 text-sm md:text-base
                  ${(!selectedFile && !focusArea.trim()) 
                    ? 'bg-gray-700 text-gray-500 cursor-not-allowed' 
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white hover:scale-[1.02]'}
                `}
              >
                Start Interview Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResumeUploader;