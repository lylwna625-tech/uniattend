import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import Lecturer from './Lecturer';
import Student from './Student';
import Admin from './Admin';
import Reports from './Reports';
import Landing from './Landing';
import Stats from './Stats';

const names: Record<string, string> = {
  admin: 'مدير',
  lecturer: 'محاضر',
  student: 'طالب',
};

type Profile = { role: string; full_name: string };

function App() {
  const [session, setSession] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileState, setProfileState] = useState<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle');
  const [profileError, setProfileError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!session) {
      setProfile(null);
      setProfileState('idle');
      setProfileError('');
      return;
    }
    setProfileState('loading');
    setProfileError('');
    const { data, error } = await supabase
      .from('profiles')
      .select('role,full_name')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error) {
      setProfile(null);
      setProfileState('error');
      setProfileError(error.message);
      return;
    }
    if (!data) {
      setProfile(null);
      setProfileState('missing');
      return;
    }
    setProfile(data as Profile);
    setProfileState('ready');
  }, [session]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function login() {
    setMsg('جاري الدخول...');
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setMsg(error ? 'تعذر الدخول: ' + error.message : '');
  }

  const box: any = {
    maxWidth: 420,
    margin: '40px auto',
    padding: 20,
    fontFamily: 'sans-serif',
    textAlign: 'center',
  };
  const inp: any = {
    width: '100%',
    padding: 12,
    margin: '6px 0',
    fontSize: 16,
    boxSizing: 'border-box',
  };
  const btn: any = {
    width: '100%',
    padding: 12,
    margin: '6px 0',
    fontSize: 16,
    background: '#1d4ed8',
    color: '#fff',
    border: 0,
    borderRadius: 8,
  };
  const warn: any = {
    background: '#fef3c7',
    border: '1px solid #f59e0b',
    borderRadius: 12,
    padding: 14,
    margin: '14px 0',
    textAlign: 'right',
    lineHeight: 1.8,
  };

  if (!authReady) {
    return (
      <div style={box}>
        <h1>UniAttend</h1>
        <p>جاري التحميل...</p>
      </div>
    );
  }

  if (!session && !show) {
    return (
      <div style={box}>
        <Landing onLogin={() => setShow(true)} />
      </div>
    );
  }

  if (!session) {
    return (
      <div style={box}>
        <h1>UniAttend</h1>
        <p>حضورك الجامعي بضغطة واحدة</p>
        <input
          style={inp}
          placeholder="البريد الإلكتروني"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          dir="ltr"
          autoComplete="email"
        />
        <input
          style={inp}
          type="password"
          placeholder="كلمة السر"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          dir="ltr"
          autoComplete="current-password"
          onKeyDown={(e) => {
            if (e.key === 'Enter') login();
          }}
        />
        <button style={btn} onClick={login}>
          دخول
        </button>
        <p>{msg}</p>
        <button style={btn} onClick={() => setShow(false)}>
          العودة للصفحة التعريفية
        </button>
      </div>
    );
  }

  const role = profile?.role || '';

  return (
    <div style={box}>
      <h1>UniAttend</h1>
      <p>أهلاً {profile?.full_name || ''}</p>
      <p>
        نوع الحساب:{' '}
        {profileState === 'loading'
          ? 'جاري التحميل...'
          : profile
            ? names[role] || role
            : 'غير مكتمل'}
      </p>

      {profileState === 'missing' && (
        <div style={warn}>
          <b>حسابك موجود لكن بياناته غير مكتملة.</b>
          <br />
          لم نجد اسمك ونوع حسابك في جدول profiles، لذلك لا تظهر لوحة المدير أو المحاضر أو الطالب.
          اطلبي من إدارة النظام إضافة حسابك في profiles بنفس معرف المستخدم، أو نفّذي ملف
          supabase/fix-profile.sql من لوحة Supabase.
          <button style={btn} onClick={loadProfile}>
            إعادة المحاولة
          </button>
        </div>
      )}

      {profileState === 'error' && (
        <div style={warn}>
          <b>تعذر تحميل بيانات الحساب.</b>
          <br />
          {profileError}
          <button style={btn} onClick={loadProfile}>
            إعادة المحاولة
          </button>
        </div>
      )}

      {profileState === 'ready' && role === 'admin' && <Stats />}
      {profileState === 'ready' && role === 'lecturer' && <Lecturer userId={session.user.id} />}
      {profileState === 'ready' && role === 'student' && <Student userId={session.user.id} />}
      {profileState === 'ready' && (role === 'admin' || role === 'lecturer') && (
        <Reports role={role} userId={session.user.id} />
      )}
      {profileState === 'ready' && role === 'admin' && <Admin />}

      <button style={btn} onClick={() => supabase.auth.signOut()}>
        تسجيل الخروج
      </button>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
