import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, User } from 'lucide-react';

const Login = () => {
  const [role, setRole] = useState('waiter'); // default to waiter
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleKeyPress = (num) => {
    if (pin.length < 4) {
      setPin(prev => prev + num);
    }
  };

  const handleClear = () => {
    setPin('');
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await login(role, username, password, pin);
      
      if (user.role === 'admin') {
        navigate('/admin');
      } else if (user.role === 'waiter') {
        navigate('/waiter');
      } else if (user.role === 'kitchen') {
        navigate('/kitchen');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(circle at center, #111115 0%, #070708 100%)',
      padding: '20px'
    }}>
      <div className="glass-card animate-fade-in" style={{
        width: '100%',
        maxWidth: '420px',
        border: '1px solid rgba(212, 175, 55, 0.2)',
        textAlign: 'center'
      }}>
        {/* Restaurant Header */}
        <div style={{ marginBottom: '24px', paddingBottom: '18px', borderBottom: '1px solid rgba(212, 175, 55, 0.2)' }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ width: '100%', maxWidth: '290px', height: 'auto', objectFit: 'contain', margin: '0 auto', display: 'block' }}
          />
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.72rem', letterSpacing: '1.8px', textTransform: 'uppercase', marginTop: '8px' }}>
            Staff &amp; Operations Portal
          </p>
        </div>

        {/* Role Tab Selector */}
        <div style={{
          display: 'flex',
          background: 'rgba(255,255,255,0.03)',
          padding: '4px',
          borderRadius: 'var(--border-radius-md)',
          marginBottom: '24px',
          border: '1px solid rgba(255,255,255,0.05)'
        }}>
          {['waiter', 'kitchen', 'admin'].map((r) => (
            <button
              key={r}
              onClick={() => { setRole(r); setError(''); setPin(''); setUsername(''); setPassword(''); }}
              style={{
                flex: 1,
                padding: '10px 0',
                borderRadius: '8px',
                fontSize: '0.9rem',
                fontWeight: '600',
                textTransform: 'capitalize',
                color: role === r ? '#000000' : 'var(--color-text-secondary)',
                background: role === r ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                boxShadow: role === r ? '0 2px 8px rgba(212,175,55,0.2)' : 'none'
              }}
            >
              {r === 'kitchen' ? 'Kitchen' : r}
            </button>
          ))}
        </div>

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: 'var(--color-danger)',
            padding: '12px',
            borderRadius: 'var(--border-radius-md)',
            marginBottom: '20px',
            fontSize: '0.9rem'
          }}>
            {error}
          </div>
        )}

        {role === 'admin' ? (
          // Admin Standard Login Form
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ position: 'relative' }}>
              <User size={18} style={{ position: 'absolute', left: '16px', top: '15px', color: 'var(--color-text-muted)' }} />
              <input
                type="text"
                placeholder="Username"
                className="form-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{ paddingLeft: '48px' }}
                required
              />
            </div>

            <div style={{ position: 'relative' }}>
              <Lock size={18} style={{ position: 'absolute', left: '16px', top: '15px', color: 'var(--color-text-muted)' }} />
              <input
                type="password"
                placeholder="Password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingLeft: '48px' }}
                required
              />
            </div>

            <button 
              type="submit" 
              className="btn-primary" 
              style={{ width: '100%', marginTop: '8px' }}
              disabled={loading}
            >
              {loading ? <div className="loading-spinner"></div> : 'Enter Admin Panel'}
            </button>
          </form>
        ) : (
          // Waiter / Kitchen PIN touch login pad
          <div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              marginBottom: '24px'
            }}>
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    border: '2px solid var(--color-primary)',
                    background: pin.length > idx ? 'var(--color-primary)' : 'transparent',
                    boxShadow: pin.length > idx ? '0 0 8px var(--color-primary)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                />
              ))}
            </div>

            {/* Custom touch keyboard */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '12px',
              maxWidth: '300px',
              margin: '0 auto'
            }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleKeyPress(num.toString())}
                  style={{
                    height: '60px',
                    borderRadius: '50%',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.05)',
                    color: 'var(--color-text-primary)',
                    fontSize: '1.4rem',
                    fontWeight: '500',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onMouseDown={(e) => e.target.style.background = 'rgba(212,175,55,0.1)'}
                  onMouseUp={(e) => e.target.style.background = 'rgba(255,255,255,0.03)'}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                style={{
                  height: '60px',
                  borderRadius: '50%',
                  color: 'var(--color-danger)',
                  fontSize: '0.9rem',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                CLEAR
              </button>
              <button
                type="button"
                onClick={() => handleKeyPress('0')}
                style={{
                  height: '60px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.05)',
                  color: 'var(--color-text-primary)',
                  fontSize: '1.4rem',
                  fontWeight: '500',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                0
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pin.length === 4) handleSubmit();
                }}
                disabled={pin.length !== 4 || loading}
                style={{
                  height: '60px',
                  borderRadius: '50%',
                  color: pin.length === 4 ? 'var(--color-primary-light)' : 'var(--color-text-muted)',
                  fontSize: '0.9rem',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {loading ? <div className="loading-spinner"></div> : 'ENTER'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
