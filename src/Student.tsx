import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from './supabase';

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
const inp: any = {
  width: '100%',
  padding: 12,
  margin: '6px 0',
  fontSize: 16,
  boxSizing: 'border-box',
};
const card: any = {
  border: '1px solid #ddd',
  borderRadius: 8,
  padding: 12,
  margin: '12px 0',
  textAlign: 'right',
};
const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const msgs: Record<string, string> = {
  success: '✅ تم تسجيل حضورك بنجاح',
  invalid_or_expired: '❌ الرمز منتهي أو غير صحيح، امسحي الرمز الحالي',
  lecture_closed: '❌ المحاضرة مغلقة أو خارج وقتها',
  not_enrolled: '❌ أنت غير مسجل في هذه المادة',
  already_checked_in: 'ℹ️ حضورك مسجل مسبقاً',
  not_signed_in: '❌ سجل الدخول أولاً',
};
const hm = (t: string) => (t ? t.slice(0, 5) : '');

export default function Student({ userId }: { userId: string }) {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [sched, setSched] = useState<any[]>([]);
  const [myCourses, setMyCourses] = useState<any[]>([]);
  const [manualToken, setManualToken] = useState('');
  const [loadMsg, setLoadMsg] = useState('');
  const qr = useRef<any>(null);

  const loadAll = useCallback(async () => {
    setLoadMsg('جاري تحميل موادك وجدولك...');

    const enrollments = await supabase
      .from('enrollments')
      .select('course_id,courses(id,code,name_ar)')
      .eq('student_id', userId);

    if (enrollments.error) {
      setLoadMsg('تعذر تحميل موادك: ' + enrollments.error.message);
      setMyCourses([]);
      setSched([]);
    } else {
      const courses = (enrollments.data || [])
        .map((row: any) => row.courses)
        .filter(Boolean);
      setMyCourses(courses);

      const courseIds = courses.map((course: any) => course.id);
      if (courseIds.length === 0) {
        setSched([]);
        setLoadMsg('');
      } else {
        const schedule = await supabase
          .from('schedule')
          .select('id,course_id,day_of_week,start_time,end_time,courses(code,name_ar)')
          .in('course_id', courseIds)
          .order('day_of_week')
          .order('start_time');
        if (schedule.error) {
          setLoadMsg('تعذر تحميل الجدول: ' + schedule.error.message);
          setSched([]);
        } else {
          setSched(schedule.data || []);
          setLoadMsg('');
        }
      }
    }

    const attendance = await supabase
      .from('attendance')
      .select('id,status,checked_in_at,lectures(courses(code,name_ar))')
      .eq('student_id', userId)
      .order('checked_in_at', { ascending: false })
      .limit(20);
    setRows(attendance.data || []);
  }, [userId]);

  useEffect(() => {
    loadAll();
    return () => {
      if (qr.current && qr.current.isScanning) qr.current.stop().catch(() => {});
    };
  }, [loadAll]);

  async function checkIn(text: string) {
    const token = text.trim();
    if (!token) {
      setResult('❌ أدخلي رمز الحضور أولاً');
      return;
    }
    setResult('جاري التحقق...');
    const { data, error } = await supabase.rpc('check_in', { p_token: token });
    if (error) setResult('❌ خطأ: ' + error.message);
    else setResult(msgs[data] || String(data));
    setManualToken('');
    loadAll();
  }

  async function onScan(text: string) {
    if (qr.current) {
      try {
        await qr.current.stop();
      } catch (e) {}
    }
    setScanning(false);
    await checkIn(text);
  }

  async function start() {
    setResult('');
    setScanning(true);
    setTimeout(async () => {
      try {
        qr.current = new Html5Qrcode('reader');
        try {
          await qr.current.start(
            { facingMode: 'environment' },
            { fps: 15, qrbox: (w: number, h: number) => { const side = Math.floor(Math.min(w, h) * 0.9); return { width: side, height: side }; }, aspectRatio: 1.0, disableFlip: false, videoConstraints: { width: { ideal: 1920 }, height: { ideal: 1080 } }, experimentalFeatures: { useBarCodeDetectorIfSupported: true } },
            onScan,
            () => {},
          );
        } catch (e1) {
          await qr.current.start(
            { facingMode: 'user' },
            { fps: 15, qrbox: (w: number, h: number) => { const side = Math.floor(Math.min(w, h) * 0.9); return { width: side, height: side }; }, aspectRatio: 1.0, disableFlip: false, videoConstraints: { width: { ideal: 1920 }, height: { ideal: 1080 } }, experimentalFeatures: { useBarCodeDetectorIfSupported: true } },
            onScan,
            () => {},
          );
        }
      } catch (e: any) {
        setScanning(false);
        setResult('تعذر تشغيل الكاميرا: ' + (e && e.message ? e.message : e));
      }
    }, 100);
  }

  async function stop() {
    if (qr.current) {
      try {
        await qr.current.stop();
      } catch (e) {}
    }
    setScanning(false);
  }

  return (
    <div style={{ marginTop: 20 }}>
      <h3>موقع الطالب</h3>
      <p>{loadMsg}</p>

      <div style={card}>
        <h3>موادي المسجلة</h3>
        {myCourses.length === 0 && (
          <p>لا توجد مواد مسجلة في حسابك بعد. اطلبي من الإدارة تسجيلك في المواد من لوحة الإدارة.</p>
        )}
        {myCourses.map((course) => (
          <p key={course.id}>
            {course.code} - {course.name_ar}
          </p>
        ))}
        <button style={btn} onClick={loadAll}>
          تحديث موادي وجدولي
        </button>
      </div>

      <h3>تسجيل الحضور</h3>
      {!scanning && (
        <button style={btn} onClick={start}>
          مسح رمز QR
        </button>
      )}
      {scanning && (
        <button style={btn} onClick={stop}>
          إلغاء
        </button>
      )}
      <div id="reader" style={{ width: '100%', minHeight: scanning ? 300 : 0 }}></div>
      <label style={{ display: 'block', margin: '6px 0' }}>
        أو اختاري صورة رمز QR من المعرض
        <input
          type="file"
          accept="image/*"
          style={{ display: 'block', marginTop: 6 }}
          onChange={async (e) => {
            const f = e.target.files && e.target.files[0];
            if (!f) return;
            try {
              const scanner = new Html5Qrcode('reader-file');
              const text = await scanner.scanFile(f, false);
              await checkIn(text);
            } catch (err: any) {
              setResult('تعذر قراءة الرمز من الصورة: ' + (err && err.message ? err.message : err));
            }
          }}
        />
      </label>
      <div id="reader-file" style={{ display: 'none' }}></div>
      <input
        style={inp}
        placeholder="أو الصقي رمز الحضور هنا إذا تعذرت الكاميرا"
        value={manualToken}
        onChange={(e) => setManualToken(e.target.value)}
        dir="ltr"
      />
      <button style={btn} onClick={() => checkIn(manualToken)}>
        تسجيل الحضور بالرمز
      </button>
      <h3>{result}</h3>

      <div style={card}>
        <h3>جدول محاضراتي</h3>
        {sched.length === 0 && <p>لا يوجد جدول لموادك بعد</p>}
        {sched.map((s) => (
          <p key={s.id}>
            {days[s.day_of_week]}: {s.courses ? s.courses.code + ' - ' + s.courses.name_ar : ''} (
            {hm(s.start_time)} - {hm(s.end_time)})
          </p>
        ))}
      </div>

      <div style={card}>
        <h3>سجل حضوري</h3>
        {rows.length === 0 && <p>لا يوجد سجل بعد</p>}
        {rows.map((r) => (
          <p key={r.id}>
            {r.lectures && r.lectures.courses ? r.lectures.courses.code + ' - ' : ''}
            {r.status === 'late' ? 'متأخر' : 'حاضر'} -{' '}
            {new Date(r.checked_in_at).toLocaleString('ar')}
          </p>
        ))}
      </div>
    </div>
  );
}
