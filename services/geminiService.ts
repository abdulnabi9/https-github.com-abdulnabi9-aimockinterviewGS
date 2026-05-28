import { GoogleGenAI, Type } from "@google/genai";
import { InterviewAnalysis, InterviewReport, TranscriptItem, FileData, InterviewSettings } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export const analyzeResume = async (fileData: FileData | null, settings: InterviewSettings): Promise<InterviewAnalysis> => {
  try {
    const hasResume = !!fileData;
    
    // Construct a focused prompt based on settings
    const focusInstruction = settings.focusArea 
      ? `The specific focus of this interview must be on: "${settings.focusArea}". Generate questions primarily related to this domain.${hasResume ? ' Use the resume as context.' : ''}` 
      : `Generate broad technical questions.`;

    const prompt = `
      You are an expert Technical Recruiter. ${hasResume ? "Analyze the provided resume." : "Prepare a focused technical interview based on the user's requested domain."}
      
      ${hasResume ? "Extract the candidate's name." : "Assume the candidate's name is 'Candidate'."}
      ${hasResume ? "Provide a brief summary of their profile." : "Provide a brief summary of the interview focus."}
      ${hasResume ? "Extract the top 5 key technical skills from the resume." : "List the top 5 key technical skills relevant to the focus area."}
      
      User Settings:
      - Target Difficulty: ${settings.difficulty}
      - Focus Area: ${settings.focusArea || "General"}
      
      Instructions:
      ${focusInstruction}
      Generate 5-7 distinct, challenging interview questions that are appropriate for a ${settings.difficulty} level candidate.
      If the focus area is specific (e.g. Kotlin), ensure questions dig into internals, best practices, and advanced concepts suitable for the difficulty level.
      
      Return the result in JSON format.
    `;

    const parts = [];
    if (fileData) {
      parts.push({
        inlineData: {
          mimeType: fileData.mimeType,
          data: fileData.data
        }
      });
    }
    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: parts
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            candidateName: { type: Type.STRING },
            summary: { type: Type.STRING },
            keySkills: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            suggestedQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ['candidateName', 'summary', 'keySkills', 'suggestedQuestions']
        }
      }
    });

    if (!response.text) throw new Error("No response from AI");
    const result = JSON.parse(response.text);
    
    // Attach settings back to the analysis object so the Live view can use them
    return {
        ...result,
        settings
    } as InterviewAnalysis;

  } catch (error) {
    console.error("Error analyzing resume:", error);
    throw error;
  }
};

export const generateInterviewReport = async (transcript: TranscriptItem[]): Promise<InterviewReport> => {
  try {
    const transcriptText = transcript.map(t => `${t.role.toUpperCase()}: ${t.text}`).join('\n');
    const prompt = `
      You are a Senior Hiring Manager. Review the following interview transcript.
      Evaluate the candidate based on their responses.
      Score the candidate from 0-10 on each section.
      Provide constructive feedback for each section.
      
      Sections:
      1. Technical Knowledge
      2. Communication Skills
      3. Confidence & Presence
      4. Problem Solving Ability
      5. Genuineness/Honesty

      Calculate a final weighted score out of 100.
      
      Transcript:
      ${transcriptText}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            technicalKnowledge: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, feedback: { type: Type.STRING } } },
            communicationSkills: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, feedback: { type: Type.STRING } } },
            confidencePresence: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, feedback: { type: Type.STRING } } },
            problemSolving: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, feedback: { type: Type.STRING } } },
            genuineness: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, feedback: { type: Type.STRING } } },
            finalScore: { type: Type.NUMBER },
            overallSummary: { type: Type.STRING }
          }
        }
      }
    });

    if (!response.text) throw new Error("No report generated");
    return JSON.parse(response.text) as InterviewReport;

  } catch (error) {
    console.error("Error generating report:", error);
    // Return a fallback/empty report in worst case to avoid crash
    return {
      technicalKnowledge: { score: 0, feedback: "Analysis failed." },
      communicationSkills: { score: 0, feedback: "Analysis failed." },
      confidencePresence: { score: 0, feedback: "Analysis failed." },
      problemSolving: { score: 0, feedback: "Analysis failed." },
      genuineness: { score: 0, feedback: "Analysis failed." },
      finalScore: 0,
      overallSummary: "Could not generate report due to an error."
    };
  }
};