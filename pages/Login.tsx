
import React, { useState } from 'react';
import { db } from '../services/mockDb';
import { User, UserStatus } from '../types';
import GlassCard from '../components/GlassCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { APP_NAME } from '../constants';

interface LoginProps {
  onLogin: (user: User) => void;
  onNavigateToRegister: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin, onNavigateToRegister }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const users = db.getUsers();
    const user = users.find(u => u.username === username && u.password === password);

    if (user) {
      if (user.status === UserStatus.PENDING) {
        setError('Your account is pending approval from an administrator.');
      } else if (user.status === UserStatus.REJECTED) {
        setError('Your account access has been rejected.');
      } else {
        onLogin(user);
      }
    } else {
      setError('Invalid username or password.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-2xl shadow-indigo-600/40 mx-auto mb-4 border border-indigo-400/20">
            <span className="text-3xl font-bold text-white">N</span>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">{APP_NAME}</h1>
          <p className="text-slate-400 mt-2">Supply Chain Intelligence Portal</p>
        </div>

        <GlassCard className="border-indigo-500/10">
          <form onSubmit={handleLogin} className="space-y-6">
            {error && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                {error}
              </div>
            )}
            
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Username</label>
              <input 
                type="text" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                placeholder="Enter username"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Password</label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                placeholder="Enter password"
                required
              />
            </div>

            <button 
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 rounded-xl shadow-xl shadow-indigo-600/20 transition-all duration-200 transform active:scale-[0.98]"
            >
              Sign In
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-slate-500 text-sm">
              Don't have an account?{' '}
              <button 
                onClick={onNavigateToRegister}
                className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
              >
                Request Access
              </button>
            </p>
          </div>
        </GlassCard>

        {/* Android App & APK Installation */}
        <div className="mt-6 flex flex-col items-center justify-center gap-2">
          <PWAInstallButton />
          <p className="text-[11px] text-slate-500 text-center">
            Install on Android / iOS home screen or download signed APK file
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
