import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ShieldCheck } from 'lucide-react';

export default function AdminLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('adminToken', data.token);
        navigate('/admin/dashboard');
      } else {
        setError(data.error);
      }
    } catch {
      setError('Login failed');
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-gray-800 p-8 rounded-2xl shadow-2xl border border-gray-700">
        <div className="flex justify-center mb-6">
          <ShieldCheck className="w-12 h-12 text-[#0b5cff]" />
        </div>
        <h2 className="text-2xl font-bold text-white text-center mb-6">Admin Portal</h2>
        {error && <div className="text-red-400 text-sm mb-4 text-center">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input placeholder="Username" value={username} onChange={e=>setUsername(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
          <Input type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} className="bg-gray-900 border-gray-700 text-white" />
          <Button type="submit" className="w-full">Admin Login</Button>
        </form>
      </div>
    </div>
  );
}
