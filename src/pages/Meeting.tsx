import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Mic, MicOff, Video as VidIcon, VideoOff, Hand, MessageSquare, Users, PhoneOff, Send, Palette, LayoutGrid, User, Activity, Circle, CheckCircle } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

let socket: Socket;

interface RemotePeer {
  socketId: string;
  name: string;
  stream: MediaStream;
  isMuted: boolean;
  isVideoOff: boolean;
  isHandRaised: boolean;
  isHost: boolean;
  filter?: string;
}

export default function Meeting() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<RemotePeer[]>([]);
  const peersRef = useRef<RemotePeer[]>([]);
  const peerConnections = useRef<Record<string, RTCPeerConnection>>({});
  
  const audioContextRef = useRef<AudioContext | null>(null);

  const processStreamWithCompressor = (stream: MediaStream): MediaStream => {
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return stream;

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const audioCtx = audioContextRef.current;
      
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      // Create a fresh stream with only our audio track for the Web Audio processing graph
      const sourceNode = audioCtx.createMediaStreamSource(new MediaStream([audioTrack]));
      const compressor = audioCtx.createDynamicsCompressor();

      // Optimize DynamicsCompressorNode parameters specifically for background noise reduction (hiss, static, low hums)
      // and automatic voice gain leveling to prevent distortion/clipping
      compressor.threshold.setValueAtTime(-45, audioCtx.currentTime); // Attenuate sounds below -45dB
      compressor.knee.setValueAtTime(30, audioCtx.currentTime);      // Smooth curve for natural voice
      compressor.ratio.setValueAtTime(12, audioCtx.currentTime);     // Keep gain controlled above threshold
      compressor.attack.setValueAtTime(0.003, audioCtx.currentTime); // Extremely fast attack to catch spikes immediately
      compressor.release.setValueAtTime(0.25, audioCtx.currentTime); // Standard comfortable release for speech transitions

      const destination = audioCtx.createMediaStreamDestination();
      sourceNode.connect(compressor);
      compressor.connect(destination);

      const compressedAudioTrack = destination.stream.getAudioTracks()[0];
      
      const processedStream = new MediaStream();
      stream.getVideoTracks().forEach(track => processedStream.addTrack(track));
      if (compressedAudioTrack) {
        processedStream.addTrack(compressedAudioTrack);
      } else {
        processedStream.addTrack(audioTrack);
      }

      (processedStream as any)._rawStream = stream;
      return processedStream;
    } catch (e) {
      console.warn('Audio compressor processing failed', e);
      return stream;
    }
  };
  
  const [isJoined, setIsJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [waitingForHost, setWaitingForHost] = useState(false);
  const [joinRequests, setJoinRequests] = useState<{socketId: string, name: string, userId: string}[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Controls state
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  
  // UI Panels
  const [showChat, setShowChat] = useState(false);
  const showChatRef = useRef(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useEffect(() => {
    showChatRef.current = showChat;
    if (showChat) {
      setUnreadChatCount(0);
    }
  }, [showChat]);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showBgPanel, setShowBgPanel] = useState(false);
  const [showHostDashboard, setShowHostDashboard] = useState(false);
  const [showReactionPanel, setShowReactionPanel] = useState(false);
  
  const bgFilterRef = useRef('none');
  const [bgFilter, setBgFilter] = useState('none');
  const [duration, setDuration] = useState(0);

  const handleBgFilter = (f: string) => {
    setBgFilter(f);
    bgFilterRef.current = f;
    socket.emit('set-filter', { roomId, filter: f });
    setShowBgPanel(false);
  };
  const [layoutMode, setLayoutMode] = useState<'gallery' | 'speaker'>('gallery');
  
  // Participant chart data
  const [participantLog, setParticipantLog] = useState<{time: string, count: number}[]>([]);
  const [floatingEmojis, setFloatingEmojis] = useState<{id: string, socketId: string, emoji: string}[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);

  const isHostRef = useRef(false);
  const rawVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const canvasProcessorRef = useRef<number | null>(null);
  
  useEffect(() => {
    if (!isJoined) return;
    const interval = setInterval(() => {
      setDuration(d => {
        const newD = d + 1;
        // Log participant count every 5 seconds
        if (newD % 5 === 0) {
          setParticipantLog(prev => {
            const timeStr = formatDuration(newD);
            const count = 1 + peersRef.current.length;
            // Prevent duplicate adjacent logs if they are the exact same
            if (prev.length > 0 && prev[prev.length - 1].count === count) {
              return prev;
            }
            return [...prev, { time: timeStr, count }];
          });
        }
        return newD;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isJoined]);
  const [chatMessages, setChatMessages] = useState<{sender: string, text: string, time: string}[]>([]);
  const [chatInput, setChatInput] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, showChat]);

  // Initial Setup
  useEffect(() => {
    if (!roomId || !user) return;

    socket = io();
    
    // Check room validity
    fetch(`/api/rooms/${roomId}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          setErrorMsg(data.error);
          return;
        }
        setIsHost(data.isHost);
        isHostRef.current = data.isHost;
        
        // Start join process
        if (data.isHost) {
          startMediaAndJoin();
        } else {
          socket.emit('join-request', { roomId, userId: user.id, name: user.name });
          setWaitingForHost(true);
        }
      })
      .catch(() => setErrorMsg('Failed to fetch room data.'));

    // Socket listeners for waiting room
    socket.on('join-error', (msg) => {
      setErrorMsg(msg);
      setWaitingForHost(false);
    });

    socket.on('admitted', ({ admitted }) => {
      if (admitted) {
        setWaitingForHost(false);
        startMediaAndJoin();
      } else {
        setErrorMsg('Host denied your request to join.');
        setWaitingForHost(false);
      }
    });

    // Host receives requests
    socket.on('participant-join-request', (req) => {
      setJoinRequests(prev => [...prev, req]);
    });

    // WebRTC & Meeting Logic
    socket.on('user-joined', async ({ socketId, userId, name, isHost: pIsHost }) => {
      console.log('User joined:', socketId);
      // Create new RTCPeerConnection and offer
      const pc = createPeerConnection(socketId, name, pIsHost);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('signal', { to: socketId, signal: { type: 'offer', sdp: offer.sdp }, name: user!.name, isHost });
    });

    socket.on('signal', async ({ from, signal, name, isHost: fromHost }) => {
      if (signal.type === 'offer') {
        const pc = createPeerConnection(from, name || 'Connecting...', fromHost || false);
        await pc.setRemoteDescription(new RTCSessionDescription(signal));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('signal', { to: from, signal: { type: 'answer', sdp: answer.sdp } });
      } else if (signal.type === 'answer') {
        const pc = peerConnections.current[from];
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(signal));
      } else if (signal.candidate) {
        const pc = peerConnections.current[from];
        if (pc) await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    });

    socket.on('participant-left', (id) => {
      if (peerConnections.current[id]) {
        peerConnections.current[id].close();
        delete peerConnections.current[id];
      }
      setPeers(prev => prev.filter(p => p.socketId !== id));
    });

    socket.on('meeting-ended', () => {
      setErrorMsg('The host has ended this meeting.');
      cleanup();
    });

    // Control syncs
    socket.on('participant-muted', ({ socketId, isMuted }) => {
      updatePeer(socketId, { isMuted });
    });
    socket.on('participant-video', ({ socketId, isVideoOff }) => {
      updatePeer(socketId, { isVideoOff });
    });
    socket.on('participant-hand-raised', ({ socketId, isRaised }) => {
      updatePeer(socketId, { isHandRaised: isRaised });
      if (isHostRef.current && isRaised) playBeep();
    });

    socket.on('participant-filter', ({ socketId, filter }) => {
      updatePeer(socketId, { filter });
    });

    socket.on('reaction', ({ socketId, emoji }) => {
      const id = Math.random().toString(36);
      setFloatingEmojis(prev => [...prev, { id, socketId, emoji }]);
      setTimeout(() => {
        setFloatingEmojis(prev => prev.filter(r => r.id !== id));
      }, 3000);
    });

    socket.on('chat-message', (msg) => {
      setChatMessages(prev => [...prev, { sender: msg.senderName, text: msg.text, time: new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) }]);
      if (!showChatRef.current) {
        setUnreadChatCount(prev => prev + 1);
      }
    });

    return () => cleanup();
  }, [roomId, user]);

  const updatePeer = (id: string, updates: Partial<RemotePeer>) => {
    setPeers(prev => prev.map(p => p.socketId === id ? { ...p, ...updates } : p));
  };

  const cleanup = () => {
    if (canvasProcessorRef.current) cancelAnimationFrame(canvasProcessorRef.current);
    if (localStream) {
      localStream.getTracks().forEach(t => t.stop());
      if ((localStream as any)._rawStream) {
        ((localStream as any)._rawStream as MediaStream).getTracks().forEach(t => t.stop());
      }
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(console.error);
      audioContextRef.current = null;
    }
    Object.values(peerConnections.current).forEach((pc: any) => pc.close());
    socket?.disconnect();
  };

  const startMediaAndJoin = async () => {
    try {
      const rawStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          frameRate: { ideal: 30, max: 60 }
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 48000
        }
      });
      let finalAudioTrack = rawStream.getAudioTracks()[0];
      let finalVideoTrack = rawStream.getVideoTracks()[0];

      // Canvas processing for video filter
      if (finalVideoTrack) {
        rawVideoTrackRef.current = finalVideoTrack;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const videoEl = document.createElement('video');
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.autoplay = true;
        videoEl.srcObject = new MediaStream([finalVideoTrack]);
        
        videoEl.onplaying = () => {
          // Initialize canvas dimensions to match the actual HD video track
          canvas.width = videoEl.videoWidth || 1280;
          canvas.height = videoEl.videoHeight || 720;
          const drawFrame = () => {
            if (ctx && videoEl.videoWidth) {
              if (canvas.width !== videoEl.videoWidth || canvas.height !== videoEl.videoHeight) {
                canvas.width = videoEl.videoWidth;
                canvas.height = videoEl.videoHeight;
              }
              const currentFilter = bgFilterRef.current;
              ctx.filter = currentFilter !== 'none' ? currentFilter : 'none';
              ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            }
            canvasProcessorRef.current = requestAnimationFrame(drawFrame);
          };
          drawFrame();
        };

        // Capture at 30fps
        const canvasStream = canvas.captureStream(30);
        finalVideoTrack = canvasStream.getVideoTracks()[0];
      }

      let processedStream = rawStream;
      if (window.AudioContext || (window as any).webkitAudioContext) {
        try {
          processedStream = processStreamWithCompressor(rawStream);
          finalAudioTrack = processedStream.getAudioTracks()[0] || finalAudioTrack;
        } catch (e) {
          console.warn('Audio processing failed', e);
        }
      }

      const finalStream = new MediaStream([finalVideoTrack, finalAudioTrack]);
      (finalStream as any)._rawStream = rawStream;

      setLocalStream(finalStream);
      setIsJoined(true);
      socket.emit('join-room', { roomId, userId: user!.id, name: user!.name });
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not access camera/microphone. Please allow permissions.');
    }
  };

  const createPeerConnection = (peerSocketId: string, name: string, isHost: boolean) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    peerConnections.current[peerSocketId] = pc;

    if (localStream) {
      localStream.getTracks().forEach(track => pc.addTrack(track, localStream!));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('signal', { to: peerSocketId, signal: { candidate: event.candidate } });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      const processedStream = processStreamWithCompressor(remoteStream);
      setPeers(prev => {
        const ext = prev.find(p => p.socketId === peerSocketId);
        if (ext) return prev; // Already have it
        return [...prev, { socketId: peerSocketId, name, stream: processedStream, isMuted: false, isVideoOff: false, isHandRaised: false, isHost, filter: 'none' }];
      });
    };

    return pc;
  };

  // UI Actions
  const handleAdmit = (socketId: string) => {
    socket.emit('admit-participant', { socketId, admit: true });
    setJoinRequests(prev => prev.filter(r => r.socketId !== socketId));
  };

  const handleDeny = (socketId: string) => {
    socket.emit('admit-participant', { socketId, admit: false });
    setJoinRequests(prev => prev.filter(r => r.socketId !== socketId));
  };

  const toggleMuteLocal = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = isMuted; // If was muted, now enable
        setIsMuted(!isMuted);
        socket.emit('toggle-mute', { roomId, isMuted: !isMuted });
      }
    }
  };

  const toggleVideoLocal = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = isVideoOff; // If was off, now enable
        setIsVideoOff(!isVideoOff);
        socket.emit('toggle-video', { roomId, isVideoOff: !isVideoOff });
      }
    }
  };

  const toggleHand = () => {
    setIsHandRaised(!isHandRaised);
    socket.emit('raise-hand', { roomId, isRaised: !isHandRaised });
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socket.emit('chat-message', { roomId, text: chatInput.trim(), senderName: user?.name });
    setChatInput('');
  };

  const leaveMeeting = () => {
    if (isHost) {
      socket.emit('end-meeting', { roomId });
    } else {
      cleanup();
      navigate('/dashboard');
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }).catch(() => null);
      if (!displayStream) return;
      
      const recorder = new MediaRecorder(displayStream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `meeting_recording_${new Date().getTime()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        displayStream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      
      displayStream.getVideoTracks()[0].onended = () => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
          setIsRecording(false);
        }
      };
    } catch (err) {
      console.error('Recording failed:', err);
      alert('Failed to start recording. Please ensure screen capture & audio permissions are granted.');
    }
  };

  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 
      ? `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
      : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const playBeep = () => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.connect(ctx.destination);
    osc.frequency.value = 400;
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  };

  const handleReaction = (emoji: string) => {
    socket.emit('send-reaction', { roomId, emoji });
    setShowReactionPanel(false);
  };

  if (errorMsg) {
    return (
      <div className="h-screen bg-gray-900 text-white flex flex-col justify-center items-center">
        <h2 className="text-2xl mb-4 text-red-400">{errorMsg}</h2>
        <Button onClick={() => navigate('/dashboard')}>Return to Dashboard</Button>
      </div>
    );
  }

  if (waitingForHost) {
    return (
      <div className="h-screen bg-gray-900 text-white flex flex-col justify-center items-center">
        <div className="animate-pulse mb-6">
          <VidIcon className="w-16 h-16 text-gray-500" />
        </div>
        <h2 className="text-2xl font-medium mb-2">Please wait, the meeting host will let you in soon.</h2>
        <p className="text-gray-400 font-mono">{roomId}</p>
      </div>
    );
  }

  if (!isJoined) {
    return <div className="h-screen bg-gray-900 text-white flex items-center justify-center">Loading Media...</div>;
  }

  // Calculate Grid
  const totalTiles = 1 + peers.length;
  const gridCols = totalTiles === 1 
    ? 'grid-cols-1 max-w-2xl mx-auto' 
    : totalTiles === 2 
      ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl mx-auto' 
      : totalTiles <= 4 
        ? 'grid-cols-2 max-w-5xl mx-auto' 
        : totalTiles <= 6 
          ? 'grid-cols-2 md:grid-cols-3 max-w-6xl mx-auto' 
          : totalTiles <= 9 
            ? 'grid-cols-3 max-w-6xl mx-auto' 
            : 'grid-cols-2 md:grid-cols-4 max-w-7xl mx-auto';

  return (
    <div className="h-screen w-screen bg-[#0f0f0f] text-white flex flex-col font-sans overflow-hidden select-none relative">
      {/* Top Header Navigation */}
      <header className="h-12 flex items-center justify-between px-4 bg-black/40 backdrop-blur-sm border-b border-white/5 shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-green-500/20 px-2 py-0.5 rounded border border-green-500/30">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-[11px] font-bold text-green-400 tracking-widest">LIVE: {formatDuration(duration)}</span>
          </div>
          <span className="text-sm font-medium text-gray-300">Meeting Room • <span className="text-white font-mono">{roomId}</span></span>
        </div>
      </header>

      {/* Host Admissions Modal */}
      {isHost && joinRequests.length > 0 && (
        <div className="absolute bottom-28 left-8 w-72 bg-white/10 backdrop-blur-2xl border border-white/20 p-4 rounded-2xl shadow-2xl animate-in slide-in-from-bottom-8 z-50">
          <h3 className="font-medium text-xs text-gray-300 uppercase tracking-widest mb-3">Waiting Room</h3>
          {joinRequests.map(req => (
            <div key={req.socketId} className="flex items-start gap-3 mb-3 last:mb-0">
              <div className="w-8 h-8 rounded-full bg-[#0b5cff] flex items-center justify-center text-white font-bold text-xs">{req.name.slice(0, 2).toUpperCase()}</div>
              <div className="flex-1">
                <h4 className="text-xs font-bold">{req.name}</h4>
                <p className="text-[10px] text-gray-300 mb-2">Wants to join the meeting</p>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1 py-1 h-7 text-[10px] font-bold" onClick={() => handleAdmit(req.socketId)}>Admit</Button>
                  <Button size="sm" variant="outline" className="flex-1 py-1 h-7 text-[10px] font-bold border-white/10 bg-white/5" onClick={() => handleDeny(req.socketId)}>Deny</Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex overflow-hidden p-4 gap-4">
        
        {/* Meeting Area */}
        <div className={`flex-1 transition-all duration-300 ${layoutMode === 'speaker' ? 'flex flex-col md:flex-row gap-4' : `grid ${gridCols} gap-4 w-full h-fit self-center items-center justify-center`}`}>
          
          {layoutMode === 'speaker' && (
             <div className="flex-1 bg-black rounded-2xl overflow-hidden relative shadow-2xl">
               {/* Main Speaker View - defaulting to first peer or local if none */}
               {peers.length > 0 ? (
                 <div className="absolute inset-0 w-full h-full pointer-events-none">
                    <VideoTile stream={peers[0].stream} muted={false} mirrored={false} filter={peers[0].filter || 'none'} />
                    {peers[0].isVideoOff && (
                      <div className="absolute inset-0 flex items-center justify-center z-20 bg-gray-800">
                        <div className="w-32 h-32 rounded-full bg-purple-600 flex items-center justify-center text-4xl font-bold border-4 border-white/10">
                          {peers[0].name?.slice(0, 2).toUpperCase()}
                        </div>
                      </div>
                    )}
                    <div className="absolute bottom-6 left-6 flex items-center gap-3 px-4 py-2 bg-black/60 backdrop-blur-md rounded-xl border border-white/10 z-30">
                      <div className="flex bg-black/40 rounded px-2 py-1 gap-2 border border-white/5">
                        {peers[0].isMuted ? <MicOff className="w-4 h-4 text-red-500" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                        {peers[0].isVideoOff && <VideoOff className="w-4 h-4 text-red-500" />}
                      </div>
                      <span className="text-sm font-semibold">{peers[0].name}</span>
                      {peers[0].isHost && <span className="bg-[#0b5cff] text-white px-2 py-0.5 rounded text-[10px]">HOST</span>}
                    </div>
                    {peers[0].isHandRaised && (
                      <div className="absolute top-6 left-6 bg-yellow-500 text-black px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-2 z-30 shadow-lg">
                        <Hand className="w-5 h-5 fill-black" /> Raised Hand
                      </div>
                    )}
                    {/* Reaction Overlay */}
                    {floatingEmojis.filter(r => r.socketId === peers[0].socketId).map(reaction => (
                       <div key={reaction.id} className="absolute inset-x-0 bottom-24 flex justify-center pb-8 animate-in slide-in-from-bottom-10 fade-out zoom-in-50 duration-1000 z-40 pointer-events-none">
                         <span className="text-6xl animate-bounce">{reaction.emoji}</span>
                       </div>
                    ))}
                 </div>
               ) : (
                 <div className="absolute inset-0 w-full h-full pointer-events-none">
                    <VideoTile stream={localStream} muted={true} mirrored={true} filter={bgFilter} />
                    {isVideoOff && (
                      <div className="absolute inset-0 flex items-center justify-center z-20 bg-gray-800">
                        <div className="w-32 h-32 rounded-full bg-[#0b5cff] flex items-center justify-center text-4xl font-bold border-4 border-white/20">
                          {user?.name.slice(0, 2).toUpperCase()}
                        </div>
                      </div>
                    )}
                    <div className="absolute bottom-6 left-6 flex items-center gap-3 px-4 py-2 bg-black/60 backdrop-blur-md rounded-xl border border-white/10 z-30">
                      <div className="flex bg-black/40 rounded px-2 py-1 gap-2 border border-white/5">
                        {isMuted ? <MicOff className="w-4 h-4 text-red-500" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                        {isVideoOff && <VideoOff className="w-4 h-4 text-red-500" />}
                      </div>
                      <span className="text-sm font-semibold">{user?.name} (You)</span>
                      {isHost && <span className="bg-[#0b5cff] text-white px-2 py-0.5 rounded text-[10px]">HOST</span>}
                    </div>
                    {isHandRaised && (
                      <div className="absolute top-6 left-6 bg-yellow-500 text-black px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-2 z-30 shadow-lg">
                        <Hand className="w-5 h-5 fill-black" /> Raised Hand
                      </div>
                    )}
                    {/* Reaction Overlay */}
                    {floatingEmojis.filter(r => r.socketId === socket?.id).map(reaction => (
                       <div key={reaction.id} className="absolute inset-x-0 bottom-24 flex justify-center pb-8 animate-in slide-in-from-bottom-10 fade-out zoom-in-50 duration-1000 z-40 pointer-events-none">
                         <span className="text-6xl animate-bounce">{reaction.emoji}</span>
                       </div>
                    ))}
                 </div>
               )}
             </div>
          )}

          {/* Thumbnail List for Speaker Layout OR Grid tiles for Gallery View */}
          <div className={layoutMode === 'speaker' ? 'w-full md:w-64 flex flex-row md:flex-col gap-4 overflow-auto snap-mandatory snap-x md:snap-y' : 'contents'}>
            
            {/* Local Video Tile */
            (layoutMode === 'gallery' || peers.length > 0) && (
              <div className={`relative bg-gradient-to-br from-gray-800 to-gray-700 rounded-2xl overflow-hidden border-2 border-[#0b5cff] group ${layoutMode === 'speaker' ? 'shrink-0 h-40 w-48 md:w-full md:h-36 snap-start' : 'shadow-[0_0_20px_rgba(11,92,255,0.3)] aspect-video w-full'}`}>
                 <div className="absolute inset-0 z-10 w-full h-full pointer-events-none">
                   <VideoTile stream={localStream} muted={true} mirrored={true} filter={bgFilter} />
                 </div>
                 {isVideoOff && (
                   <div className="absolute inset-0 flex items-center justify-center z-20 bg-gray-800">
                     <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-[#0b5cff] flex items-center justify-center text-2xl font-bold border-4 border-white/20">
                       {user?.name.slice(0, 2).toUpperCase()}
                     </div>
                   </div>
                 )}
                 <div className="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-md rounded-lg border border-white/10 z-30">
                   <div className="flex bg-black/40 rounded px-1 py-0.5 gap-1 border border-white/5">
                     {isMuted ? <MicOff className="w-2.5 h-2.5 text-red-500" /> : <Mic className="w-2.5 h-2.5 text-emerald-400" />}
                     {isVideoOff && <VideoOff className="w-2.5 h-2.5 text-red-500" />}
                   </div>
                   <span className="text-[10px] font-semibold">{user?.name} (You)</span>
                 </div>
                 {isHandRaised && (
                   <div className="absolute top-2 left-2 bg-yellow-500 text-black px-1.5 py-0.5 rounded font-bold text-[9px] flex items-center gap-1 z-30">
                     <Hand className="w-2.5 h-2.5" />
                   </div>
                 )}
                 {/* Reaction Overlay */}
                 {floatingEmojis.filter(r => r.socketId === socket?.id).map(reaction => (
                    <div key={reaction.id} className="absolute inset-x-0 bottom-12 flex justify-center pb-8 animate-in slide-in-from-bottom-10 fade-out zoom-in-50 duration-1000 z-40 pointer-events-none">
                      <span className="text-4xl animate-bounce">{reaction.emoji}</span>
                    </div>
                 ))}
              </div>
            )}

            {/* Remote Videos */}
            {(layoutMode === 'gallery' ? peers : peers.slice(1)).map(peer => (
              <div key={peer.socketId} className={`relative bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl overflow-hidden border border-white/10 group ${layoutMode === 'speaker' ? 'shrink-0 h-40 w-48 md:w-full md:h-36 snap-start' : 'shadow-2xl aspect-video w-full'}`}>
                <div className="absolute inset-0 z-10 w-full h-full pointer-events-none">
                  <VideoTile stream={peer.stream} muted={false} mirrored={false} filter={peer.filter || 'none'} />
                </div>
                {peer.isVideoOff && (
                  <div className="absolute inset-0 flex items-center justify-center z-20 bg-gray-800">
                   <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-purple-600 flex items-center justify-center text-2xl font-bold border-4 border-white/10">
                     {peer.name?.slice(0, 2).toUpperCase()}
                   </div>
                 </div>
                )}
                <div className="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-md rounded-lg border border-white/10 z-30">
                  <div className="flex bg-black/40 rounded px-1 py-0.5 gap-1 border border-white/5">
                    {peer.isMuted ? <MicOff className="w-2.5 h-2.5 text-red-500" /> : <Mic className="w-2.5 h-2.5 text-emerald-400" />}
                    {peer.isVideoOff && <VideoOff className="w-2.5 h-2.5 text-red-500" />}
                  </div>
                  <span className="text-[10px] font-semibold">{peer.name || 'Connecting...'}</span>
                  {peer.isHost && <span className="bg-[#0b5cff] text-white px-1 py-0.5 rounded text-[8px] ml-1">HOST</span>}
                </div>
                {peer.isHandRaised && (
                 <div className="absolute top-2 left-2 bg-yellow-500 text-black px-1.5 py-0.5 rounded font-bold text-[9px] flex items-center gap-1 z-30">
                   <Hand className="w-2.5 h-2.5" />
                 </div>
               )}
               {/* Reaction Overlay */}
               {floatingEmojis.filter(r => r.socketId === peer.socketId).map(reaction => (
                  <div key={reaction.id} className="absolute inset-x-0 bottom-12 flex justify-center pb-8 animate-in slide-in-from-bottom-10 fade-out zoom-in-50 duration-1000 z-40 pointer-events-none">
                    <span className="text-4xl animate-bounce">{reaction.emoji}</span>
                  </div>
               ))}
              </div>
            ))}
          </div>
        </div>

        {/* Side Panels */}
        {showParticipants && (
           <aside className="fixed md:relative right-4 top-16 bottom-20 md:inset-auto w-80 z-40 flex flex-col bg-slate-950/95 md:bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden shrink-0 animate-in slide-in-from-right-8">
              <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
                <h3 className="text-sm font-bold tracking-tight uppercase">Participants ({1 + peers.length})</h3>
                <button className="text-gray-400 hover:text-white" onClick={() => setShowParticipants(false)}>✕</button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 text-xs">
                 <div className="flex items-center justify-between">
                   <div className="flex items-center gap-2">
                     <div className="w-8 h-8 rounded-full bg-[#0b5cff] flex items-center justify-center font-bold text-white border border-white/10">{user?.name.slice(0, 2).toUpperCase()}</div>
                     <span className="font-semibold truncate text-white">{user?.name} (You)</span>
                   </div>
                   <div className="flex items-center gap-2 text-gray-400">
                     {isMuted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4" />}
                     {isVideoOff ? <VideoOff className="w-4 h-4 text-red-400" /> : <VidIcon className="w-4 h-4" />}
                     {isHandRaised && <Hand className="w-4 h-4 text-yellow-400" />}
                   </div>
                 </div>
                 {peers.map(p => (
                   <div key={p.socketId} className="flex items-center justify-between">
                     <div className="flex items-center gap-2">
                       <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center font-bold text-white border border-white/10">{p.name?.slice(0, 2).toUpperCase() || '?'}</div>
                       <span className="font-semibold truncate text-white max-w-[120px]">{p.name || 'Joining...'}</span>
                     </div>
                     <div className="flex items-center gap-2 text-gray-400">
                       {p.isMuted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4" />}
                       {p.isVideoOff ? <VideoOff className="w-4 h-4 text-red-400" /> : <VidIcon className="w-4 h-4" />}
                       {p.isHandRaised && <Hand className="w-4 h-4 text-yellow-400" />}
                     </div>
                   </div>
                 ))}
              </div>
           </aside>
        )}

        {showChat && (
           <aside className="fixed md:relative right-4 top-16 bottom-20 md:inset-auto w-80 z-40 flex flex-col bg-slate-950/95 md:bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden shrink-0 animate-in slide-in-from-right-8">
              <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
                <h3 className="text-sm font-bold tracking-tight uppercase">In-Meeting Chat</h3>
                <button className="text-gray-400 hover:text-white" onClick={() => setShowChat(false)}>✕</button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 text-xs scrollbar-thin scrollbar-thumb-white/10">
                 {chatMessages.length === 0 ? (
                   <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-gray-400">
                     <MessageSquare className="w-8 h-8 opacity-20 mb-2" />
                     <p className="text-[11px]">No messages yet. Say hello to everyone!</p>
                   </div>
                 ) : (
                   chatMessages.map((msg, i) => {
                     const isMe = msg.sender === user?.name;
                     return (
                       <div key={i} className={`flex flex-col gap-0.5 ${isMe ? 'items-end' : 'items-start'}`}>
                         {!isMe && (
                           <span className="text-[10px] font-bold text-gray-400 ml-1 mb-0.5">
                             {msg.sender}
                           </span>
                         )}
                         <div className={`p-2 px-3.5 rounded-2xl text-[11px] leading-relaxed max-w-[85%] break-words shadow-sm ${
                           isMe 
                             ? 'bg-[#0b5cff] text-white rounded-tr-none' 
                             : 'bg-white/10 text-white rounded-tl-none border border-white/5'
                         }`}>
                           <p>{msg.text}</p>
                         </div>
                         <span className="text-[9px] text-gray-500 mt-0.5 px-1 font-medium select-none">
                           {msg.time}
                         </span>
                       </div>
                     );
                   })
                 )}
                 <div ref={chatBottomRef} />
              </div>
              <div className="p-4 mt-auto border-t border-white/5">
                 <form onSubmit={sendChat} className="bg-black/40 p-3 rounded-xl border border-white/10 flex flex-col gap-2">
                    <span className="text-[9px] text-gray-400 font-extrabold uppercase tracking-wide">To: Everyone</span>
                    <div className="flex gap-2 items-center">
                      <input type="text" placeholder="Type message..." className="bg-transparent border-none focus:ring-0 flex-1 text-xs outline-none text-white placeholder-gray-500" value={chatInput} onChange={e=>setChatInput(e.target.value)} />
                      <button type="submit" className="p-1 text-[#0b5cff] hover:text-[#0b5cff]/80 transition-colors">
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                 </form>
              </div>
           </aside>
        )}
        {showHostDashboard && isHost && (
           <aside className="fixed md:relative right-4 top-16 bottom-20 md:inset-auto w-[400px] max-w-full z-40 flex flex-col bg-slate-950/95 md:bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden shrink-0 animate-in slide-in-from-right-8">
              <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
                <h3 className="text-sm font-bold tracking-tight uppercase">Meeting Dashboard</h3>
                <button className="text-gray-400 hover:text-white" onClick={() => setShowHostDashboard(false)}>✕</button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
                <div>
                  <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">Live Participant Activity</h4>
                  <div className="h-48 w-full bg-black/20 rounded-xl p-4 border border-white/5">
                    {participantLog.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={participantLog}>
                          <XAxis dataKey="time" stroke="#4b5563" fontSize={10} tickMargin={10} minTickGap={30} />
                          <YAxis stroke="#4b5563" fontSize={10} allowDecimals={false} domain={[0, 'dataMax + 2']} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                            itemStyle={{ color: '#10b981' }}
                          />
                          <Line type="stepAfter" dataKey="count" stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: '#10b981' }} activeDot={{ r: 5 }} animationDuration={500} />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-gray-500 font-mono">Gathering data...</div>
                    )}
                  </div>
                </div>
                
                <div className="bg-[#0b5cff]/10 rounded-xl p-4 border border-[#0b5cff]/20">
                  <h4 className="text-xs font-semibold text-[#0b5cff] uppercase tracking-widest mb-2">Meeting Stats</h4>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-gray-400 uppercase">Current Peak</span>
                      <span className="text-xl font-bold font-mono">{Math.max(...participantLog.map(l => l.count), totalTiles)}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-gray-400 uppercase">Current Users</span>
                      <span className="text-xl font-bold font-mono">{totalTiles}</span>
                    </div>
                  </div>
                </div>
              </div>
           </aside>
        )}
      </main>

      {/* Bottom Controls Bar */}
      <footer className="h-24 flex items-center justify-center px-4 relative shrink-0 z-10 w-full">
        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-2xl px-6 py-3 rounded-2xl border border-white/10 shadow-2xl overflow-x-auto snap-x max-w-full">
          <div className="flex flex-col items-center gap-1 group snap-center min-w-fit pr-2">
            <button onClick={() => setLayoutMode(prev => prev === 'gallery' ? 'speaker' : 'gallery')} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 transition-all text-white">
               {layoutMode === 'gallery' ? <User className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
            </button>
            <span className="text-[10px] text-gray-400">{layoutMode === 'gallery' ? 'Speaker' : 'Gallery'}</span>
          </div>

          <div className="w-px h-8 bg-white/10 mx-2 shrink-0"></div>

          <div className="flex flex-col items-center gap-1 group snap-center min-w-fit">
            <button onClick={toggleMuteLocal} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 transition-all">
               {isMuted ? <MicOff className="w-5 h-5 text-red-500" /> : <Mic className="w-5 h-5" />}
            </button>
            <span className="text-[10px] text-gray-400">{isMuted ? 'Unmute' : 'Mute'}</span>
          </div>

          <div className="flex flex-col items-center gap-1 group snap-center min-w-fit">
            <button onClick={toggleVideoLocal} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 transition-all">
               {isVideoOff ? <VideoOff className="w-5 h-5 text-red-500" /> : <VidIcon className="w-5 h-5" />}
            </button>
            <span className="text-[10px] text-gray-400">{isVideoOff ? 'Start Vid' : 'Stop Vid'}</span>
          </div>

          <div className="w-px h-8 bg-white/10 mx-2 shrink-0"></div>

          <div className="flex flex-col items-center gap-1 group relative snap-center min-w-fit">
            <button onClick={() => setShowBgPanel(!showBgPanel)} className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all ${showBgPanel ? 'bg-[#0b5cff]/20 border border-[#0b5cff]/30 text-[#0b5cff]' : 'bg-white/10 hover:bg-white/20 border border-white/10 text-white'}`}>
               <Palette className="w-4 h-4" />
            </button>
            <span className="text-[10px] text-gray-400">Effects</span>
            
            {showBgPanel && (
              <div className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-gray-900/90 backdrop-blur-3xl border border-white/15 p-2 rounded-xl shadow-[0_0_40px_rgba(0,0,0,0.5)] flex gap-2 pb-3 pt-3 pointer-events-auto z-50">
                {[
                  { label: 'Normal', filter: 'none', color: '#1f2937' },
                  { label: 'Blur', filter: 'blur(8px)', color: '#4b5563' },
                  { label: 'Sepia', filter: 'sepia(1) saturate(2)', color: '#d97706' },
                  { label: 'Blue', filter: 'sepia(1) hue-rotate(180deg) saturate(3)', color: '#0b5cff' },
                  { label: 'B/W', filter: 'grayscale(1)', color: '#6b7280' }
                ].map(f => (
                  <button 
                    key={f.label} 
                    onClick={() => handleBgFilter(f.filter)}
                    className={`w-12 h-12 rounded-lg border-2 flex items-center justify-center text-[10px] font-bold text-white shadow-inner transition-transform hover:scale-105 ${bgFilter === f.filter ? 'border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: f.color }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-1 group">
            <button onClick={() => {setShowParticipants(!showParticipants); setShowChat(false); setShowBgPanel(false);}} className={`w-10 h-10 flex items-center justify-center rounded-xl ${showParticipants ? 'bg-[#0b5cff]/20 border border-[#0b5cff]/30 text-[#0b5cff]' : 'bg-white/10 hover:bg-white/20 border border-white/10'} relative`}>
               <Users className="w-4 h-4" />
               <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#0b5cff] text-white text-[9px] flex items-center justify-center rounded-full border border-black font-bold tracking-tighter">
                 {1 + peers.length}
               </span>
            </button>
            <span className="text-[10px] text-gray-400">Users</span>
          </div>

          <div className="flex flex-col items-center gap-1 group">
            <button 
              onClick={() => {
                setShowChat(!showChat); 
                setShowParticipants(false); 
                setShowBgPanel(false);
                setUnreadChatCount(0);
              }} 
              className={`w-10 h-10 flex items-center justify-center rounded-xl relative ${showChat ? 'bg-[#0b5cff]/20 border border-[#0b5cff]/30 text-[#0b5cff]' : 'bg-white/10 hover:bg-white/20 border border-white/10'}`}
            >
               <MessageSquare className="w-4 h-4" />
               {!showChat && unreadChatCount > 0 && (
                 <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] flex items-center justify-center rounded-full border border-black font-black leading-none animate-pulse">
                   {unreadChatCount}
                 </span>
               )}
            </button>
            <span className="text-[10px] text-gray-400">Chat</span>
          </div>

          <div className="flex flex-col items-center gap-1 group relative">
            <button onClick={() => {setShowReactionPanel(!showReactionPanel); setShowBgPanel(false);}} className={`w-10 h-10 flex items-center justify-center rounded-xl ${showReactionPanel ? 'bg-yellow-500/20 border border-yellow-500/30 text-yellow-500' : 'bg-white/10 hover:bg-white/20 border border-white/10'} transition-all`}>
               <Hand className="w-4 h-4" />
            </button>
            <span className="text-[10px] text-gray-400">React</span>
            
            {showReactionPanel && (
              <div className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-gray-900/90 backdrop-blur-3xl border border-white/15 p-2 rounded-xl shadow-[0_0_40px_rgba(0,0,0,0.5)] flex gap-2 pb-2 pt-2 pointer-events-auto z-50">
                {['👍', '👏', '😂', '😮', '💖', '🎉'].map(emoji => (
                  <button 
                    key={emoji} 
                    onClick={() => handleReaction(emoji)}
                    className="w-10 h-10 flex items-center justify-center text-2xl hover:bg-white/10 rounded-lg transition-transform hover:scale-110 active:scale-95"
                  >
                    {emoji}
                  </button>
                ))}
                <div className="w-px h-8 bg-white/10 mx-1 self-center"></div>
                <button 
                  onClick={toggleHand}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${isHandRaised ? 'bg-yellow-500 text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                  {isHandRaised ? 'Lower' : 'Raise'} ✋
                </button>
              </div>
            )}
          </div>

          {isHost && (
            <>
              <div className="w-px h-8 bg-white/10 mx-2 shrink-0"></div>
              <div className="flex flex-col items-center gap-1 group relative snap-center min-w-fit pl-2">
                <button onClick={toggleRecording} className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all ${isRecording ? 'bg-red-500/20 border border-red-500/30 text-red-500 animate-pulse' : 'bg-white/10 hover:bg-white/20 border border-white/10 text-white'}`}>
                   {isRecording ? <CheckCircle className="w-4 h-4" /> : <Circle className="w-4 h-4 text-red-500 fill-red-500" />}
                </button>
                <span className="text-[10px] text-gray-400">{isRecording ? 'Stop Rec' : 'Start Rec'}</span>
              </div>
              <div className="flex flex-col items-center gap-1 group relative snap-center min-w-fit pr-2 pl-2">
                <button onClick={() => {setShowHostDashboard(!showHostDashboard); setShowChat(false); setShowParticipants(false); setShowBgPanel(false);}} className={`w-10 h-10 flex items-center justify-center rounded-xl ${showHostDashboard ? 'bg-emerald-500/20 border border-emerald-500/30 text-emerald-500' : 'bg-white/10 hover:bg-white/20 border border-white/10'} transition-all`}>
                   <Activity className="w-4 h-4" />
                </button>
                <span className="text-[10px] text-gray-400">Dashboard</span>
              </div>
            </>
          )}

          <div className="w-px h-8 bg-white/10 mx-2 shrink-0"></div>

          <button onClick={leaveMeeting} className="px-4 h-10 shrink-0 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-[0_0_20px_rgba(220,38,38,0.4)] transition-all uppercase tracking-tight ml-2">
            {isHost ? 'End Meeting' : 'Leave'}
          </button>
        </div>
      </footer>
    </div>
  );
}

const VideoTile = React.memo(function VideoTile({ stream, muted, mirrored, filter }: { stream: MediaStream | null, muted: boolean, mirrored: boolean, filter?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
    }
  }, [stream]);

  return (
    <video 
      ref={videoRef} 
      autoPlay 
      playsInline 
      muted={muted} 
      className={`absolute inset-0 w-full h-full object-cover transition-transform ${mirrored ? 'scale-x-[-1]' : ''}`} 
      style={{ filter: filter !== 'none' ? filter : undefined }}
    />
  );
});
