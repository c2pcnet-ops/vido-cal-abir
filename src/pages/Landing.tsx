import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Video, Shield, Zap, Contact, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function Landing() {
  const navigate = useNavigate();
  const { siteName, contactEmail, contactTelegram } = useAuth();
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-[#0a0a0a] dark:to-[#111111] overflow-hidden">
      {/* Header */}
      <header className="absolute top-0 w-full p-6 flex justify-between items-center z-10">
         <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-[#0b5cff] to-blue-400 rounded-xl shadow-lg shadow-blue-500/20">
              <Video className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">{siteName || 'ZoomClon'}</h1>
          </div>
          <Button onClick={() => navigate('/login')} className="font-bold bg-white/50 dark:bg-white/10 text-gray-900 dark:text-white hover:bg-white dark:hover:bg-white/20 border border-gray-200 dark:border-white/10">
            Login
          </Button>
      </header>

      {/* Hero Section */}
      <main className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 flex flex-col items-center justify-center text-center px-4 max-w-5xl mx-auto z-10">
        <div className="mb-6 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 dark:bg-[#0b5cff]/10 text-blue-800 dark:text-[#0b5cff] text-sm font-bold border border-blue-200 dark:border-[#0b5cff]/20">
           <Zap className="w-4 h-4" /> HD Video & Audio Enabled
        </div>
        <h2 className="text-5xl md:text-7xl font-extrabold tracking-tight text-gray-900 dark:text-white mb-6 leading-tight">
          Reliable Video Meetings. <br className="hidden md:block"/>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#0b5cff] to-cyan-400">For Everyone.</span>
        </h2>
        <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 max-w-2xl mb-10 font-medium">
          Connect, collaborate, and celebrate from anywhere with {siteName || 'ZoomClon'}. Experience crystal clear HD video and audio.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto items-center justify-center">
          <Button onClick={() => navigate('/login')} className="h-14 px-8 text-lg font-bold bg-[#0b5cff] hover:bg-[#094acf] text-white rounded-2xl shadow-xl shadow-blue-500/30 transition-all hover:-translate-y-1">
            Get Started For Free
          </Button>
          <Button onClick={() => window.location.href=`mailto:${contactEmail}`} variant="outline" className="h-14 px-8 text-lg font-bold rounded-2xl border-2 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 text-gray-900 dark:text-white transition-all flex items-center justify-center gap-2">
            <Contact className="w-5 h-5" /> Contact Email
          </Button>
          {contactTelegram && (
            <Button onClick={() => window.open(contactTelegram, '_blank', 'noopener,noreferrer')} variant="outline" className="h-14 px-8 text-lg font-bold rounded-2xl border-2 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 text-gray-900 dark:text-white transition-all flex items-center justify-center gap-2">
              <Send className="w-5 h-5 text-[#0088cc]" /> Telegram Support
            </Button>
          )}
        </div>
      </main>

      {/* Features */}
      <section className="bg-white dark:bg-[#151515] py-24 relative z-10 border-t border-gray-100 dark:border-white/5">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
           <div className="flex flex-col items-center">
             <div className="p-4 bg-blue-100 dark:bg-[#0b5cff]/10 rounded-3xl mb-6 text-blue-600 dark:text-[#0b5cff]">
               <Video className="w-8 h-8" />
             </div>
             <h3 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">HD Video Quality</h3>
             <p className="text-gray-600 dark:text-gray-400">Crisp, clear 720p HD video and intelligent noise suppression for distraction-free meetings.</p>
           </div>
           <div className="flex flex-col items-center">
             <div className="p-4 bg-emerald-100 dark:bg-emerald-500/10 rounded-3xl mb-6 text-emerald-600 dark:text-emerald-400">
               <Shield className="w-8 h-8" />
             </div>
             <h3 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">Secure Rooms</h3>
             <p className="text-gray-600 dark:text-gray-400">Unique meeting links and admin moderation ensure your conversations stay private.</p>
           </div>
           <div className="flex flex-col items-center">
             <div className="p-4 bg-purple-100 dark:bg-purple-500/10 rounded-3xl mb-6 text-purple-600 dark:text-purple-400">
               <Zap className="w-8 h-8" />
             </div>
             <h3 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">Instant Access</h3>
             <p className="text-gray-600 dark:text-gray-400">Join instantly from the browser without installing any bloated native apps.</p>
           </div>
        </div>
      </section>

      {/* Decorative background blobs */}
      <div className="absolute top-[-100px] left-[-100px] w-96 h-96 bg-blue-500/20 dark:bg-blue-600/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-[20%] right-[-100px] w-[500px] h-[500px] bg-indigo-500/20 dark:bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none"></div>
    </div>
  );
}
