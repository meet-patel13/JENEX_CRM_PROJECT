import React, { useEffect, useState } from 'react';
import { Routes, Route, NavLink, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Globe2,
  LayoutDashboard,
  Users,
  Briefcase,
  MessageSquare,
  Clock,
  Phone,
  FlaskConical,
  FileText,
  ShoppingBag,
  Factory,
  Truck,
  Wallet,
  Package,
  Folder,
  BarChart3,
  Settings,
  UserCog,
  LogOut,
  Menu,
  Search,
  Bell,
  X,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';
import { modules, navigation } from '../../shared/modules.js';
import { api, setCsrf } from './services/api.js';
import AuthPage from './pages/AuthPage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import RecordsPage, { RecordDetail } from './pages/RecordsPage.jsx';
import { Reports, Users as UsersPage, Settings as SettingsPage } from './pages/Management.jsx';
const icons = {
  leads: Briefcase,
  buyers: Users,
  inquiries: MessageSquare,
  followups: Clock,
  activities: Phone,
  samples: FlaskConical,
  quotations: FileText,
  orders: ShoppingBag,
  suppliers: Factory,
  procurement: Package,
  dispatches: Truck,
  payments: Wallet,
  products: Package,
  documents: Folder,
};
export default function App() {
  const [user, setUser] = useState(null),
    [setup, setSetup] = useState(false),
    [loading, setLoading] = useState(true),
    [fatal, setFatal] = useState(''),
    [sidebar, setSidebar] = useState(false),
    [toast, setToast] = useState(''),
    [q, setQ] = useState(''),
    [results, setResults] = useState(null),
    [searchError, setSearchError] = useState('');
  const navigate = useNavigate(),
    location = useLocation();
  async function boot() {
    setLoading(true);
    setFatal('');
    try {
      const status = await api('/auth/setup');
      setSetup(status.needsSetup);
      if (!status.needsSetup) {
        try {
          const auth = await api('/auth/me');
          setCsrf(auth.csrf);
          setUser(auth.user);
        } catch (e) {
          if (e.status !== 401) throw e;
        }
      }
    } catch (e) {
      setFatal(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    boot();
  }, []);
  useEffect(() => {
    setSidebar(false);
    setQ('');
    setResults(null);
  }, [location.pathname]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null);
      return;
    }
    let alive = true;
    const timer = setTimeout(
      () =>
        api(`/search?q=${encodeURIComponent(q)}`)
          .then((r) => {
            if (alive) {
              setResults(r);
              setSearchError('');
            }
          })
          .catch((e) => {
            if (alive) setSearchError(e.message);
          }),
      300,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  const allowed = (module) =>
    user?.role !== 'Employee' || !user.permissions?.length || user.permissions.includes(module);
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      setUser(null);
      setCsrf('');
      navigate('/');
    } catch (e) {
      setToast(e.message);
    }
  }
  if (loading)
    return (
      <div className="boot">
        <Globe2 size={38} />
        <p>Opening Jenex Global…</p>
      </div>
    );
  if (fatal)
    return (
      <div className="boot">
        <h2>Unable to connect to the CRM</h2>
        <p>{fatal}</p>
        <p>Check that the API server and MongoDB are running.</p>
        <button className="button" onClick={boot}>
          Try again
        </button>
      </div>
    );
  if (!user)
    return (
      <AuthPage
        setup={setup}
        onAuthenticated={(u) => {
          setUser(u);
          setSetup(false);
          navigate('/');
        }}
      />
    );
  return (
    <div className="app-shell">
      {sidebar && (
        <button
          aria-label="Close navigation"
          className="sidebar-shade"
          onClick={() => setSidebar(false)}
        />
      )}
      <aside className={`sidebar ${sidebar ? 'open' : ''}`}>
        <Link className="brand" to="/">
          <span className="brand-icon">
            <Globe2 />
          </span>
          <div>
            JENEX<span>GLOBAL PRIVATE LIMITED</span>
          </div>
        </Link>
        <div className="workspace-name">
          <span>JG</span>
          <div>
            Business workspace<small>India & UAE operations</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <nav>
          <span className="nav-label">WORKSPACE</span>
          <NavLink to="/" end>
            <LayoutDashboard size={18} />
            Dashboard
          </NavLink>
          {navigation.map((key, index) => {
            const Icon = icons[key];
            return (
              allowed(key) && (
                <React.Fragment key={key}>
                  {index === 8 && <span className="nav-label">OPERATIONS</span>}
                  {index === 12 && <span className="nav-label">MASTERS & INSIGHTS</span>}
                  <NavLink to={`/records/${key}`}>
                    <Icon size={18} />
                    {modules[key].label}
                  </NavLink>
                </React.Fragment>
              )
            );
          })}
          {allowed('contacts') && (
            <NavLink to="/records/contacts">
              <Users size={18} />
              Contacts
            </NavLink>
          )}
          {allowed('supplierPrices') && (
            <NavLink to="/records/supplierPrices">
              <Wallet size={18} />
              Supplier prices
            </NavLink>
          )}
          <NavLink to="/reports">
            <BarChart3 size={18} />
            Reports
          </NavLink>
          {user.role === 'Administrator' && (
            <NavLink to="/users">
              <UserCog size={18} />
              User management
            </NavLink>
          )}
          <NavLink to="/settings">
            <Settings size={18} />
            Settings
          </NavLink>
        </nav>
        <div className="sidebar-foot">
          <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button className="icon-button" title="Sign out" aria-label="Sign out" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setSidebar(true)}
          >
            <Menu />
          </button>
          <div className="global-search">
            <Search size={19} />
            <input
              aria-label="Search all records"
              placeholder="Search buyers, inquiries, orders and more…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button className="icon-button" aria-label="Clear search" onClick={() => setQ('')}>
                <X size={15} />
              </button>
            )}
            {(results || searchError) && q.length > 1 && (
              <div className="search-results">
                {searchError ? (
                  <p className="error">{searchError}</p>
                ) : results.length ? (
                  results.map((r) => (
                    <Link key={r._id} to={`/records/${r.module}/${r._id}`}>
                      <span>{r.data.name}</span>
                      <small>
                        {modules[r.module].singular} · {r.code}
                      </small>
                    </Link>
                  ))
                ) : (
                  <p>No matching records.</p>
                )}
              </div>
            )}
          </div>
          <div className="topbar-right">
            <span className="local-tag">Jenex Global CRM</span>
            <Link
              className="icon-button"
              title="Follow-ups and reminders"
              aria-label="Follow-ups and reminders"
              to="/records/followups"
            >
              <Bell size={20} />
            </Link>
            <span className="avatar small-avatar">{user.name[0].toUpperCase()}</span>
          </div>
        </header>
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard user={user} />} />
            <Route
              path="/records/:module"
              element={<RecordsPage user={user} notify={setToast} />}
            />
            <Route
              path="/records/:module/:id"
              element={<RecordDetail user={user} notify={setToast} />}
            />
            <Route path="/reports" element={<Reports />} />
            <Route
              path="/users"
              element={
                user.role === 'Administrator' ? (
                  <UsersPage notify={setToast} />
                ) : (
                  <div className="error">Administrator access required.</div>
                )
              }
            />
            <Route path="/settings" element={<SettingsPage user={user} notify={setToast} />} />
            <Route
              path="*"
              element={
                <div className="empty">
                  <h1>Page not found</h1>
                  <Link to="/">Open dashboard</Link>
                </div>
              }
            />
          </Routes>
          <footer className="app-footer">
            <span>Jenex Global Private Limited</span>
            <span>Connected business. Clear decisions.</span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} />
          {toast}
          <button className="icon-button" aria-label="Dismiss message" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
