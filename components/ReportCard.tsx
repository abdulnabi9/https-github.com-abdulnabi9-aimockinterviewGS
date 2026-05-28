import React from 'react';
import { InterviewReport, EvaluationSection } from '../types';
import { CheckCircle, XCircle, AlertCircle, Award } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';

interface ReportCardProps {
  report: InterviewReport;
  onRestart: () => void;
}

const ScoreBadge: React.FC<{ score: number; label: string }> = ({ score, label }) => {
  let colorClass = 'text-red-500 bg-red-500/10 border-red-500/20';
  if (score >= 8) colorClass = 'text-green-500 bg-green-500/10 border-green-500/20';
  else if (score >= 5) colorClass = 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20';

  return (
    <div className={`flex flex-col items-center p-4 rounded-xl border ${colorClass} w-full`}>
      <span className="text-3xl font-bold mb-1">{score}</span>
      <span className="text-xs uppercase tracking-wider opacity-80 text-center">{label}</span>
    </div>
  );
};

const SectionDetail: React.FC<{ title: string; data: EvaluationSection }> = ({ title, data }) => (
  <div className="bg-gray-800 rounded-xl p-5 border border-gray-700">
    <div className="flex justify-between items-center mb-3">
      <h3 className="font-semibold text-white">{title}</h3>
      <span className={`px-2 py-1 rounded text-xs font-bold ${data.score >= 7 ? 'bg-green-600' : data.score >= 4 ? 'bg-yellow-600' : 'bg-red-600'}`}>
        {data.score}/10
      </span>
    </div>
    <p className="text-gray-400 text-sm leading-relaxed">{data.feedback}</p>
  </div>
);

const ReportCard: React.FC<ReportCardProps> = ({ report, onRestart }) => {
  const chartData = [
    { name: 'Tech', score: report.technicalKnowledge.score },
    { name: 'Comm', score: report.communicationSkills.score },
    { name: 'Conf', score: report.confidencePresence.score },
    { name: 'Prob', score: report.problemSolving.score },
    { name: 'Real', score: report.genuineness.score },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 w-full">
      <div className="bg-gray-900 rounded-3xl overflow-hidden shadow-2xl border border-gray-800">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 to-slate-900 p-8 text-center border-b border-gray-800">
          <Award className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">Interview Evaluation</h1>
          <p className="text-blue-200">Here is how you performed</p>
          
          <div className="mt-6 flex justify-center items-center">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="64" cy="64" r="56" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-gray-700" />
                <circle cx="64" cy="64" r="56" stroke="currentColor" strokeWidth="8" fill="transparent" 
                  strokeDasharray={351} 
                  strokeDashoffset={351 - (351 * report.finalScore) / 100} 
                  className={report.finalScore >= 70 ? 'text-green-500' : report.finalScore >= 50 ? 'text-yellow-500' : 'text-red-500'} 
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center flex-col">
                <span className="text-3xl font-bold text-white">{report.finalScore}</span>
                <span className="text-xs text-gray-400">TOTAL</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8">
          
          {/* Summary */}
          <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-6">
            <h3 className="text-blue-400 font-semibold mb-2 flex items-center gap-2">
              <AlertCircle className="w-5 h-5" /> Executive Summary
            </h3>
            <p className="text-gray-300 leading-relaxed">
              {report.overallSummary}
            </p>
          </div>

          {/* Scores Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
             <ScoreBadge score={report.technicalKnowledge.score} label="Technical" />
             <ScoreBadge score={report.communicationSkills.score} label="Communication" />
             <ScoreBadge score={report.confidencePresence.score} label="Confidence" />
             <ScoreBadge score={report.problemSolving.score} label="Problem Solving" />
             <ScoreBadge score={report.genuineness.score} label="Genuineness" />
          </div>

          {/* Chart */}
          <div className="h-64 w-full bg-gray-800/50 rounded-xl p-4 border border-gray-700">
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={chartData}>
                 <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                 <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} domain={[0, 10]} />
                 <Tooltip 
                    contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#f8fafc' }}
                    cursor={{ fill: '#334155', opacity: 0.2 }}
                 />
                 <Bar dataKey="score" fill="#3b82f6" radius={[4, 4, 0, 0]} />
               </BarChart>
             </ResponsiveContainer>
          </div>

          {/* Detailed Feedback */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <SectionDetail title="Technical Knowledge" data={report.technicalKnowledge} />
            <SectionDetail title="Communication Skills" data={report.communicationSkills} />
            <SectionDetail title="Confidence & Presence" data={report.confidencePresence} />
            <SectionDetail title="Problem Solving" data={report.problemSolving} />
            <div className="md:col-span-2">
              <SectionDetail title="Genuineness & Honesty" data={report.genuineness} />
            </div>
          </div>
          
          {/* Action */}
          <div className="flex justify-center pt-8">
            <button 
              onClick={onRestart}
              className="bg-white text-gray-900 hover:bg-gray-100 font-bold py-3 px-8 rounded-full shadow-lg transition-transform transform hover:scale-105"
            >
              Start New Interview
            </button>
          </div>

        </div>
      </div>
    </div>
  );
};

export default ReportCard;
