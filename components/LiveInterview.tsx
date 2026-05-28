import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Mic, MicOff, Video as VideoIcon, VideoOff, PhoneOff, Clock, User, Settings, Signal, FileText, RefreshCw, ChevronDown, ChevronUp, AlertCircle, X, Wifi, ScanFace, Activity } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { InterviewAnalysis, TranscriptItem } from '../types';
import { base64ToUint8Array, decodeAudioData, createPcmBlob, blobToBase64 } from '../utils/audioUtils';

interface LiveInterviewProps {
  analysis: InterviewAnalysis;
  onEndInterview: (transcript: TranscriptItem[]) => void;
}

// Helper component for typewriter effect
const StreamingMessage: React.FC<{ content: string; isStreaming: boolean }> = ({ content, isStreaming }) => {
  const [displayedContent, setDisplayedContent] = useState(isStreaming ? '' : content);

  useEffect(() => {
    if (!isStreaming) {
      if (displayedContent !== content) {
        setDisplayedContent(content);
      }
      return;
    }

    if (displayedContent.length < content.length) {
      const distance = content.length - displayedContent.length;
      let speed = 30; 
      let step = 1; 

      if (distance > 50) {
        speed = 5;
        step = 5;
      } else if (distance > 20) {
        speed = 10;
        step = 2;
      } else if (distance > 5) {
        speed = 20;
      }

      const timer = setTimeout(() => {
        setDisplayedContent(content.slice(0, displayedContent.length + step));
      }, speed);
      
      return () => clearTimeout(timer);
    }
  }, [content, displayedContent, isStreaming]);

  return (
    <span className="whitespace-pre-wrap leading-relaxed block text-sm md:text-base break-words">
      {displayedContent}
      {isStreaming && <span className="animate-pulse ml-0.5 inline-block w-1.5 h-4 bg-blue-400 align-middle"></span>}
    </span>
  );
};

// Optimized Canvas-based Visualizer to prevent React Re-renders
const UserVisualizer: React.FC<{ analyser: AnalyserNode | null }> = ({ analyser }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    // Set canvas size (small, for the visualizer pill)
    canvas.width = 60;
    canvas.height = 20;

    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Calculate simple average volume
      let sum = 0;
      for(let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const avg = sum / bufferLength;
      
      // Draw 3 bars based on volume
      const normalized = Math.min(1, avg / 128);
      const barWidth = 6;
      const spacing = 4;
      const startX = (canvas.width - (3 * barWidth + 2 * spacing)) / 2;
      
      const bars = [1, 1.5, 1]; // Height multipliers
      
      ctx.fillStyle = '#22c55e'; // Green-500
      
      bars.forEach((mult, i) => {
        // Random jitter for "active" look if there is sound
        const jitter = normalized > 0.1 ? (Math.random() * 0.2 + 0.9) : 1;
        const height = Math.max(4, 16 * normalized * mult * jitter);
        const x = startX + i * (barWidth + spacing);
        const y = (canvas.height - height) / 2;
        
        // Opacity based on volume
        ctx.globalAlpha = normalized > 0.05 ? 1 : 0.3;
        
        // Draw rounded rect manually
        ctx.beginPath();
        ctx.roundRect(x, y + (canvas.height - height) / 2, barWidth, height, 4); // Center vertically
        ctx.fill();
      });
    };

    draw();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [analyser]);

  return <canvas ref={canvasRef} className="w-16 h-4" />;
};

