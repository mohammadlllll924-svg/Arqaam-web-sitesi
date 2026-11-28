import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, BadgeCheck, Banknote, BarChart3, Check, ChevronLeft, CircleHelp, Clock3, Copy, Gauge, KeyRound, LayoutDashboard, LogIn, LogOut, Menu, PackageCheck, PanelTop, Plus, RefreshCw, ShieldCheck, ShoppingBag, Smartphone, Sparkles, Users, WalletCards, X } from 'lucide-react';

type User = { id: string; name: string; email: string; role: 'user' | 'admin'; balance: number; createdAt: string };
type Country = { code: string; name: string; flag: string; basePrice: number; price: number; availability: number };
type Order = { id: string; provider: string; service: string; country: string; phone?: string; otpCode?: string; status: string; price: number; expiresAt: string; createdAt: string; refundedAt?: string };
type Catalog = { currency: string; activeProvider: string; demoMode: boolean; countries: Country[]; providerOptions: { id: string; label: string; ready: boolean }[] };
type Payment = { id: string; amount: number; status: string; provider: string; createdAt: string };

type View = 'home' | 'dashboard' | 'admin' | 'payment-success' | 'payment-failure';

const tokenKey = 'otpmarket_token';

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(tokenKey);
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(path, { ...options, headers, credentials: 'include' });
  const text = await response.text();
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { error: text }; }
  if (!response.ok) throw new Error(body.error || 'تعذر إكمال العملية');
  return body as T;
}

