import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Briefcase,
  MessageSquare,
  Clock,
  Plus,
  CalendarDays,
  TrendingUp,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { api, money } from '../services/api.js';
export default function Dashboard({ user }) {
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  const load = () =>
    api('/dashboard')
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  if (error)
    return (
      <div className="error">
        {error}
        <button onClick={load}>Try again</button>
      </div>
    );
  if (!data) return <div className="loading">Loading your business overview…</div>;
  const icons = [Users, Briefcase, MessageSquare, Clock];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR DAILY BUSINESS OVERVIEW</span>
          <h1>
            Good{' '}
            {new Date().getHours() < 12
              ? 'morning'
              : new Date().getHours() < 17
                ? 'afternoon'
                : 'evening'}
            , {user.name.split(' ')[0]}.
          </h1>
          <p>Here’s where your business stands today.</p>
        </div>
        <div className="date-chip">
          <CalendarDays size={18} />
          {new Date().toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
          <button className="icon-button" aria-label="Refresh dashboard" onClick={load}>
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      <div className="welcome-banner">
        <div>
          <span className="eyebrow">MAKE EVERY OPPORTUNITY COUNT</span>
          <h2>
            Strong relationships.
            <br />
            Steady growth.
          </h2>
          <p>Keep the next conversation, quotation and delivery moving.</p>
          <div className="actions">
            <Link className="button white" to="/records/buyers" state={{ create: true }}>
              <Plus size={17} />
              Add buyer
            </Link>
            <Link className="button glass" to="/records/inquiries" state={{ create: true }}>
              New inquiry
            </Link>
          </div>
        </div>
        <div className="banner-mark" aria-hidden="true">
          <TrendingUp size={110} strokeWidth={1} />
          <span>JENEX GLOBAL</span>
          <small>CONNECTED BUSINESS</small>
        </div>
      </div>
      <div className="stats-grid">
        {Object.entries(data.stats).map(([label, value], i) => {
          const Icon = icons[i % icons.length];
          return (
            <div className="stat-card" key={label}>
              <div className="stat-label">
                <span>{label}</span>
                <Icon size={18} />
              </div>
              <strong className={label === 'Overdue Follow-ups' && value ? 'text-danger' : ''}>
                {value}
              </strong>
              <span className="stat-note">
                {label === 'Overdue Follow-ups'
                  ? 'Needs your attention'
                  : 'From your business records'}
              </span>
            </div>
          );
        })}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Today’s work</h2>
            <Link to="/records/followups">View follow-ups</Link>
          </div>
          {data.todayWork.length ? (
            <div className="task-list">
              {data.todayWork.map((r) => (
                <Link to={`/records/followups/${r._id}`} className="task" key={r._id}>
                  <span className={`task-icon ${r.data.date < data.today ? 'overdue' : ''}`}>
                    <Clock size={18} />
                  </span>
                  <div>
                    <strong>{r.data.name}</strong>
                    <small>
                      {r.data.type || 'Follow-up'} · {r.data.date}
                    </small>
                  </div>
                  <span className={`badge ${r.data.date < data.today ? 'red' : 'blue'}`}>
                    {r.data.date < data.today ? 'Overdue' : 'Today'}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty compact">
              <CheckCircle2 size={30} />
              <h3>You’re all caught up</h3>
              <p>No pending follow-ups due today.</p>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Lead pipeline</h2>
            <Link to="/records/leads">View leads</Link>
          </div>
          {data.pipeline.length ? (
            <div className="pipeline">
              {data.pipeline.map((stage, i) => (
                <div key={stage.label}>
                  <div className="inline between">
                    <span>{stage.label}</span>
                    <strong>{stage.count}</strong>
                  </div>
                  <div className="bar-track">
                    <span
                      style={{
                        width: `${(stage.count / Math.max(...data.pipeline.map((s) => s.count))) * 100}%`,
                        background: ['#168776', '#4669b2', '#c99a39', '#7a62a9'][i % 4],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty compact">
              <Briefcase size={30} />
              <h3>Your pipeline is ready</h3>
              <p>Add leads to see opportunities by stage.</p>
            </div>
          )}
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Sales overview</h2>
            <Link to="/reports">View reports</Link>
          </div>
          <div className="sales-grid">
            {Object.entries(data.sales).map(([label, values]) => (
              <div key={label}>
                <span>{label[0].toUpperCase() + label.slice(1)}</span>
                {values.length ? (
                  values.map((v) => <strong key={v.currency}>{money(v.value, v.currency)}</strong>)
                ) : (
                  <strong>—</strong>
                )}
              </div>
            ))}
          </div>
          <div className="outstanding">
            <span>Outstanding payments</span>
            <strong>
              {data.outstanding.length
                ? data.outstanding.map((v) => money(v.value, v.currency)).join(' · ')
                : 'No outstanding invoices'}
            </strong>
          </div>
          <p className="footnote">
            Currencies are shown separately. Inquiry values use target prices.
          </p>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Upcoming follow-ups</h2>
            <CalendarDays size={19} />
          </div>
          {data.upcoming.length ? (
            <div className="task-list">
              {data.upcoming.map((r) => (
                <Link className="task" to={`/records/followups/${r._id}`} key={r._id}>
                  <span className="task-icon">
                    <CalendarDays size={18} />
                  </span>
                  <div>
                    <strong>{r.data.name}</strong>
                    <small>
                      {r.data.date} · {r.data.type}
                    </small>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty compact">
              <CalendarDays size={30} />
              <p>No upcoming follow-ups scheduled.</p>
              <Link to="/records/followups" state={{ create: true }}>
                Schedule a follow-up
              </Link>
            </div>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>Recent activity</h2>
          <span className="muted">Latest team updates</span>
        </div>
        {data.activities.length ? (
          <div className="activity-feed">
            {data.activities.map((a) => (
              <div key={a._id}>
                <span className="activity-dot" />
                <div>
                  <strong>{a.userName}</strong> {a.action.toLowerCase()}{' '}
                  <Link to={`/records/${a.module}/${a.record}`}>{a.code}</Link>
                  <small>{new Date(a.createdAt).toLocaleString('en-IN')}</small>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty compact">
            <p>Team updates appear here as you work.</p>
          </div>
        )}
      </section>
    </>
  );
}
