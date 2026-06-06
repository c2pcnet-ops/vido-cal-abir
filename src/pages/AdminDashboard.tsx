import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ShieldCheck, Users, Video, Ban, Trash2, Send, PowerOff, Settings } from 'lucide-react';

export default function AdminDashboard() {
  const [data, setData] = useState<any>(null);
  const [notice, setNotice] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');
  const [siteName, setSiteName] = useState('ZoomClon');
  const [siteTitle, setSiteTitle] = useState('ZoomClon Video Meetings');
  const [contactEmail, setContactEmail] = useState('admin@example.com');
  const [contactTelegram, setContactTelegram] = useState('');
  const navigate = useNavigate();
  const token = localStorage.getItem('adminToken') || localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      navigate('/admin');
      return;
    }
    fetchData();
    fetchSettings();
  }, []);

  const fetchData = async () => {
    const res = await fetch('/api/admin/dashboard', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      setData(await res.json());
    } else {
      localStorage.removeItem('adminToken');
      navigate('/admin');
    }
  };

  const fetchSettings = async () => {
     const res = await fetch('/api/admin/settings', { headers: { Authorization: `Bearer ${token}` } });
     if (res.ok) {
        const set = await res.json();
        setMaxParticipants(set.maxParticipants || 200);
        if (set.siteName) setSiteName(set.siteName);
        if (set.siteTitle) setSiteTitle(set.siteTitle);
        if (set.contactEmail) setContactEmail(set.contactEmail);
        if (set.contactTelegram) setContactTelegram(set.contactTelegram);
     }
  };

  const handleBan = async (id: string) => {
    await fetch(`/api/admin/users/${id}/ban`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    fetchData();
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this user completely?')) {
      await fetch(`/api/admin/users/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      fetchData();
    }
  };

  const sendNotice = async () => {
    if (!notice.trim()) return;
    await fetch('/api/admin/notice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: notice })
    });
    setNotice('');
    alert('Notice sent!');
  };

  const updateSettings = async () => {
    await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ maxParticipants: parseInt(maxParticipants), siteName, siteTitle, contactEmail, contactTelegram })
    });
    // Immediately update it in context
    const event = new CustomEvent('settingsUpdated', { detail: { siteName, siteTitle, contactEmail, contactTelegram } });
    window.dispatchEvent(event);
    alert('Settings updated!');
  };

  const endMeeting = async (id: string) => {
    await fetch(`/api/admin/meetings/${id}/end`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    fetchData();
  };

  if (!data) return <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">Loading...</div>;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-300 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        
        <header className="flex justify-between items-center pb-6 border-b border-gray-800">
           <div className="flex items-center gap-3">
             <ShieldCheck className="w-8 h-8 text-[#0b5cff]" />
             <h1 className="text-2xl font-bold text-white tracking-tight">Admin Console</h1>
           </div>
           <Button variant="outline" onClick={() => { 
             localStorage.removeItem('adminToken'); 
             navigate(localStorage.getItem('token') ? '/dashboard' : '/admin'); 
           }}>Exit Admin</Button>
        </header>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
           <StatCard icon={<Video />} label="Active Meetings" value={data.stats.activeMeetings} />
           <StatCard icon={<Video />} label="Total Meetings" value={data.stats.totalMeetings} />
           <StatCard icon={<Users />} label="Active Users" value={data.stats.activeUsers} />
           <StatCard icon={<Ban />} label="Banned Users" value={data.stats.bannedUsers} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          <div className="lg:col-span-2 space-y-8">
            {/* Users Table */}
            <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-xl">
               <div className="px-6 py-4 border-b border-gray-700 font-medium text-white">Registered Users</div>
               <div className="overflow-x-auto">
                 <table className="w-full text-sm text-left">
                   <thead className="text-xs text-gray-400 bg-gray-900/50 uppercase">
                     <tr>
                       <th className="px-6 py-3">Name/Email</th>
                       <th className="px-6 py-3">Status</th>
                       <th className="px-6 py-3">Actions</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-gray-700">
                     {data.users.map((u: any) => (
                       <tr key={u.id} className="hover:bg-gray-700/50">
                         <td className="px-6 py-4">
                            <div className="text-gray-200 font-medium">{u.name}</div>
                            <div className="text-gray-500">{u.email}</div>
                         </td>
                         <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider ${u.status === 'Active' ? 'bg-green-500/10 text-green-400' : u.status === 'Banned' ? 'bg-yellow-500/10 text-yellow-400' : 'bg-red-500/10 text-red-400'}`}>{u.status}</span>
                         </td>
                         <td className="px-6 py-4 flex gap-2">
                            {u.status !== 'Deleted' && (
                              <>
                                <Button size="sm" variant={u.status === 'Banned' ? 'outline' : 'danger'} onClick={() => handleBan(u.id)} className="h-8 text-xs">{u.status === 'Banned' ? 'Unban' : 'Ban'}</Button>
                                <Button size="sm" variant="danger" onClick={() => handleDelete(u.id)} className="h-8 w-8 p-0"><Trash2 className="w-4 h-4" /></Button>
                              </>
                            )}
                         </td>
                       </tr>
                     ))}
                   </tbody>
                 </table>
               </div>
            </div>

            {/* Meetings Table */}
            <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-xl">
               <div className="px-6 py-4 border-b border-gray-700 font-medium text-white">Recent Meetings</div>
               <div className="overflow-x-auto">
                 <table className="w-full text-sm text-left">
                   <thead className="text-xs text-gray-400 bg-gray-900/50 uppercase">
                     <tr>
                       <th className="px-6 py-3">Room ID</th>
                       <th className="px-6 py-3">Status</th>
                       <th className="px-6 py-3">Created</th>
                       <th className="px-6 py-3">Action</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-gray-700">
                     {data.meetings.slice(-10).reverse().map((m: any) => (
                       <tr key={m.roomId} className="hover:bg-gray-700/50">
                         <td className="px-6 py-4 font-mono text-gray-300">{m.roomId}</td>
                         <td className="px-6 py-4">
                           {m.isActive ? <span className="text-green-400 flex items-center gap-1"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span> Live</span> : <span className="text-gray-500">Ended</span>}
                         </td>
                         <td className="px-6 py-4 text-gray-500">{new Date(m.createdAt).toLocaleString()}</td>
                         <td className="px-6 py-4">
                            {m.isActive && <Button size="sm" variant="danger" onClick={() => endMeeting(m.roomId)} className="h-8 text-xs flex gap-1 items-center"><PowerOff className="w-3 h-3"/> End Now</Button>}
                         </td>
                       </tr>
                     ))}
                   </tbody>
                 </table>
               </div>
            </div>
          </div>

          <div className="space-y-8">
             {/* Send Notice */}
             <div className="bg-gray-800 rounded-xl border border-gray-700 p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-2 text-white font-medium mb-2">
                  <Send className="w-5 h-5 text-[#0b5cff]" />
                  Send Global Notice
                </div>
                <Input value={notice} onChange={e=>setNotice(e.target.value)} placeholder="Type a message to all users..." className="bg-gray-900 border-gray-700 text-white" />
                <Button onClick={sendNotice} className="w-full">Broadcast Notice</Button>
             </div>

             {/* Settings */}
             <div className="bg-gray-800 rounded-xl border border-gray-700 p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-2 text-white font-medium mb-2">
                  <Settings className="w-5 h-5 text-[#0b5cff]" />
                  Platform Settings
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Site Name</label>
                  <Input value={siteName} onChange={e=>setSiteName(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Site Title (SEO/Browser)</label>
                  <Input value={siteTitle} onChange={e=>setSiteTitle(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Contact Email</label>
                  <Input value={contactEmail} onChange={e=>setContactEmail(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Contact Telegram Link</label>
                  <Input value={contactTelegram} onChange={e=>setContactTelegram(e.target.value)} placeholder="https://t.me/username" className="bg-gray-900 border-gray-700 text-white" />
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Max Participants Per Room</label>
                  <Input type="number" value={maxParticipants} onChange={e=>setMaxParticipants(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
                </div>
                <Button onClick={updateSettings} className="w-full">Save Settings</Button>
             </div>
          </div>

        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: any) {
  return (
    <div className="bg-gray-800 rounded-xl border border-gray-700 p-6 flex items-center gap-4 shadow-lg">
      <div className="p-3 bg-gray-900 rounded-lg text-[#0b5cff]">{icon}</div>
      <div>
        <div className="text-sm text-gray-400">{label}</div>
        <div className="text-2xl font-bold text-white tracking-tight">{value}</div>
      </div>
    </div>
  );
}
