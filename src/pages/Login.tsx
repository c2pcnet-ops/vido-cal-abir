import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Video } from 'lucide-react';
import { loginWithGoogle } from '@/lib/firebase';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const fbUser = await loginWithGoogle();
      const res = await fetch('/api/auth/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: fbUser.uid,
          email: fbUser.email,
          name: fbUser.displayName,
          photoURL: fbUser.photoURL
        })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google login failed');
      
      login(data.token, data.user, data.notices || []);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to login with Google');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/signup';
      const body = isLogin ? { email, password } : { name, email, password };
      
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || 'Request failed');
      }
      
      if (isLogin) {
        login(data.token, data.user, data.notices || []);
        navigate('/dashboard');
      } else {
        setIsLogin(true);
        setError('Signup successful! Please login.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center transition-colors bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-[#0a0a0a] dark:to-[#111111]">
      <div className="max-w-md w-full mx-4 border border-white/50 dark:border-white/10 p-8 md:p-10 bg-white/70 dark:bg-[#151515]/80 backdrop-blur-3xl rounded-[2rem] shadow-2xl shadow-blue-500/10 dark:shadow-black/50">
        <div className="flex justify-center mb-8">
          <div className="p-4 bg-gradient-to-tr from-[#0b5cff] to-blue-400 rounded-2xl shadow-lg shadow-blue-500/30 ring-4 ring-white dark:ring-[#222]">
            <Video className="w-8 h-8 text-white" />
          </div>
        </div>
        <h2 className="text-3xl font-extrabold text-center tracking-tight text-gray-900 dark:text-white mb-2">
          {isLogin ? 'Welcome back' : 'Create an account'}
        </h2>
        <p className="text-center font-medium text-gray-500 dark:text-gray-400 mb-8">
          {isLogin ? 'Sign in to access your meetings' : 'Join to start hosting video calls'}
        </p>

        {error && (
          <div className="p-3 mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm font-medium animate-in fade-in slide-in-from-top-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {!isLogin && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-2">Name</label>
              <Input required value={name} onChange={e => setName(e.target.value)} placeholder="John Doe" className="h-12 bg-white/50 dark:bg-black/50 border-gray-200 dark:border-white/10 rounded-xl focus:border-[#0b5cff] focus:ring-1 focus:ring-[#0b5cff]" />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-2">Email</label>
            <Input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-12 bg-white/50 dark:bg-black/50 border-gray-200 dark:border-white/10 rounded-xl focus:border-[#0b5cff] focus:ring-1 focus:ring-[#0b5cff]"/>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-2">Password</label>
            <Input required type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={6} placeholder="••••••••" className="h-12 bg-white/50 dark:bg-black/50 border-gray-200 dark:border-white/10 rounded-xl focus:border-[#0b5cff] focus:ring-1 focus:ring-[#0b5cff]"/>
          </div>
          <Button type="submit" className="w-full h-12 text-base font-bold bg-[#0b5cff] hover:bg-[#094acf] text-white rounded-xl shadow-lg shadow-blue-500/20" disabled={loading}>
            {loading ? 'Processing...' : (isLogin ? 'Sign In' : 'Sign Up')}
          </Button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200 dark:border-white/10"></div>
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white dark:bg-[#151515] px-2 text-gray-500 font-bold uppercase tracking-widest">Or continue with</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full h-12 flex items-center justify-center gap-3 bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl hover:bg-gray-50 dark:hover:bg-white/5 transition-colors font-bold text-gray-700 dark:text-gray-300 shadow-sm"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          Google
        </button>

        <div className="mt-8 text-center text-sm">
          <span className="text-gray-500 dark:text-gray-400 font-medium">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
          </span>
          <button
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
            className="text-[#0b5cff] hover:text-blue-500 font-bold transition-colors"
          >
            {isLogin ? 'Sign up' : 'Log in'}
          </button>
        </div>
      </div>
    </div>
  );
}
