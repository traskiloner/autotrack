import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, User, AlertCircle, ShieldAlert, KeyRound, CheckCircle2, ArrowLeft } from 'lucide-react';
import { PrivacyPolicyModal } from '../components/PrivacyPolicyModal';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export const Auth: React.FC = () => {
  const { login, registerUser, apiFetch } = useAuth();
  const [mode, setMode] = useState<AuthMode>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('resetToken')) {
      return 'reset';
    }
    return 'login';
  });
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('resetToken') || '';
    }
    return '';
  });
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  useEffect(() => {
    const checkSetup = async () => {
      try {
        const res = await apiFetch('/api/admin/setup-check');
        if (res && res.setupRequired) {
          setSetupRequired(true);
        }
      } catch (err) {
        console.error('Error checking admin setup:', err);
      }
    };
    checkSetup();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!setupRequired && mode === 'forgot') {
      setLoading(true);
      try {
        const res = await apiFetch('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setSuccessMsg(
          res?.message ||
            'Si existe una cuenta asociada a ese correo, te hemos enviado un enlace y código de recuperación.'
        );
      } catch (err: any) {
        setError(err.message || 'Error al solicitar la recuperación de contraseña');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!setupRequired && mode === 'reset') {
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken.trim(), password }),
        });
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.delete('resetToken');
          window.history.replaceState({}, '', url.toString());
        }
        setResetToken('');
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        setSuccessMsg(res?.message || 'Contraseña restablecida correctamente. Inicia sesión con tu nueva contraseña.');
      } catch (err: any) {
        setError(err.message || 'Error al restablecer la contraseña');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    const isLogin = mode === 'login';
    let path = isLogin ? '/api/auth/login' : '/api/auth/register';
    if (setupRequired) {
      path = '/api/admin/setup';
    }

    const body = isLogin && !setupRequired ? { email, password } : { username, email, password };

    try {
      const data = await apiFetch(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      if (isLogin && !setupRequired) {
        login(data.token, data.user, data.refreshToken);
      } else {
        registerUser(data.token, data.user, data.refreshToken);
      }
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error inesperado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container animate-fade-in">
        <div className="auth-header">
          <div className="auth-logo">🚗💨</div>
          <h1 className="auth-title">AUTOTRACK</h1>
          <p className="auth-subtitle">Mantén el control de tus vehículos</p>
        </div>

        <div className="glass-card">
          {setupRequired ? (
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '50%', background: 'rgba(255, 179, 0, 0.1)', border: '1px solid rgba(255, 179, 0, 0.2)', color: 'var(--warning)', marginBottom: '12px' }}>
                <ShieldAlert size={28} />
              </div>
              <h2 style={{ marginBottom: '8px' }}>Inicializar Superusuario</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: '1.4' }}>
                No hay ninguna cuenta de administrador en el sistema. Crea el superusuario inicial para comenzar.
              </p>
            </div>
          ) : (
            <h2 style={{ marginBottom: '24px', textAlign: 'center' }}>
              {mode === 'login'
                ? 'Iniciar Sesión'
                : mode === 'register'
                ? 'Crear Cuenta'
                : mode === 'forgot'
                ? 'Recuperar Contraseña'
                : 'Nueva Contraseña'}
            </h2>
          )}

          {error && (
            <div 
              className="glass-container" 
              style={{ 
                background: 'rgba(239, 68, 68, 0.1)', 
                borderColor: 'var(--danger)', 
                padding: '12px 16px', 
                borderRadius: 'var(--radius-md)', 
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#ff8a8a',
                fontSize: '0.9rem'
              }}
            >
              <AlertCircle size={20} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div 
              className="glass-container" 
              style={{ 
                background: 'rgba(16, 185, 129, 0.1)', 
                borderColor: 'var(--success)', 
                padding: '12px 16px', 
                borderRadius: 'var(--radius-md)', 
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#86efac',
                fontSize: '0.9rem'
              }}
            >
              <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {(setupRequired || mode === 'register') && (
              <div className="form-group">
                <label htmlFor="username">{setupRequired ? 'Nombre de usuario administrador' : 'Nombre de usuario'}</label>
                <div style={{ position: 'relative' }}>
                  <User 
                    size={18} 
                    style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
                  />
                  <input
                    type="text"
                    id="username"
                    className="form-control"
                    placeholder={setupRequired ? 'ej. admin' : 'ej. Jose Luis'}
                    style={{ paddingLeft: '48px', width: '100%' }}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            {(setupRequired || mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div className="form-group">
                <label htmlFor="email">Correo Electrónico</label>
                <div style={{ position: 'relative' }}>
                  <Mail 
                    size={18} 
                    style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
                  />
                  <input
                    type="email"
                    id="email"
                    className="form-control"
                    placeholder="ejemplo@correo.com"
                    style={{ paddingLeft: '48px', width: '100%' }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            {!setupRequired && mode === 'reset' && (
              <div className="form-group">
                <label htmlFor="reset-token">Código de recuperación</label>
                <div style={{ position: 'relative' }}>
                  <KeyRound 
                    size={18} 
                    style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
                  />
                  <input
                    type="text"
                    id="reset-token"
                    className="form-control"
                    placeholder="Pega el código recibido por email"
                    style={{ paddingLeft: '48px', width: '100%', fontFamily: 'monospace' }}
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            {(setupRequired || mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div className="form-group" style={{ marginBottom: mode === 'login' && !setupRequired ? '12px' : '20px' }}>
                <label htmlFor="password">{mode === 'reset' ? 'Nueva Contraseña' : 'Contraseña'}</label>
                <div style={{ position: 'relative' }}>
                  <Lock 
                    size={18} 
                    style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
                  />
                  <input
                    type="password"
                    id="password"
                    className="form-control"
                    placeholder="••••••••"
                    style={{ paddingLeft: '48px', width: '100%' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={mode === 'reset' || mode === 'register' ? 8 : undefined}
                    required
                  />
                </div>
              </div>
            )}

            {!setupRequired && mode === 'login' && (
              <div style={{ textAlign: 'right', marginBottom: '20px' }}>
                <span
                  className="auth-toggle-link"
                  style={{ fontSize: '0.84rem', marginLeft: 0 }}
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                >
                  ¿Olvidaste tu contraseña?
                </span>
              </div>
            )}

            {!setupRequired && mode === 'reset' && (
              <div className="form-group" style={{ marginBottom: '24px' }}>
                <label htmlFor="confirm-password">Confirmar Nueva Contraseña</label>
                <div style={{ position: 'relative' }}>
                  <Lock 
                    size={18} 
                    style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
                  />
                  <input
                    type="password"
                    id="confirm-password"
                    className="form-control"
                    placeholder="••••••••"
                    style={{ paddingLeft: '48px', width: '100%' }}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
              </div>
            )}

            <button 
              type="submit" 
              className="btn-primary" 
              style={{ width: '100%', padding: '14px' }}
              disabled={loading}
            >
              {loading
                ? 'Procesando...'
                : setupRequired
                ? 'Crear Superusuario'
                : mode === 'login'
                ? 'Entrar'
                : mode === 'register'
                ? 'Registrarse'
                : mode === 'forgot'
                ? 'Enviar enlace y código'
                : 'Guardar nueva contraseña'}
            </button>
          </form>

          {!setupRequired && mode === 'forgot' && (
            <div style={{ textAlign: 'center', marginTop: '14px' }}>
              <span
                className="auth-toggle-link"
                style={{ fontSize: '0.85rem', marginLeft: 0 }}
                onClick={() => {
                  setMode('reset');
                  setError(null);
                }}
              >
                Ya tengo un código de recuperación →
              </span>
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div style={{ 
              marginTop: '16px', 
              fontSize: '0.8rem', 
              color: 'var(--text-muted)', 
              textAlign: 'center', 
              lineHeight: '1.4' 
            }}>
              Al registrarte o iniciar sesión, aceptas nuestra{' '}
              <span 
                style={{ 
                  color: 'var(--primary)', 
                  textDecoration: 'underline', 
                  cursor: 'pointer',
                  fontWeight: 500
                }}
                onClick={() => setIsPrivacyOpen(true)}
              >
                Política de Privacidad
              </span>.
            </div>
          )}

          {!setupRequired && (
            <div className="auth-toggle" style={{ marginTop: '20px' }}>
              {mode === 'login' ? (
                <>
                  ¿No tienes cuenta?
                  <span 
                    className="auth-toggle-link" 
                    onClick={() => {
                      setMode('register');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                  >
                    Regístrate aquí
                  </span>
                </>
              ) : mode === 'register' ? (
                <>
                  ¿Ya tienes cuenta?
                  <span 
                    className="auth-toggle-link" 
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                  >
                    Inicia sesión
                  </span>
                </>
              ) : (
                <span
                  className="auth-toggle-link"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 0 }}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                >
                  <ArrowLeft size={14} /> Volver a Iniciar Sesión
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <PrivacyPolicyModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
    </div>
  );
};