const LiveInterview: React.FC<LiveInterviewProps> = ({ analysis, onEndInterview }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // New features state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  
  const [videoQuality, setVideoQuality] = useState(0.5);
  const [showSettings, setShowSettings] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'good' | 'fair' | 'poor'>('good');
  const [showSummary, setShowSummary] = useState(true);
  
  // Voice & Rate Controls
  const [selectedVoice, setSelectedVoice] = useState('Kore');
  const [speechRate, setSpeechRate] = useState(1.0); // 0.5 to 2.0 (Simulated via prompt)

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<Promise<any> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptRef = useRef<TranscriptItem[]>([]);
  const videoIntervalRef = useRef<number | null>(null);
  const isVideoOnRef = useRef<boolean>(true);
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  
  const videoQualityRef = useRef(0.5);
  const isInterviewEndedRef = useRef(false);
  const isConnectedRef = useRef(false);

  const FRAME_RATE = 10;

  useEffect(() => {
    videoQualityRef.current = videoQuality;
  }, [videoQuality]);

  useEffect(() => {
    if (transcript.length > 0) {
      localStorage.setItem('current_interview_transcript', JSON.stringify(transcript));
    }
  }, [transcript]);

  useEffect(() => {
    const updateConnectionStatus = () => {
      if (!navigator.onLine) {
        setConnectionStatus('poor');
        return;
      }

      const conn = (navigator as any).connection;
      if (conn && conn.downlink) {
        // Adjust requirement based on video quality
        // 0.9 quality needs ~5Mbps, 0.1 needs ~1Mbps
        const requiredBw = 1 + (videoQuality * 4); 
        
        if (conn.downlink < requiredBw / 2) setConnectionStatus('poor');
        else if (conn.downlink < requiredBw) setConnectionStatus('fair');
        else setConnectionStatus('good');
      } else {
        // Fallback if API not available
        setConnectionStatus('good');
      }
    };

    window.addEventListener('online', updateConnectionStatus);
    window.addEventListener('offline', updateConnectionStatus);
    const conn = (navigator as any).connection;
    if (conn) {
      conn.addEventListener('change', updateConnectionStatus);
    }
    
    updateConnectionStatus();

    return () => {
      window.removeEventListener('online', updateConnectionStatus);
      window.removeEventListener('offline', updateConnectionStatus);
      if (conn) conn.removeEventListener('change', updateConnectionStatus);
    };
  }, [videoQuality]);

  const consolidatedTranscript = useMemo(() => {
    return transcript.reduce((acc, item) => {
      const last = acc[acc.length - 1];
      if (last && last.role === item.role) {
        const separator = (last.text.endsWith(' ') || item.text.startsWith(' ') || item.text.startsWith('\n')) ? '' : ' ';
        const safeSeparator = item.role === 'model' ? '' : separator;
        return [
          ...acc.slice(0, -1),
          { ...last, text: last.text + safeSeparator + item.text }
        ];
      }
      return [...acc, item];
    }, [] as TranscriptItem[]);
  }, [transcript]);

  useEffect(() => {
    if (transcriptContainerRef.current) {
      const { scrollHeight, clientHeight } = transcriptContainerRef.current;
      transcriptContainerRef.current.scrollTop = scrollHeight - clientHeight;
    }
  }, [consolidatedTranscript]);

  useEffect(() => {
    let interval: number | undefined;
    if (isConnected) {
      interval = window.setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isConnected]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const cleanupMedia = () => {
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (inputContextRef.current) {
      inputContextRef.current.close().catch(() => {});
      inputContextRef.current = null;
    }
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
  };

  const connectToLiveAPI = useCallback(async (isReconnect = false) => {
    try {
      setErrorMsg(null);
      isInterviewEndedRef.current = false;
      cleanupMedia(); // Ensure clean state before connecting

      const apiKey = process.env.API_KEY || '';
      const ai = new GoogleGenAI({ apiKey });
      
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });

      let stream = streamRef.current;
      // Re-acquire stream if it's ended or missing
      if (!stream || !stream.active || stream.getTracks().some(t => t.readyState === 'ended')) {
        stream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }, 
          video: true 
        });
        streamRef.current = stream;
      }
      
      // Update video element source
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Ensure video is playing
        videoRef.current.play().catch(e => console.log("Video play error", e));
      }

      // Apply current mute states
      if (streamRef.current) {
        streamRef.current.getAudioTracks().forEach(track => track.enabled = isMicOn);
        streamRef.current.getVideoTracks().forEach(track => track.enabled = isVideoOn);
      }

      // Restore History Logic for Reconnects
      let historyContext = "";
      if (isReconnect && transcriptRef.current.length > 0) {
        const historyText = transcriptRef.current.map(t => `${t.role.toUpperCase()}: ${t.text}`).join('\n');
        historyContext = `
        [SYSTEM: CONNECTION RESTORED]
        The interview is resuming after a connection drop. 
        Here is the transcript so far. Review it to understand the context, but DO NOT repeat the last question if it was already asked. Just continue naturally from where you left off.
        
        --- TRANSCRIPT HISTORY START ---
        ${historyText}
        --- TRANSCRIPT HISTORY END ---
        `;
      }

      const speechPaceInstruction = speechRate !== 1.0 
        ? `Adjust your speaking pace to be ${speechRate > 1 ? 'faster' : 'slower'} than normal.` 
        : '';

      const systemInstruction = `
        You are "Alex", a ${analysis.settings.difficulty} Technical Interviewer. 
        You are interviewing ${analysis.candidateName}.
        
        Session Context:
        - Target Domain: "${analysis.settings.focusArea || 'General Software Engineering'}"
        - Difficulty: ${analysis.settings.difficulty}
        - Candidate Summary: ${analysis.summary}
        
        ${historyContext}
        ${speechPaceInstruction}

        Your Goal:
        Conduct a rigorous, adaptive technical interview.
        
        CRITICAL RULES:
        1. **Start Immediately**: As soon as connection is established, introduce yourself and ask the first question. Do NOT wait for user input.
        2. **English Only**: The interview MUST be conducted in ENGLISH.
        3. **Adaptive Depth**: 
           - Start with fundamentals.
           - If answer is good: Drill deeper (ask "Why?", implementation details, edge cases).
           - If answer is weak: Pivot or hint.
        4. **Validation**: Correct wrong answers immediately. Don't accept buzzwords without explanation.
        
        Questions Plan:
        ${analysis.suggestedQuestions.map((q, i) => `${i+1}. ${q}`).join('\n')}
      `;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            console.log('Session opened');
            setIsConnected(true);
            isConnectedRef.current = true;
            setupAudioInput(stream!);
            setupVideoInput();
          },
          onmessage: async (message: LiveServerMessage) => {
            // Audio Output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && audioContextRef.current) {
              setIsSpeaking(true);
              const ctx = audioContextRef.current;
              // Ensure we don't schedule too far in past
              if (nextStartTimeRef.current < ctx.currentTime) {
                  nextStartTimeRef.current = ctx.currentTime;
              }
              
              const audioBuffer = await decodeAudioData(
                base64ToUint8Array(base64Audio),
                ctx,
                24000,
                1
              );
              
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              source.start(nextStartTimeRef.current);
              
              source.onended = () => {
                 // Rudimentary check for speech end, 
                 // refined by checking if future buffer is empty
                 if (ctx.currentTime >= nextStartTimeRef.current - 0.1) {
                     setIsSpeaking(false);
                 }
              };
              
              nextStartTimeRef.current += audioBuffer.duration;
            }

            // Text Output
            if (message.serverContent?.outputTranscription?.text) {
              const text = message.serverContent.outputTranscription.text;
              const lastItem = transcriptRef.current[transcriptRef.current.length - 1];
              if (lastItem && lastItem.role === 'model') {
                const updatedItem = { ...lastItem, text: lastItem.text + text };
                transcriptRef.current[transcriptRef.current.length - 1] = updatedItem;
                setTranscript([...transcriptRef.current]);
              } else {
                const newItem: TranscriptItem = { role: 'model', text, timestamp: Date.now() };
                transcriptRef.current.push(newItem);
                setTranscript(prev => [...prev, newItem]);
              }
            }
            
            // Text Input (User Transcription)
            if (message.serverContent?.inputTranscription) {
               const text = message.serverContent.inputTranscription.text;
               if (text) {
                   const last = transcriptRef.current[transcriptRef.current.length - 1];
                   if (last && last.role === 'user') {
                      const updatedItem = { ...last, text: last.text + " " + text };
                      transcriptRef.current[transcriptRef.current.length - 1] = updatedItem;
                      setTranscript([...transcriptRef.current]);
                   } else {
                      const newItem: TranscriptItem = { role: 'user', text, timestamp: Date.now() };
                      transcriptRef.current.push(newItem);
                      setTranscript(prev => [...prev, newItem]);
                   }
               }
            }
          },
          onclose: (event) => {
            console.log('Session closed', event);
            setIsConnected(false);
            isConnectedRef.current = false;
            // If the interview wasn't explicitly ended by the user, treat it as a drop
            if (!isInterviewEndedRef.current) {
                setErrorMsg("Connection lost. Please reconnect to continue.");
            }
          },
          onerror: (err) => {
            console.error('Session error:', err);
            setIsConnected(false);
            isConnectedRef.current = false;
            
            // Check for quota or generic errors
            const errStr = String(err);
            if (errStr.includes("429") || errStr.toLowerCase().includes("exhausted")) {
                setErrorMsg("API Quota Exceeded. Please check your billing/limits.");
            } else if (!isInterviewEndedRef.current) {
               setErrorMsg("Connection interrupted. Please try reconnecting.");
            }
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoice } }
          },
          systemInstruction: systemInstruction,
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      });

      sessionRef.current = sessionPromise;

    } catch (err) {
      console.error("Failed to connect", err);
      setErrorMsg("Failed to start session. Check your internet or API key.");
      setIsConnected(false);
      isConnectedRef.current = false;
    }
  }, [analysis, selectedVoice, speechRate, isMicOn, isVideoOn]);

  const setupAudioInput = (stream: MediaStream) => {
    if (!inputContextRef.current) return;
    const ctx = inputContextRef.current;
    
    // Ensure context is running (crucial for some browsers)
    if (ctx.state === 'suspended') {
        ctx.resume();
    }
    
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    
    const highPassFilter = ctx.createBiquadFilter();
    highPassFilter.type = 'highpass';
    highPassFilter.frequency.value = 85; 

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.ratio.value = 12;

    analyser.fftSize = 256;
    setAnalyserNode(analyser);

    source.connect(highPassFilter);
    highPassFilter.connect(compressor);
    compressor.connect(analyser);
    compressor.connect(processor);
    processor.connect(ctx.destination);
    
    processor.onaudioprocess = (e) => {
      // Use Ref to check connection status synchronously inside the loop
      if (sessionRef.current && isConnectedRef.current) {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmBlob = createPcmBlob(inputData);
        sessionRef.current.then(session => {
          try {
             session.sendRealtimeInput({ media: pcmBlob });
          } catch(err) {
             // Silence error
          }
        }).catch(() => {});
      }
    };
  };

  const setupVideoInput = () => {
    if (!videoRef.current || !canvasRef.current) return;
    if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
    
    videoIntervalRef.current = window.setInterval(async () => {
      if (!isVideoOnRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = video.videoWidth * 0.5;
          canvas.height = video.videoHeight * 0.5;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          canvas.toBlob(async (blob) => {
            if (blob && sessionRef.current && isConnectedRef.current) {
               const base64Data = await blobToBase64(blob);
               sessionRef.current.then(session => {
                 try {
                   session.sendRealtimeInput({
                     media: { mimeType: 'image/jpeg', data: base64Data }
                   });
                 } catch (e) {}
               }).catch(() => {});
            }
          }, 'image/jpeg', videoQualityRef.current);
        }
      }
    }, 1000 / FRAME_RATE);
  };

  const handleEndInterview = () => {
    isInterviewEndedRef.current = true;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    cleanupMedia();
    
    sessionRef.current?.then(session => {
      try { (session as any).close(); } catch(e) {}
    });

    onEndInterview(transcriptRef.current);
  };

  const toggleMic = () => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach(track => track.enabled = !isMicOn);
      setIsMicOn(!isMicOn);
    }
  };

  const toggleVideo = () => {
    if (streamRef.current) {
      const newState = !isVideoOn;
      streamRef.current.getVideoTracks().forEach(track => track.enabled = newState);
      setIsVideoOn(newState);
      isVideoOnRef.current = newState;
    }
  };

  const handleReconnect = () => {
    connectToLiveAPI(true);
  };

  const handleApplySettings = () => {
    setShowSettings(false);
    handleReconnect();
  };

  const getConnectionColor = () => {
    if (connectionStatus === 'good') return 'text-green-400';
    if (connectionStatus === 'fair') return 'text-yellow-400';
    return 'text-red-400';
  };

  useEffect(() => {
    connectToLiveAPI();
    return () => {
      isInterviewEndedRef.current = true;
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col items-center justify-start min-h-[calc(100vh-80px)] p-3 md:p-6 bg-gray-900 w-full animate-in fade-in duration-500">
      <div className="w-full max-w-7xl flex flex-col lg:flex-row gap-4 md:gap-6 h-[calc(100vh-140px)]">
        
        {/* Left Panel: Meeting Grid (AI & User) */}
        <div className="flex flex-col gap-4 w-full lg:w-1/2 h-full">
           
           {/* AI Interviewer Tile */}
           <div className={`relative flex-1 bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl border transition-all duration-300 overflow-hidden shadow-2xl flex flex-col items-center justify-center ${isSpeaking ? 'border-blue-500/50 shadow-blue-900/20' : 'border-gray-700'}`}>
              
              {/* Animated AI Background */}
              <div className="absolute inset-0 opacity-20">
                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-blue-500 rounded-full blur-[80px] animate-pulse"></div>
              </div>

              {/* AI Avatar */}
              <div className="relative z-10 flex flex-col items-center">
                 <div className="relative mb-4">
                    {isSpeaking && (
                       <div className="absolute -inset-2 bg-blue-500 rounded-full opacity-40 animate-ping"></div>
                    )}
                    <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center shadow-lg border-4 border-gray-800 z-10">
                       <span className="text-2xl font-bold text-white">AI</span>
                    </div>
                 </div>
                 
                 <div className="flex flex-col items-center gap-1">
                   <h3 className="text-lg font-bold text-white flex items-center gap-2">
                     Alex (Interviewer)
                     {isSpeaking && <Activity className="w-4 h-4 text-blue-400 animate-pulse" />}
                   </h3>
                   <span className={`text-xs font-medium tracking-wider uppercase ${isSpeaking ? 'text-blue-400' : 'text-gray-500'}`}>
                      {isSpeaking ? 'Speaking...' : 'Listening'}
                   </span>
                 </div>
              </div>

              {/* Status Badge Top Left */}
              <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                 <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                 <span className="text-xs font-medium text-gray-300">Live Session</span>
                 <Signal className={`w-3 h-3 ml-1 ${getConnectionColor()}`} />
              </div>

              {/* Timer Top Right */}
              <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                 <Clock className="w-3 h-3 text-gray-400" />
                 <span className="text-xs font-mono text-gray-200">{formatTime(elapsedTime)}</span>
              </div>
           </div>

           {/* User Tile */}
           <div className="relative flex-1 bg-black rounded-2xl border border-gray-700 overflow-hidden shadow-xl">
              <video 
                 ref={videoRef} 
                 autoPlay 
                 muted 
                 playsInline 
                 className={`w-full h-full object-cover transform scale-x-[-1] ${!isVideoOn ? 'opacity-0' : 'opacity-100'}`} 
              />
              <canvas ref={canvasRef} className="hidden" />

              {/* Face Scanning Overlay Effect */}
              {isVideoOn && (
                <div className="absolute inset-0 pointer-events-none">
                  {/* Corners */}
                  <div className="absolute top-4 left-4 w-8 h-8 border-t-2 border-l-2 border-blue-500/50 rounded-tl-lg"></div>
                  <div className="absolute top-4 right-4 w-8 h-8 border-t-2 border-r-2 border-blue-500/50 rounded-tr-lg"></div>
                  <div className="absolute bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 border-blue-500/50 rounded-bl-lg"></div>
                  <div className="absolute bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 border-blue-500/50 rounded-br-lg"></div>
                  
                  {/* Scan Line */}
                  <div className="absolute top-1/2 left-0 w-full h-px bg-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.5)] animate-[scan_3s_ease-in-out_infinite]"></div>
                  
                  <div className="absolute bottom-4 right-14 flex items-center gap-1.5 bg-blue-500/20 backdrop-blur-sm px-2 py-1 rounded text-[10px] text-blue-200 border border-blue-500/30">
                     <ScanFace className="w-3 h-3" />
                     <span>FACE TRACKING ACTIVE</span>
                  </div>
                </div>
              )}

              {!isVideoOn && (
                  <div className="absolute inset-0 flex items-center justify-center text-gray-500 bg-gray-900/90 z-10">
                    <div className="flex flex-col items-center">
                      <VideoOff className="w-12 h-12 md:w-16 md:h-16 mb-2" />
                      <span className="text-sm font-medium">Camera Off</span>
                    </div>
                  </div>
              )}

              {/* User Label & Visualizer */}
              <div className="absolute bottom-4 left-4 flex items-center gap-3 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 z-20">
                  <User className="w-3 h-3 text-gray-300" />
                  <span className="text-xs font-medium text-white">You</span>
                  <div className="h-3 w-px bg-gray-600 mx-1"></div>
                  <UserVisualizer analyser={analyserNode} />
              </div>
           </div>
        </div>

        {/* Right Panel: Transcript & Controls */}
        <div className="flex flex-col w-full lg:w-1/2 h-[50vh] lg:h-full gap-4">
            
            {/* Resume Summary */}
             <div className="bg-gray-800/50 rounded-xl p-3 border border-gray-700 flex flex-col gap-2 relative group hover:bg-gray-800 transition-colors">
                <div 
                  className="flex justify-between items-center cursor-pointer"
                  onClick={() => setShowSummary(!showSummary)}
                >
                   <div className="flex items-center gap-2 text-blue-400">
                     <FileText className="w-4 h-4" />
                     <span className="text-sm font-semibold text-gray-200">
                       {analysis.candidateName ? `Candidate: ${analysis.candidateName}` : 'Focused Technical Interview'}
                     </span>
                   </div>
                   {showSummary ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
                </div>
                
                {showSummary && (
                  <div className="mt-2 pl-6 space-y-2">
                    <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed italic">
                      "{analysis.summary}"
                    </p>
                    {analysis.keySkills && analysis.keySkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {analysis.keySkills.slice(0, 5).map((skill, i) => (
                           <span key={i} className="text-[10px] bg-blue-500/10 text-blue-300 px-2 py-0.5 rounded-full border border-blue-500/20 font-medium">
                              {skill}
                           </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
             </div>

            {/* Transcript Container */}
            <div 
              ref={transcriptContainerRef}
              className="flex-1 overflow-y-auto bg-gray-800/30 rounded-2xl border border-gray-700/50 p-4 space-y-4 scroll-smooth"
            >
              {consolidatedTranscript.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 opacity-60">
                  <p className="text-sm">Session Initialized. Waiting for Alex...</p>
                  {isConnected && elapsedTime > 8 && (
                     <button onClick={() => connectToLiveAPI(true)} className="mt-4 text-xs bg-gray-800 px-3 py-2 rounded border border-gray-700 hover:border-blue-500 transition-colors text-blue-400">
                        Tap here if no audio starts
                     </button>
                  )}
                </div>
              )}
              
              {consolidatedTranscript.map((item, index) => {
                const isModel = item.role === 'model';
                return (
                  <div 
                    key={index} 
                    className={`flex ${isModel ? 'justify-start' : 'justify-end'} animate-in fade-in slide-in-from-bottom-2 duration-300`}
                  >
                    <div 
                      className={`
                        max-w-[90%] rounded-2xl p-3 md:p-4 text-sm md:text-base leading-relaxed shadow-md
                        ${isModel 
                          ? 'bg-gray-800 text-gray-100 rounded-tl-sm border border-gray-700' 
                          : 'bg-blue-600 text-white rounded-tr-sm'
                        }
                      `}
                    >
                      {isModel && index === consolidatedTranscript.length - 1 ? (
                        <StreamingMessage content={item.text} isStreaming={true} />
                      ) : (
                        <p className="whitespace-pre-wrap">{item.text}</p>
                      )}
                      
                      <span className={`text-[10px] mt-2 block opacity-50 ${isModel ? 'text-left' : 'text-right'}`}>
                        {new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            
            {/* Control Bar */}
            <div className="flex items-center justify-between gap-3 p-3 md:p-4 bg-gray-800 rounded-2xl border border-gray-700 shadow-xl z-30">
              <button 
                 onClick={() => setShowSettings(true)}
                 className="p-3 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors"
                 title="Settings"
              >
                <Settings className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-4">
                <button 
                  onClick={toggleMic}
                  className={`p-4 rounded-full transition-all duration-200 transform hover:scale-105 shadow-lg ${isMicOn ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-500 hover:bg-red-600 text-white'}`}
                >
                  {isMicOn ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
                </button>
                
                <button 
                  onClick={toggleVideo}
                  className={`p-4 rounded-full transition-all duration-200 transform hover:scale-105 shadow-lg ${isVideoOn ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-500 hover:bg-red-600 text-white'}`}
                >
                  {isVideoOn ? <VideoIcon className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
                </button>
              </div>

              <button 
                onClick={handleEndInterview}
                className="px-5 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-all shadow-lg hover:shadow-red-900/20 flex items-center gap-2 text-sm"
              >
                <PhoneOff className="w-5 h-5" />
                <span className="hidden md:inline">End Call</span>
              </button>
            </div>
        </div>
      </div>

       {/* Settings Modal */}
       {showSettings && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
           <div className="bg-gray-900 rounded-3xl border border-gray-700 w-full max-w-md shadow-2xl p-6">
              <div className="flex justify-between items-center mb-6">
                 <h2 className="text-xl font-bold text-white flex items-center gap-2">
                   <Settings className="w-5 h-5 text-blue-400" />
                   Session Settings
                 </h2>
                 <button onClick={() => setShowSettings(false)} className="text-gray-400 hover:text-white">
                   <X className="w-6 h-6" />
                 </button>
              </div>
              
              <div className="space-y-6">
                 <div className="space-y-3">
                   <label className="text-sm font-medium text-gray-300 flex justify-between">
                     <span>Video Quality (Bandwidth)</span>
                     <span className="text-blue-400">{Math.round(videoQuality * 100)}%</span>
                   </label>
                   <input 
                      type="range" 
                      min="0.1" 
                      max="0.9" 
                      step="0.1"
                      value={videoQuality}
                      onChange={(e) => setVideoQuality(parseFloat(e.target.value))}
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                   />
                   <p className="text-xs text-gray-500">Lower quality saves data and improves stability.</p>
                 </div>

                 <div className="space-y-3">
                   <label className="text-sm font-medium text-gray-300">Interviewer Voice</label>
                   <div className="grid grid-cols-3 gap-2">
                      {['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede'].map((voice) => (
                        <button
                          key={voice}
                          onClick={() => setSelectedVoice(voice)}
                          className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors border ${selectedVoice === voice ? 'bg-blue-600 text-white border-blue-500' : 'bg-gray-800 text-gray-400 border-gray-700 hover:border-gray-500'}`}
                        >
                          {voice}
                        </button>
                      ))}
                   </div>
                 </div>
                 
                 <div className="space-y-3">
                   <label className="text-sm font-medium text-gray-300 flex justify-between">
                     <span>Speaking Pace</span>
                     <span className="text-blue-400">{speechRate}x</span>
                   </label>
                   <input 
                      type="range" 
                      min="0.5" 
                      max="1.5" 
                      step="0.1"
                      value={speechRate}
                      onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                   />
                 </div>

                 <button 
                    onClick={handleApplySettings}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2"
                 >
                   <RefreshCw className="w-4 h-4" />
                   Apply & Reconnect
                 </button>
              </div>
           </div>
        </div>
       )}
       
       {/* Global Error Toast */}
       {errorMsg && !isConnected && (
         <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-red-600 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 z-50 animate-in slide-in-from-bottom-5">
            <AlertCircle className="w-5 h-5" />
            <span className="text-sm font-medium">{errorMsg}</span>
            <button onClick={handleReconnect} className="bg-white/20 hover:bg-white/30 px-3 py-1 rounded-full text-xs font-bold transition-colors">
              Reconnect
            </button>
         </div>
       )}
    </div>
  );
};

export default LiveInterview;