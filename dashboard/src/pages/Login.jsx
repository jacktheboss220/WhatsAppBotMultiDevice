import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { login } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { reconnectWs } from '../hooks/wsClient.js';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme.jsx';
import { Btn, ErrorBox, Field, Input, Spinner } from '../components/ui.jsx';

export default function Login() {
  const { theme, toggle } = useTheme();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { auth, setAuth, googleAuthEnabled } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  // Pick up error from Google OAuth redirect query param
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const err = params.get('error');
    if (err === 'not_allowed') setError('Google account not authorised as admin.');
    else if (err === 'google_failed') setError('Google sign-in failed. Try again.');
  }, [location.search]);

  // Already logged in
  if (auth === true) {
    navigate(from, { replace: true });
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(password);
      setAuth(true);
      reconnectWs();
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Incorrect password.');
      setLoading(false);
    }
  }

  return (
    <div className='relative flex min-h-screen items-center justify-center p-6'>
      <button
        onClick={toggle}
        aria-label='Toggle theme'
        className='absolute right-4 top-4 rounded-md p-2 text-soft transition-colors hover:bg-s2 hover:text-ink'
      >
        {theme === 'dark' ? <Sun className='size-4' /> : <Moon className='size-4' />}
      </button>
      <div className='w-full max-w-[360px] rounded-lg border border-line bg-s1 p-8'>
        <div className='mb-6 flex items-center gap-3.5 border-b border-line pb-6'>
          <img
            src='/eva.jpg'
            alt='Eva'
            className='size-14 shrink-0 rounded-full border border-line-hi object-cover'
          />
          <div>
            <h1 className='text-2xl font-semibold leading-none'>
              Eva
            </h1>
            <p className='mt-1.5 text-xs text-muted'>Admin sign in</p>
          </div>
        </div>

        {error && <ErrorBox className='mb-3.5'>{error}</ErrorBox>}

        <form onSubmit={handleSubmit} className='flex flex-col gap-3.5'>
          <Field label='Password'>
            <div className='relative'>
              <Input
                type={show ? 'text' : 'password'}
                className='pr-10'
                placeholder='Admin password'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
              <button
                type='button'
                onClick={() => setShow(!show)}
                aria-label={show ? 'Hide password' : 'Show password'}
                className='absolute right-1.5 top-1.5 rounded-md p-1 text-muted hover:text-ink'
              >
                {show ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
              </button>
            </div>
          </Field>
          <Btn type='submit' disabled={loading} className='py-[11px]'>
            {loading ? (
              <>
                <Spinner size='size-4' /> Signing in…
              </>
            ) : (
              'Sign in'
            )}
          </Btn>
        </form>

        {googleAuthEnabled && (
          <>
            <div className='flex items-center gap-2.5 mt-4 mb-3'>
              <hr className='flex-1 border-t border-line' />
              <span className='text-muted text-xs'>or</span>
              <hr className='flex-1 border-t border-line' />
            </div>

            <a
              href='/auth/google'
              className='flex items-center justify-center gap-2 py-[11px] border border-line rounded-lg text-[0.83rem] font-semibold hover:bg-s2 transition-colors'
            >
              <svg width='18' height='18' viewBox='0 0 48 48'>
                <path
                  fill='#EA4335'
                  d='M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'
                />
                <path
                  fill='#4285F4'
                  d='M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'
                />
                <path
                  fill='#FBBC05'
                  d='M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'
                />
                <path
                  fill='#34A853'
                  d='M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'
                />
                <path fill='none' d='M0 0h48v48H0z' />
              </svg>
              Sign in with Google
            </a>
          </>
        )}
      </div>
    </div>
  );
}
