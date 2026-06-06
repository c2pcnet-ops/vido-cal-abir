import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Video, Plus, Settings, LogOut, X, Moon, Sun, Copy, Mail, Activity, Eye, Bell } from 'lucide-react';

export default function Dashboard() {
  const { user, notices, token, logout, contactEmail } = useAuth();
  const navigate = useNavigate();
  const [joinRoomId, setJoinRoomId] = useState('');
  const [createdRoomId, setCreatedRoomId] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [isDark, setIsDark] = useState(document.documentElement.classList.contains('dark'));
  const [showMailDropdown, setShowMailDropdown] = useState(false);
  const [historyData, setHistoryData] = useState<any>(null);
  const [dismissedNoticeIds, setDismissedNoticeIds] = useState<string[]>([]);
  
  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    } else {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    }
    setIsDark(!isDark);
  };

  const loadHistory = async () => {
    try {
      const res = await fetch('/api/rooms/history', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!data.error) {
        setHistoryData(data);
      }
    } catch (err) {
      console.error('Failed to load meeting history:', err);
    }
  };

  useEffect(() => {
    if (token) {
      loadHistory();
    }
  }, [token]);

  const handleCreateMeeting = async () => {
    try {
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedRoomId(data.roomId);
        loadHistory(); // Refresh history
        navigate(`/room/${data.roomId}`);
      } else {
        alert(data.error || 'Failed to create meeting');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleJoinMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinRoomId) {
      navigate(`/room/${joinRoomId}`);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/update-password', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      if (res.ok) {
        setMsg('Password updated!');
        setCurrentPassword('');
        setNewPassword('');
      } else {
        const data = await res.json();
        setMsg(data.error || 'Failed to update');
      }
    } catch (err) {
      setMsg('Error updating password');
    }
  };

  const handleDeleteAccount = async () => {
    if (confirm("Are you sure? This cannot be undone.")) {
      await fetch('/api/auth/delete-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      logout();
    }
  };

  const activeNotices = notices.filter(n => !dismissedNoticeIds.includes(n.id));

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0a] text-white' : 'bg-gray-50 text-gray-900'} transition-colors duration-300 flex flex-col font-sans`}>
      <header className={`${isDark ? 'bg-[#111111]/80 border-white/5' : 'bg-white/80 border-gray-200'} backdrop-blur-xl border-b p-4 shrink-0 transition-colors z-20 sticky top-0`}>
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-[#0b5cff] to-blue-400 rounded-xl shadow-lg shadow-blue-500/20">
              <Video className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">{useAuth().siteName || 'ZoomClon'}</h1>
          </div>
          <div className="flex items-center gap-3">
            {(user?.email === contactEmail || user?.email === 'abirytpk@gmail.com' || user?.email === 'abirwebstudio@gmail.com') && (
              <Button onClick={() => navigate('/admin/dashboard')} className="mr-2 h-9 text-xs font-bold bg-[#0b5cff]/10 text-[#0b5cff] hover:bg-[#0b5cff]/20">
                Admin Console
              </Button>
            )}
            
            <span className={`hidden md:flex items-center gap-2 text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'} mr-2`}>
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Profile" className="w-8 h-8 rounded-full shadow-sm" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center font-bold text-xs ring-2 ring-white/10">
                  {user?.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
              Hi, <span className={isDark ? 'text-white' : 'text-gray-900'}>{user?.name}</span>
            </span>

            {/* Mail / Notice Button dropdown */}
            <div className="relative">
              <button 
                onClick={() => setShowMailDropdown(!showMailDropdown)} 
                className={`p-2 rounded-xl transition-all relative ${isDark ? 'bg-white/5 hover:bg-white/10 text-gray-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}
                title="Admin Notices"
              >
                <Mail className="w-5 h-5" />
                {notices.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] flex items-center justify-center rounded-full border border-black font-extrabold animate-pulse">
                    {notices.length}
                  </span>
                )}
              </button>

              {showMailDropdown && (
                <div className={`absolute right-0 mt-3 w-80 p-4 rounded-2xl border shadow-2xl z-50 animate-in slide-in-from-top-2 duration-200 ${isDark ? 'bg-[#111111] border-white/10 shadow-black/80' : 'bg-white border-gray-150 shadow-md'}`}>
                  <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-500/10">
                    <span className="font-bold text-xs tracking-tight uppercase">Admin Notices</span>
                    <span className="text-[10px] bg-[#0b5cff]/15 text-[#0b5cff] py-0.5 px-2 rounded-full font-bold">{notices.length} Total</span>
                  </div>
                  {notices.length === 0 ? (
                    <div className="text-center py-6 text-xs text-gray-400">No admin notices yet.</div>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                      {notices.map((n) => (
                        <div key={n.id} className={`p-3 rounded-xl border text-left ${isDark ? 'bg-white/5 border-white/5 hover:bg-white/10' : 'bg-gray-50 border-gray-150 hover:bg-gray-100'} transition-all`}>
                          <p className="text-xs leading-relaxed text-gray-300 font-medium">{n.message}</p>
                          {n.date && <p className="text-[9px] text-gray-500 mt-1.5">{new Date(n.date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button onClick={toggleTheme} className={`p-2 rounded-xl transition-all ${isDark ? 'bg-white/5 hover:bg-white/10 text-yellow-400' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}>
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button onClick={() => setShowSettings(!showSettings)} className={`p-2 rounded-xl transition-all ${isDark ? 'bg-white/5 hover:bg-white/10 text-gray-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}>
              <Settings className="w-5 h-5" />
            </button>
            <button onClick={logout} className={`p-2 rounded-xl transition-all ${isDark ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400' : 'bg-red-50 hover:bg-red-100 text-red-600'}`}>
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 flex flex-col gap-6 relative">
        {activeNotices.length > 0 && (
          <div className="w-full flex flex-col gap-2 z-10">
            {activeNotices.map(n => (
              <div key={n.id} className="bg-[#0b5cff] text-white p-3 px-4 rounded-xl shadow-lg shadow-blue-500/20 flex justify-between items-center text-sm font-medium animate-in slide-in-from-top-4 duration-300">
                <span>📢 {n.message}</span>
                <button onClick={() => setDismissedNoticeIds(prev => [...prev, n.id])} className="text-white/70 hover:text-white p-1 ml-2">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 flex flex-col items-center justify-center p-4 md:p-8 w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-3xl mb-12">
            {/* Create Meeting Card */}
            <div className={`p-8 rounded-3xl border shadow-xl flex flex-col items-center text-center transition-all hover:-translate-y-1 ${isDark ? 'bg-[#111111] border-white/5 shadow-black/50' : 'bg-white border-gray-100 shadow-gray-200/50'}`}>
              <div className="w-20 h-20 bg-gradient-to-br from-[#eb534b] to-red-600 text-white rounded-3xl flex items-center justify-center mb-6 shadow-lg shadow-red-500/20">
                <Video className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold mb-2">New Meeting</h2>
              <p className={`text-sm mb-8 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Generate a secure room and invite peers.</p>
              <Button onClick={handleCreateMeeting} className="w-full h-12 text-base font-bold bg-[#0b5cff] hover:bg-[#094acf] rounded-xl shadow-lg shadow-blue-500/20">
                Start a Meeting
              </Button>
              {createdRoomId && (
                <div className={`mt-6 p-4 rounded-xl w-full text-left relative animate-in fade-in zoom-in-95 ${isDark ? 'bg-white/5 border border-white/10' : 'bg-blue-50 border border-blue-100'}`}>
                  <span className={`text-xs uppercase tracking-widest font-bold mb-2 block ${isDark ? 'text-gray-500' : 'text-blue-600'}`}>Room ID</span>
                  <div className="flex items-center justify-between mb-4">
                    <span className={`font-mono text-lg font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>{createdRoomId}</span>
                    <button 
                      onClick={() => navigator.clipboard.writeText(`${window.location.origin}/room/${createdRoomId}`)}
                      className={`p-2 rounded-lg transition-colors ${isDark ? 'bg-white/10 hover:bg-white/20 text-gray-300' : 'bg-white hover:bg-gray-100 text-gray-600 shadow-sm'}`}
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <Button onClick={() => navigate(`/room/${createdRoomId}`)} className="w-full h-10 font-bold bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg shadow-lg shadow-emerald-500/20">
                    Enter Room
                  </Button>
                </div>
              )}
            </div>

            {/* Join Meeting Card */}
            <div className={`p-8 rounded-3xl border shadow-xl flex flex-col items-center text-center transition-all hover:-translate-y-1 ${isDark ? 'bg-[#111111] border-white/5 shadow-black/50' : 'bg-white border-gray-100 shadow-gray-200/50'}`}>
              <div className="w-20 h-20 bg-gradient-to-br from-[#0b5cff] to-blue-600 text-white rounded-3xl flex items-center justify-center mb-6 shadow-lg shadow-blue-500/20">
                <Plus className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Join</h2>
              <p className={`text-sm mb-8 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Enter a room ID to join an ongoing meeting.</p>
              <form onSubmit={handleJoinMeeting} className="w-full flex w-full flex-col gap-4">
                <Input 
                  placeholder="Enter Meeting ID" 
                  value={joinRoomId} 
                  onChange={e => setJoinRoomId(e.target.value)} 
                  required
                  className={`h-12 font-mono text-center text-lg rounded-xl border-2 ${isDark ? 'bg-black/50 border-white/10 focus:border-[#0b5cff] text-white' : 'bg-gray-50 border-gray-200 focus:border-[#0b5cff] text-gray-900'}`}
                />
                <Button type="submit" className={`h-12 text-base font-bold rounded-xl border-2 shadow-sm ${isDark ? 'bg-transparent border-white/20 hover:bg-white/10 text-white' : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-900'}`}>
                  Join Meeting
                </Button>
              </form>
            </div>
          </div>

          {/* Meeting History Section */}
          {historyData && (
            <div className="w-full max-w-3xl animate-in slide-in-from-bottom-8 duration-500 mt-4">
              <h3 className={`text-md font-bold tracking-tight mb-4 flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                <Activity className="w-4 h-4 text-[#0b5cff]" />
                Your Meeting History
              </h3>

              {/* Quick Stats Grid */}
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#111111] border-white/5' : 'bg-white border-gray-100 shadow-sm'} text-center`}>
                  <span className="block text-2xl font-extrabold tracking-tight text-[#0b5cff]">{historyData.totalCount}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Total Held</span>
                </div>
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#111111] border-white/5' : 'bg-white border-gray-100 shadow-sm'} text-center`}>
                  <span className="block text-2xl font-extrabold tracking-tight text-emerald-500">{historyData.hostedCount}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>As Host</span>
                </div>
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#111111] border-white/5' : 'bg-white border-gray-100 shadow-sm'} text-center`}>
                  <span className="block text-2xl font-extrabold tracking-tight text-purple-500">{historyData.participatedCount}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>As Guest</span>
                </div>
              </div>

              {/* History Records Table/List */}
              <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-[#111111] border-white/5' : 'bg-white border-gray-100 shadow-sm'}`}>
                {historyData.history && historyData.history.length === 0 ? (
                  <div className={`text-center py-10 text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                    No meeting history recorded yet. Start or join a meeting to begin!
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className={`${isDark ? 'bg-white/5 text-gray-400' : 'bg-gray-50 text-gray-500'} text-[9px] uppercase font-bold tracking-wider border-b ${isDark ? 'border-white/5' : 'border-gray-100'}`}>
                          <th className="p-3">Room ID</th>
                          <th className="p-3">Role</th>
                          <th className="p-3">Date Joined</th>
                          <th className="p-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDark ? 'divide-white/5' : 'divide-gray-150'} text-xs font-medium`}>
                        {historyData.history.slice().reverse().map((record: any) => (
                          <tr key={record.id} className={`${isDark ? 'hover:bg-white/5' : 'hover:bg-gray-50'} transition-colors`}>
                            <td className="p-3 font-mono font-bold text-[#0b5cff]">{record.roomId}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] uppercase font-extrabold tracking-widest ${record.role === 'host' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-purple-500/10 text-purple-400'}`}>
                                {record.role}
                              </span>
                            </td>
                            <td className={`p-3 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                              {new Date(record.joinedAt).toLocaleString()}
                            </td>
                            <td className="p-3 text-right">
                              {record.isActive ? (
                                <span className="text-emerald-400 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                  Live
                                </span>
                              ) : (
                                <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Ended</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
          </div>

        {/* Settings Modal */}
        {showSettings && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" 
              onClick={() => setShowSettings(false)}
            />
            
            {/* Modal Box */}
            <div className={`relative w-full max-w-sm rounded-3xl shadow-2xl p-6 border flex flex-col z-50 animate-in zoom-in-95 duration-200 ${isDark ? 'bg-[#111111] border-white/10 text-white' : 'bg-white border-gray-100 text-gray-900 font-sans'}`}>
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold tracking-tight">Account Settings</h3>
                <button onClick={() => setShowSettings(false)} className={`p-2 rounded-full transition-colors ${isDark ? 'hover:bg-white/10 text-gray-400' : 'hover:bg-gray-150 text-gray-500'}`}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="flex flex-col gap-5">
                <div className={`p-4 rounded-xl flex items-center gap-4 ${isDark ? 'bg-black/40 border border-white/5' : 'bg-gray-50 border border-gray-100'}`}>
                  {user?.photoURL ? (
                    <img src={user.photoURL} alt="Profile" className="w-12 h-12 rounded-full shadow-lg" />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#0b5cff] text-white flex items-center justify-center font-bold text-lg shadow-lg">
                      {user?.name?.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <label className={`text-[9px] font-extrabold uppercase tracking-widest ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Profile</label>
                    <div className="mt-0.5 font-bold text-base leading-tight">{user?.name}</div>
                    <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{user?.email}</div>
                  </div>
                </div>

                <div className={`h-px ${isDark ? 'bg-white/5' : 'bg-gray-100'}`} />

                <form onSubmit={handleUpdatePassword} className="space-y-3">
                  <label className={`text-[9px] font-extrabold uppercase tracking-widest mb-1.5 block ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Security</label>
                  <Input type="password" placeholder="Current Password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required 
                    className={`rounded-lg ${isDark ? 'bg-black/50 border-white/10 text-xs' : 'text-xs'}`} />
                  <Input type="password" placeholder="New Password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={6} required 
                    className={`rounded-lg ${isDark ? 'bg-black/50 border-white/10 text-xs' : 'text-xs'}`} />
                  <Button type="submit" size="sm" className={`w-full font-bold h-9 text-xs justify-center ${isDark ? 'bg-[#0b5cff] hover:bg-[#0746cb] text-white' : 'bg-gray-900 text-white hover:bg-gray-800'}`}>Update Password</Button>
                  {msg && <div className="text-xs mt-2 text-center text-emerald-500 font-bold">{msg}</div>}
                </form>

                <div className={`h-px ${isDark ? 'bg-white/5' : 'bg-gray-100'}`} />

                <div>
                  <Button variant="danger" size="sm" className="w-full font-bold h-9 text-xs shadow-lg shadow-red-500/10 justify-center" onClick={handleDeleteAccount}>
                    Delete Account
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