function formatMoney(value: number, currency = 'TRY') { return new Intl.NumberFormat('ar-TR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value); }
function statusText(status: string) { return ({ pending: 'بانتظار الرسالة', code_received: 'وصل الكود', finished: 'مكتمل', cancelled: 'ملغى', expired: 'منتهي', failed: 'فشل' } as Record<string, string>)[status] || status; }
function statusTone(status: string) { return status === 'code_received' || status === 'finished' ? 'success' : status === 'pending' ? 'warning' : status === 'cancelled' || status === 'expired' || status === 'failed' ? 'danger' : 'neutral'; }

function App() {
  const pathView = (): View => window.location.pathname === '/admin' ? 'admin' : window.location.pathname === '/payment/success' ? 'payment-success' : window.location.pathname === '/payment/failure' ? 'payment-failure' : window.location.pathname === '/dashboard' ? 'dashboard' : 'home';
  const [view, setView] = useState<View>(pathView);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [wallet, setWallet] = useState(0);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [selectedCountry, setSelectedCountry] = useState('tr');
  const [service, setService] = useState('verification');
  const [busy, setBusy] = useState(false);
  const [topupAmount, setTopupAmount] = useState('100');
  const [adminData, setAdminData] = useState<any>(null);
  const [mobileNav, setMobileNav] = useState(false);

  const go = useCallback((next: View) => {
    const path = next === 'admin' ? '/admin' : next === 'dashboard' ? '/dashboard' : next === 'payment-success' ? '/payment/success' : next === 'payment-failure' ? '/payment/failure' : '/';
    window.history.pushState({}, '', path);
    setView(next);
    setMobileNav(false);
  }, []);

  const showNotice = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setNotice({ text, type });
    window.setTimeout(() => setNotice(null), 5000);
  }, []);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem(tokenKey);
    if (!token) return;
    try {
      const me = await api<{ user: User }>('/api/auth/me');
      setUser(me.user);
      const balance = await api<{ balance: number }>('/api/wallet');
      setWallet(balance.balance);
      const history = await api<{ orders: Order[] }>('/api/orders');
      setOrders(history.orders);
      const live = history.orders.find((item) => item.status === 'pending');
      if (live) setActiveOrder(live);
    } catch { localStorage.removeItem(tokenKey); }
  }, []);

  const loadCatalog = useCallback(async () => {
    try { setCatalog(await api<Catalog>('/api/catalog')); } catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر تحميل الكتالوج', 'error'); }
  }, [showNotice]);

  useEffect(() => {
    loadCatalog();
    loadUser();
    const onPop = () => setView(pathView());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [loadCatalog, loadUser]);

  const selected = useMemo(() => catalog?.countries.find((item) => item.code === selectedCountry), [catalog, selectedCountry]);

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'pending') return;
    const timer = window.setInterval(async () => {
      try {
        const result = await api<{ order: Order }>(`/api/orders/${activeOrder.id}`);
        setActiveOrder(result.order);
        setOrders((previous) => previous.map((item) => item.id === result.order.id ? result.order : item));
        if (result.order.status === 'code_received') {
          const balance = await api<{ balance: number }>('/api/wallet');
          setWallet(balance.balance);
          showNotice('وصل كود الرسالة. يمكنك نسخه الآن.', 'success');
        }
        if (['expired', 'cancelled', 'failed'].includes(result.order.status)) {
          const balance = await api<{ balance: number }>('/api/wallet');
          setWallet(balance.balance);
          showNotice('تمت إعادة قيمة الطلب إلى محفظتك.', 'info');
        }
      } catch { /* keep polling; provider outages are transient */ }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeOrder, showNotice]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setAuthBusy(true);
    try {
      const result = await api<{ token: string; user: User }>(authMode === 'login' ? '/api/auth/login' : '/api/auth/register', { method: 'POST', body: JSON.stringify(authForm) });
      localStorage.setItem(tokenKey, result.token);
      setUser(result.user);
      setAuthOpen(false);
      setAuthForm({ name: '', email: '', password: '' });
      const balance = await api<{ balance: number }>('/api/wallet');
      setWallet(balance.balance);
      showNotice(authMode === 'login' ? 'تم تسجيل الدخول.' : 'تم إنشاء حسابك بنجاح.', 'success');
      go('dashboard');
    } catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر تسجيل الدخول', 'error'); }
    finally { setAuthBusy(false); }
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    localStorage.removeItem(tokenKey); setUser(null); setWallet(0); setOrders([]); setActiveOrder(null); go('home');
  }

  async function createOrder(event: FormEvent) {
    event.preventDefault();
    if (!user) { setAuthMode('login'); setAuthOpen(true); return; }
    setBusy(true);
    try {
      const result = await api<{ order: Order; balance: number }>('/api/orders', { method: 'POST', body: JSON.stringify({ service, country: selectedCountry }) });
      setWallet(result.balance); setActiveOrder(result.order); setOrders((previous) => [result.order, ...previous]); showNotice('تم حجز الرقم. نراقب الرسالة تلقائياً.', 'success'); go('dashboard');
    } catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر حجز الرقم', 'error'); }
    finally { setBusy(false); }
  }

  async function cancelOrder() {
    if (!activeOrder) return;
    setBusy(true);
    try { const result = await api<{ order: Order; balance: number }>(`/api/orders/${activeOrder.id}/cancel`, { method: 'POST' }); setActiveOrder(result.order); setOrders((previous) => previous.map((item) => item.id === result.order.id ? result.order : item)); setWallet(result.balance); showNotice('أُلغي الطلب وأُعيد الرصيد.', 'success'); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر إلغاء الطلب', 'error'); }
    finally { setBusy(false); }
  }

  async function topUp(event: FormEvent) {
    event.preventDefault();
    if (!user) { setAuthOpen(true); return; }
    setBusy(true);
    try {
      const result = await api<any>('/api/payments/top-up', { method: 'POST', body: JSON.stringify({ amount: Number(topupAmount) }) });
      if (result.mode === 'demo') {
        setWallet(result.payment ? (await api<{ balance: number }>('/api/wallet')).balance : wallet);
        showNotice('تمت إضافة الرصيد في وضع العرض التجريبي.', 'success');
      } else if (result.mode === 'shopier') {
        const form = document.createElement('form'); form.method = 'POST'; form.action = result.form.action;
        Object.entries(result.form.fields as Record<string, string>).forEach(([key, value]) => { const input = document.createElement('input'); input.type = 'hidden'; input.name = key; input.value = value; form.appendChild(input); });
        document.body.appendChild(form); form.submit();
      }
    } catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر إنشاء طلب الدفع', 'error'); }
    finally { setBusy(false); }
  }

  async function openAdmin() {
    if (!user || user.role !== 'admin') { showNotice('هذه الصفحة متاحة للأدمن فقط.', 'error'); return; }
    setBusy(true);
    try {
      const [overview, settings, ordersResult, paymentsResult, usersResult] = await Promise.all([api('/api/admin/overview'), api('/api/admin/settings'), api('/api/admin/orders'), api('/api/admin/payments'), api('/api/admin/users')]);
      setAdminData({ ...overview as any, ...(settings as any), orders: (ordersResult as any).orders, payments: (paymentsResult as any).payments, users: (usersResult as any).users }); go('admin');
    } catch (error) { showNotice(error instanceof Error ? error.message : 'تعذر تحميل لوحة الإدارة', 'error'); }
    finally { setBusy(false); }
  }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('home')} aria-label="العودة للرئيسية"><span className="brand-mark"><Activity size={18} /></span><span><strong>سِمّاك</strong><small>SMS operations</small></span></button>
      <nav className={`main-nav ${mobileNav ? 'open' : ''}`}>
        <button className={view === 'home' ? 'active' : ''} onClick={() => go('home')}><PanelTop size={16} /> الرئيسية</button>
        {user && <button className={view === 'dashboard' ? 'active' : ''} onClick={() => go('dashboard')}><LayoutDashboard size={16} /> لوحة المستخدم</button>}
        {user?.role === 'admin' && <button className={view === 'admin' ? 'active' : ''} onClick={openAdmin}><Gauge size={16} /> الإدارة</button>}
      </nav>
      <div className="top-actions">
        {user ? <><div className="mini-balance"><WalletCards size={16} /><span>{formatMoney(wallet, catalog?.currency)}</span></div><button className="avatar" onClick={() => go('dashboard')}>{user.name.slice(0, 1)}</button><button className="icon-button mobile-only" onClick={() => setMobileNav((value) => !value)}><Menu size={20} /></button></> : <button className="button button-small button-primary" onClick={() => { setAuthMode('login'); setAuthOpen(true); }}><LogIn size={16} /> دخول</button>}
      </div>
    </header>

    {notice && <div className={`toast toast-${notice.type}`}><span>{notice.text}</span><button onClick={() => setNotice(null)}><X size={15} /></button></div>}

    {view === 'home' && <Home user={user} catalog={catalog} selectedCountry={selectedCountry} setSelectedCountry={setSelectedCountry} service={service} setService={setService} selected={selected} busy={busy} onOrder={createOrder} onOpenAuth={() => setAuthOpen(true)} go={go} />}
    {view === 'dashboard' && <Dashboard user={user} catalog={catalog} wallet={wallet} orders={orders} activeOrder={activeOrder} topupAmount={topupAmount} setTopupAmount={setTopupAmount} busy={busy} onTopUp={topUp} onCancel={cancelOrder} onCopy={(value: string) => { navigator.clipboard?.writeText(value); showNotice('تم نسخ القيمة.', 'success'); }} onLogout={logout} onRefresh={loadUser} />}
    {view === 'admin' && <AdminPanel data={adminData} busy={busy} onRefresh={openAdmin} onNotice={showNotice} />}
    {view === 'payment-success' && <PaymentPage success />}
    {view === 'payment-failure' && <PaymentPage success={false} />}

    <footer className="footer"><span>سِمّاك · منصة اختبار SMS للاستخدام المصرح به</span><span className="footer-dot"></span><span>الدفع الحقيقي لا يتم إلا بعد تهيئة Shopier</span></footer>

    {authOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) setAuthOpen(false); }}><div className="auth-card"><button className="modal-close" onClick={() => setAuthOpen(false)}><X size={18} /></button><div className="auth-icon"><ShieldCheck size={22} /></div><p className="eyebrow">مساحة آمنة</p><h2>{authMode === 'login' ? 'أهلاً بعودتك' : 'ابدأ بمحفظة اختبار'}</h2><p className="muted">{authMode === 'login' ? 'سجّل الدخول لمتابعة طلباتك ورصيدك.' : 'أنشئ حساباً لتجربة الحجز في وضع Sandbox.'}</p><form onSubmit={submitAuth} className="stack-form">{authMode === 'register' && <label>الاسم<input required value={authForm.name} onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })} placeholder="اسمك" /></label>}<label>البريد الإلكتروني<input required type="email" value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com" /></label><label>كلمة المرور<input required minLength={8} type="password" value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} placeholder="8 أحرف على الأقل" /></label><button className="button button-primary button-wide" disabled={authBusy}>{authBusy ? <RefreshCw className="spin" size={17} /> : authMode === 'login' ? <LogIn size={17} /> : <Plus size={17} />}{authMode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب'}</button></form><button className="text-button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>{authMode === 'login' ? 'ليس لديك حساب؟ أنشئ واحداً' : 'لديك حساب بالفعل؟ سجّل الدخول'}</button></div></div>}
  </div>;
}

function Home({ user, catalog, selectedCountry, setSelectedCountry, service, setService, selected, busy, onOrder, onOpenAuth, go }: any) {
  return <main className="page page-home"><section className="hero-section"><div className="hero-copy"><div className="eyebrow"><span className="live-dot"></span> الخدمة تعمل الآن · Mock جاهز للمعاينة</div><h1>أرقام استقبال SMS<br /><em>أسرع، أوضح،</em> وأذكى.</h1><p className="hero-text">واجهة عربية قوية لحجز رقم اختبار، متابعة وصول الرسالة، وإدارة الرصيد من شاشة واحدة. صُممت للتجارب المصرح بها وتكاملاتك الداخلية.</p><div className="hero-actions"><button className="button button-primary" onClick={() => document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' })}><Sparkles size={17} /> ابدأ بحجز تجريبي <ChevronLeft size={16} /></button><button className="button button-ghost" onClick={() => user ? go('dashboard') : onOpenAuth()}><LayoutDashboard size={17} /> {user ? 'لوحتي' : 'افتح حسابك'}</button></div><div className="hero-footnote"><ShieldCheck size={15} /> مفاتيح المزودين لا تصل إلى المتصفح أبداً</div></div><div className="hero-console"><div className="console-head"><span className="console-title"><span className="status-orb"></span> مركز العمليات</span><span className="console-time">LIVE / 03:42:18</span></div><div className="signal-grid"><div><span>التوفر</span><strong>94.8%</strong><small className="positive">+3.2% هذا الأسبوع</small></div><div><span>متوسط الوصول</span><strong>00:14</strong><small>آخر 24 ساعة</small></div></div><div className="waveform"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div><div className="console-log"><div><span className="log-dot mint"></span><span>قناة Mock</span><strong>متاحة</strong></div><div><span className="log-dot purple"></span><span>الرسائل</span><strong>تصل آلياً</strong></div><div><span className="log-dot amber"></span><span>الاسترداد</span><strong>مفعل</strong></div></div></div></section><section className="booking-section" id="booking"><div className="section-heading"><div><p className="eyebrow">01 / حجز سريع</p><h2>اختر مسار الاختبار</h2></div><div className="section-note"><CircleHelp size={15} /> الأسعار تشمل هامش التشغيل</div></div><div className="booking-layout"><form className="booking-card" onSubmit={onOrder}><div className="booking-card-head"><div><span className="number-badge">01</span><h3>بيانات الحجز</h3></div><span className="secure-chip"><ShieldCheck size={14} /> آمن</span></div><label>الخدمة المسموحة<input value={service} onChange={(event) => setService(event.target.value)} placeholder="verification" pattern="[A-Za-z0-9_-]+" /><small>استخدم خدمة مفعلة في إعدادات الامتثال.</small></label><label>الدولة<select value={selectedCountry} onChange={(event) => setSelectedCountry(event.target.value)}>{catalog?.countries.map((country: Country) => <option key={country.code} value={country.code}>{country.flag} · {country.name}</option>)}</select></label><div className="price-preview"><div><span>السعر النهائي</span><strong>{selected ? formatMoney(selected.price, catalog?.currency) : '—'}</strong></div><div className="availability"><span className="live-dot"></span>{selected?.availability || 0}% توفر</div></div><button className="button button-primary button-wide" disabled={busy || !catalog}>{busy ? <RefreshCw className="spin" size={17} /> : <PackageCheck size={17} />} {user ? 'احجز الرقم الآن' : 'سجّل الدخول للحجز'}</button></form><div className="booking-aside"><div className="aside-card"><div className="icon-tile mint"><Smartphone size={19} /></div><div><strong>رقم واحد، حالة واحدة</strong><p>سترى الرقم أولاً ثم يتحول الطلب تلقائياً إلى «وصل الكود» عند وصول الرسالة.</p></div></div><div className="aside-card"><div className="icon-tile purple"><RefreshCw size={19} /></div><div><strong>Polling بدون تحديث</strong><p>التطبيق يراقب الطلب كل بضع ثوانٍ ويعرض التحديث دون إعادة تحميل الصفحة.</p></div></div><div className="aside-card"><div className="icon-tile amber"><ArrowDownLeft size={19} /></div><div><strong>استرداد تلقائي</strong><p>ينتهي الحجز بعد المهلة المحددة، ويعود المبلغ للمحفظة مرة واحدة فقط.</p></div></div></div></div></section><section className="trust-strip"><div><BadgeCheck size={18} /><span><strong>PostgreSQL ready</strong><small>يدعم Render وبيئة إنتاج حقيقية</small></span></div><div><KeyRound size={18} /><span><strong>Secrets only</strong><small>المفاتيح في البيئة، لا في الواجهة</small></span></div><div><Banknote size={18} /><span><strong>Shopier flow</strong><small>توقيع وIdempotency للدفعات</small></span></div></section></main>;
}

function Dashboard({ user, catalog, wallet, orders, activeOrder, topupAmount, setTopupAmount, busy, onTopUp, onCancel, onCopy, onLogout, onRefresh }: any) {
  return <main className="page page-dashboard"><div className="dashboard-header"><div><p className="eyebrow">مساحة المستخدم</p><h1>صباح الخير، {user?.name?.split(' ')[0] || 'صديقنا'}.</h1><p className="muted">كل ما تحتاجه لمتابعة الرصيد والطلبات في مكان واحد.</p></div><div className="header-actions"><button className="button button-ghost" onClick={onRefresh}><RefreshCw size={16} /> تحديث</button><button className="button button-ghost danger-button" onClick={onLogout}><LogOut size={16} /> خروج</button></div></div><section className="dashboard-grid"><div className="balance-card"><div className="balance-top"><span>الرصيد المتاح</span><WalletCards size={18} /></div><strong>{formatMoney(wallet, catalog?.currency)}</strong><small>جاهز للحجز التالي</small><div className="balance-bar"><span style={{ width: `${Math.min(100, Math.max(12, wallet / 5))}%` }}></span></div></div><div className="stat-card"><span className="stat-icon mint"><ShoppingBag size={18} /></span><span>إجمالي الطلبات<strong>{orders.length}</strong></span><small>آخر 30 طلباً</small></div><div className="stat-card"><span className="stat-icon purple"><Activity size={18} /></span><span>الطلبات النشطة<strong>{orders.filter((item: Order) => item.status === 'pending').length}</strong></span><small>تتحدث تلقائياً</small></div><div className="stat-card"><span className="stat-icon amber"><ShieldCheck size={18} /></span><span>وضع الحساب<strong>Sandbox</strong></span><small>استخدام مصرح به فقط</small></div></section><section className="dashboard-main"><div className="main-column"><div className="panel active-order-panel"><div className="panel-heading"><div><p className="eyebrow">المتابعة الحية</p><h2>الطلب الحالي</h2></div><span className={`status-pill ${statusTone(activeOrder?.status || 'neutral')}`}><span></span>{activeOrder ? statusText(activeOrder.status) : 'لا يوجد طلب'}</span></div>{activeOrder ? <div className="active-order-content"><div className="order-identity"><div className="phone-orb"><Smartphone size={24} /></div><div><span className="muted">الرقم المحجوز</span><strong className="mono">{activeOrder.phone || 'يتم تجهيز الرقم'}</strong></div><button className="icon-button" onClick={() => activeOrder.phone && onCopy(activeOrder.phone)}><Copy size={16} /></button></div><div className="otp-box"><span>كود الرسالة</span>{activeOrder.otpCode ? <strong className="otp-code">{activeOrder.otpCode}</strong> : <div className="waiting-code"><span className="loader-dots"><i></i><i></i><i></i></span><span>ننتظر وصول الرسالة…</span></div>}{activeOrder.otpCode && <button className="button button-small button-ghost" onClick={() => onCopy(activeOrder.otpCode)}><Copy size={15} /> نسخ الكود</button>}</div><div className="order-meta"><span><Clock3 size={14} /> المهلة {new Date(activeOrder.expiresAt).toLocaleTimeString('ar-TR', { hour: '2-digit', minute: '2-digit' })}</span><span><KeyRound size={14} /> {activeOrder.provider}</span><span><Banknote size={14} /> {formatMoney(activeOrder.price, catalog?.currency)}</span></div>{activeOrder.status === 'pending' && <button className="button button-danger-outline" onClick={onCancel} disabled={busy}><X size={15} /> إلغاء واسترداد الرصيد</button>}</div> : <div className="empty-state"><div className="empty-icon"><PackageCheck size={22} /></div><strong>لا يوجد طلب نشط</strong><p>ارجع إلى الصفحة الرئيسية وابدأ حجزاً تجريبياً.</p></div>}</div><div className="panel history-panel"><div className="panel-heading"><div><p className="eyebrow">السجل</p><h2>آخر الطلبات</h2></div><span className="panel-count">{orders.length}</span></div>{orders.length ? <div className="orders-list">{orders.slice(0, 8).map((order: Order) => <div className="order-row" key={order.id}><div className="row-icon"><Smartphone size={16} /></div><div className="row-main"><strong>{order.phone || 'رقم غير متاح'}</strong><span>{order.country.toUpperCase()} · {new Date(order.createdAt).toLocaleDateString('ar-TR')}</span></div><span className={`status-pill compact ${statusTone(order.status)}`}><span></span>{statusText(order.status)}</span><strong className="row-price">{formatMoney(order.price, catalog?.currency)}</strong></div>)}</div> : <p className="muted empty-copy">لم تُنشئ أي طلب بعد.</p>}</div></div><aside className="side-column"><div className="panel topup-panel"><div className="panel-heading"><div><p className="eyebrow">المحفظة</p><h2>شحن الرصيد</h2></div><Banknote size={19} /></div><p className="muted">في العرض التجريبي يضاف الرصيد مباشرة. في الإنتاج ينتقل النموذج إلى Shopier الحقيقي.</p><form onSubmit={onTopUp} className="topup-form"><label>المبلغ بالليرة التركية<div className="money-input"><input type="number" min="10" max="5000" step="1" value={topupAmount} onChange={(event) => setTopupAmount(event.target.value)} /><span>TRY</span></div></label><div className="quick-amounts">{[50, 100, 250].map((amount) => <button type="button" key={amount} onClick={() => setTopupAmount(String(amount))}>{amount} ₺</button>)}</div><button className="button button-primary button-wide" disabled={busy}><ArrowUpRight size={17} /> المتابعة إلى الدفع</button></form></div><div className="panel help-panel"><div className="help-icon"><CircleHelp size={20} /></div><strong>تحتاج مساعدة؟</strong><p>تحقق من أن المزود مفعّل وأن الخدمة ضمن قائمة الامتثال قبل استخدام الإنتاج.</p><a href="mailto:support@example.com">تواصل مع الدعم <ChevronLeft size={14} /></a></div></aside></section></main>;
}

function AdminPanel({ data, busy, onRefresh, onNotice }: any) {
  const [settings, setSettings] = useState(data?.settings || {});
  useEffect(() => setSettings(data?.settings || {}), [data]);
  async function saveSettings() { try { const result = await api<any>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(settings) }); setSettings(result.settings); onNotice('تم حفظ إعدادات التشغيل.', 'success'); onRefresh(); } catch (error) { onNotice(error instanceof Error ? error.message : 'تعذر حفظ الإعدادات', 'error'); } }
  if (!data) return <main className="page"><div className="loading-state"><RefreshCw className="spin" size={22} /> تحميل لوحة الإدارة…</div></main>;
  return <main className="page page-admin"><div className="dashboard-header"><div><p className="eyebrow">مساحة الإدارة</p><h1>لوحة التشغيل</h1><p className="muted">راقب المزود، الطلبات، المدفوعات، وأرصدة المستخدمين.</p></div><button className="button button-ghost" onClick={onRefresh} disabled={busy}><RefreshCw size={16} /> تحديث البيانات</button></div><section className="admin-stats">{[['المستخدمون', data.stats.users, Users, 'mint'], ['الطلبات', data.stats.orders, ShoppingBag, 'purple'], ['النشطة', data.stats.activeOrders, Activity, 'amber'], ['حجم المدفوعات', formatMoney(data.stats.volume, 'TRY'), Banknote, 'blue']].map(([label, value, Icon, tone]: any) => <div className="admin-stat" key={label}><span className={`stat-icon ${tone}`}><Icon size={18} /></span><span>{label}<strong>{value}</strong></span></div>)}</section><section className="admin-layout"><div className="panel settings-panel"><div className="panel-heading"><div><p className="eyebrow">التحكم</p><h2>إعدادات الخدمة</h2></div><Gauge size={19} /></div><label>المزود النشط<select value={settings.activeProvider || 'mock'} onChange={(event) => setSettings({ ...settings, activeProvider: event.target.value })}>{data.providers.map((provider: any) => <option key={provider.id} value={provider.id}>{provider.label} {provider.ready ? '· جاهز' : '· يحتاج مفتاح'}</option>)}</select></label><label>هامش الربح %<input type="number" min="0" max="300" value={settings.markupPercent || 0} onChange={(event) => setSettings({ ...settings, markupPercent: Number(event.target.value) })} /></label><label>مهلة الطلب بالدقائق<input type="number" min="1" max="120" value={settings.orderTimeoutMinutes || 10} onChange={(event) => setSettings({ ...settings, orderTimeoutMinutes: Number(event.target.value) })} /></label><label className="toggle-line"><input type="checkbox" checked={Boolean(settings.demoMode)} onChange={(event) => setSettings({ ...settings, demoMode: event.target.checked })} /><span>تفعيل وضع Demo/Sandbox</span></label><button className="button button-primary button-wide" onClick={saveSettings}><Check size={17} /> حفظ الإعدادات</button><div className="provider-list">{data.providers.map((provider: any) => <div key={provider.id}><span className={`provider-dot ${provider.ready ? 'ready' : ''}`}></span><span>{provider.label}</span><small>{provider.ready ? 'متاح' : 'غير مهيأ'}</small></div>)}</div></div><div className="panel admin-table-panel"><div className="panel-heading"><div><p className="eyebrow">المراقبة</p><h2>آخر الطلبات</h2></div><span className="panel-count">{data.orders.length}</span></div><div className="admin-table">{data.orders.slice(0, 10).map((order: Order) => <div className="admin-row" key={order.id}><div><strong>{order.phone || '—'}</strong><span>{order.provider} · {order.country.toUpperCase()}</span></div><span className={`status-pill compact ${statusTone(order.status)}`}><span></span>{statusText(order.status)}</span><strong>{formatMoney(order.price, 'TRY')}</strong></div>)}</div><div className="panel-heading payments-heading"><div><p className="eyebrow">Shopier</p><h2>آخر المدفوعات</h2></div></div><div className="admin-table">{data.payments.slice(0, 6).map((payment: Payment) => <div className="admin-row" key={payment.id}><div><strong>{formatMoney(payment.amount, 'TRY')}</strong><span>{payment.provider}</span></div><span className={`status-pill compact ${payment.status === 'paid' ? 'success' : 'warning'}`}><span></span>{payment.status === 'paid' ? 'مدفوع' : 'معلق'}</span><span className="muted">{new Date(payment.createdAt).toLocaleDateString('ar-TR')}</span></div>)}</div></div></section></main>;
}

function PaymentPage({ success }: { success: boolean }) { return <main className="page centered-page"><div className={`result-card ${success ? 'result-success' : 'result-failure'}`}><div className="result-icon">{success ? <Check size={30} /> : <X size={30} />}</div><p className="eyebrow">Shopier</p><h1>{success ? 'تم تأكيد الدفع' : 'لم يكتمل الدفع'}</h1><p>{success ? 'تم تحديث محفظتك ويمكنك العودة للوحة المستخدم لبدء طلب جديد.' : 'لم تتم إضافة الرصيد. يمكنك المحاولة مرة أخرى من لوحة المستخدم.'}</p><a className="button button-primary" href="/dashboard">العودة إلى المحفظة</a></div></main>; }

export default App;
