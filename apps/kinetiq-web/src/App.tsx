import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleGauge,
  ClipboardCheck,
  Cpu,
  Dumbbell,
  Gauge,
  LayoutDashboard,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Radio,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  Thermometer,
  Users,
  X,
  Zap,
} from 'lucide-react';

type View = 'Dashboard' | 'Athletes' | 'Programs' | 'Workouts' | 'Edge' | 'Analytics';

const athletes = [
  { name: 'Marcus Reed', initials: 'MR', program: 'Strength Phase 3', status: 'Needs attention', readiness: 61, workload: '+18%', color: '#d7ff52' },
  { name: 'Nina Foster', initials: 'NF', program: 'Hypertrophy', status: 'On track', readiness: 84, workload: '+4%', color: '#7dd3fc' },
  { name: 'Jordan Lee', initials: 'JL', program: 'Power Cycle', status: 'On track', readiness: 78, workload: '-2%', color: '#c4b5fd' },
  { name: 'Ava Brooks', initials: 'AB', program: 'Return to Run', status: 'Check-in due', readiness: 72, workload: '+7%', color: '#fda4af' },
];

const navItems: { label: View; icon: typeof LayoutDashboard }[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Athletes', icon: Users },
  { label: 'Programs', icon: ClipboardCheck },
  { label: 'Workouts', icon: Dumbbell },
  { label: 'Edge', icon: Cpu },
  { label: 'Analytics', icon: TrendingUp },
];

function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark"><Activity size={19} strokeWidth={2.4} /></span>
      <span>KINETIQ</span>
    </div>
  );
}

function Avatar({ initials, color, size = 'md' }: { initials: string; color: string; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`avatar avatar-${size}`} style={{ '--avatar': color } as React.CSSProperties}>{initials}</span>;
}

function MiniChart() {
  return (
    <svg className="mini-chart" viewBox="0 0 660 170" preserveAspectRatio="none" aria-label="Workload trend chart">
      <defs>
        <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d7ff52" stopOpacity=".22" />
          <stop offset="100%" stopColor="#d7ff52" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="grid-lines">
        <line x1="0" y1="35" x2="660" y2="35" />
        <line x1="0" y1="85" x2="660" y2="85" />
        <line x1="0" y1="135" x2="660" y2="135" />
      </g>
      <path d="M0,132 C46,126 50,112 98,116 C143,120 153,92 198,96 C245,100 248,72 302,79 C351,85 358,57 402,63 C449,69 465,42 510,49 C556,57 577,31 660,22 L660,170 L0,170 Z" fill="url(#chartFill)" />
      <path d="M0,132 C46,126 50,112 98,116 C143,120 153,92 198,96 C245,100 248,72 302,79 C351,85 358,57 402,63 C449,69 465,42 510,49 C556,57 577,31 660,22" fill="none" stroke="#d7ff52" strokeWidth="3" strokeLinecap="round" />
      <circle cx="660" cy="22" r="5" fill="#0b0d0c" stroke="#d7ff52" strokeWidth="3" />
    </svg>
  );
}

function Dashboard({ onOpenAthlete }: { onOpenAthlete: () => void }) {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MONDAY, 14 DECEMBER</p>
          <h1>Good morning, Alex.</h1>
          <p className="heading-subtitle">Here is what needs your attention today.</p>
        </div>
        <button className="primary-button"><Plus size={17} /> Add athlete</button>
      </div>

      <section className="metric-grid">
        <article className="metric-card">
          <div className="metric-top"><span>Active athletes</span><Users size={18} /></div>
          <strong>24</strong>
          <p><span className="positive">+3 this month</span></p>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span>Avg. readiness</span><CircleGauge size={18} /></div>
          <strong>78<span>/100</span></strong>
          <p><span className="positive">+6 pts</span> from last week</p>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span>Completion</span><ClipboardCheck size={18} /></div>
          <strong>91%</strong>
          <p><span className="positive">+4%</span> this week</p>
        </article>
        <article className="metric-card alert-card">
          <div className="metric-top"><span>Needs attention</span><Zap size={18} /></div>
          <strong>3</strong>
          <p>Readiness or workload alerts</p>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel workload-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">PERFORMANCE OVERVIEW</p><h2>Team workload</h2></div>
            <button className="select-button">Last 7 days <ChevronDown size={14} /></button>
          </div>
          <div className="chart-summary">
            <strong>12,480</strong>
            <span>total workload</span>
            <b>+12.4%</b>
          </div>
          <MiniChart />
          <div className="chart-days"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
        </article>

        <article className="panel attention-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">COACH PRIORITY</p><h2>Needs attention</h2></div>
            <button className="icon-button"><MoreHorizontal size={18} /></button>
          </div>
          <button className="attention-item" onClick={onOpenAthlete}>
            <Avatar initials="MR" color="#d7ff52" />
            <span className="attention-copy"><b>Marcus Reed</b><small>Readiness dropped to 61</small></span>
            <span className="risk-pill">High</span>
            <ChevronRight size={16} />
          </button>
          <button className="attention-item">
            <Avatar initials="AB" color="#fda4af" />
            <span className="attention-copy"><b>Ava Brooks</b><small>Readiness check-in due</small></span>
            <span className="risk-pill warning">Medium</span>
            <ChevronRight size={16} />
          </button>
          <button className="attention-item">
            <Avatar initials="TK" color="#7dd3fc" />
            <span className="attention-copy"><b>Taylor Kim</b><small>Workload +22% this week</small></span>
            <span className="risk-pill warning">Medium</span>
            <ChevronRight size={16} />
          </button>
          <button className="text-button">View all alerts <ArrowUpRight size={15} /></button>
        </article>
      </section>

      <section className="panel athlete-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">TODAY</p><h2>Athlete overview</h2></div>
          <button className="text-button">View all athletes <ArrowUpRight size={15} /></button>
        </div>
        <div className="athlete-table">
          <div className="table-row table-head"><span>ATHLETE</span><span>PROGRAM</span><span>READINESS</span><span>WORKLOAD</span><span>STATUS</span><span /></div>
          {athletes.map((athlete) => (
            <button className="table-row" key={athlete.name} onClick={onOpenAthlete}>
              <span className="athlete-cell"><Avatar initials={athlete.initials} color={athlete.color} size="sm" /><b>{athlete.name}</b></span>
              <span>{athlete.program}</span>
              <span className="readiness-cell"><b>{athlete.readiness}</b><i><em style={{ width: `${athlete.readiness}%` }} /></i></span>
              <span>{athlete.workload}</span>
              <span><b className={`status ${athlete.status === 'Needs attention' ? 'status-alert' : ''}`}>{athlete.status}</b></span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function PlaceholderView({ title }: { title: View }) {
  const copy: Record<View, string> = {
    Dashboard: '',
    Athletes: 'A focused roster for reviews, assignments, and performance checks.',
    Programs: 'Build structured training blocks and reuse proven templates.',
    Workouts: 'Create precise sessions with sets, RPE, rest, and coaching notes.',
    Edge: '',
    Analytics: 'Turn workload, readiness, and adherence data into clear decisions.',
  };
  return (
    <div className="page placeholder-page">
      <p className="eyebrow">KINETIQ WORKSPACE</p>
      <h1>{title}</h1>
      <p>{copy[title]}</p>
      <div className="placeholder-cards">
        <div><Sparkles /><strong>AI-assisted workflow</strong><span>Context-aware recommendations from real athlete data.</span></div>
        <div><Activity /><strong>Evidence-first analytics</strong><span>Every score includes factors, history, and a clear explanation.</span></div>
        <div><Zap /><strong>Coach control</strong><span>Review, override, and document every decision.</span></div>
      </div>
    </div>
  );
}

function EdgeView() {
  const [repCount, setRepCount] = useState(7);
  const [isLive, setIsLive] = useState(true);
  const [lastRep, setLastRep] = useState('Just now');

  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => {
      setRepCount((current) => current + 1);
      setLastRep('Just now');
    }, 7000);
    return () => window.clearInterval(timer);
  }, [isLive]);

  const addRep = () => {
    setRepCount((current) => current + 1);
    setLastRep('Just now');
  };

  return (
    <div className="page edge-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">KINETIQ EDGE · HARDWARE LINK</p>
          <h1>Live training station</h1>
          <p className="heading-subtitle">ESP32 motion sensing, environment monitoring, and offline-first workout sync.</p>
        </div>
        <button className={`edge-live-button ${isLive ? 'is-live' : ''}`} onClick={() => setIsLive(!isLive)}>
          <Radio size={16} /> {isLive ? 'Edge live' : 'Paused'}
        </button>
      </div>

      <section className="edge-grid">
        <article className="panel edge-hero">
          <div className="edge-status">
            <span><i /> KINETIQ-EDGE-01</span>
            <b>CONNECTED</b>
          </div>
          <div className="edge-rep">
            <p>DETECTED REPS</p>
            <strong>{repCount}</strong>
            <span>{lastRep} · Motion threshold verified</span>
          </div>
          <div className="rep-wave" aria-hidden="true">
            {[22,38,55,33,72,46,88,58,43,68,35,48,26].map((height, index) => (
              <i key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
          <button className="primary-button edge-add-button" onClick={addRep}>
            <Zap size={16} /> Simulate detected rep
          </button>
        </article>

        <article className="panel edge-session">
          <div className="panel-heading">
            <div><p className="eyebrow">ACTIVE SESSION</p><h2>Marcus Reed · Lower Strength</h2></div>
            <span className="edge-session-time">08:42</span>
          </div>
          <div className="edge-exercise">
            <span>01</span>
            <div><b>Barbell Back Squat</b><small>Set 3 of 4 · 90 kg</small></div>
            <strong>RPE 7</strong>
          </div>
          <div className="edge-set-row"><span>SET 1</span><b>8 reps</b><span>90 kg</span><span>RPE 7</span></div>
          <div className="edge-set-row"><span>SET 2</span><b>8 reps</b><span>90 kg</span><span>RPE 7</span></div>
          <div className="edge-set-row active"><span>SET 3</span><b>{repCount} reps</b><span>90 kg</span><span>Live</span></div>
          <button className="secondary-button edge-complete">Complete set</button>
        </article>
      </section>

      <section className="edge-metrics">
        <article><Gauge /><span>Motion peak</span><strong>1.84 g</strong><small>Within expected range</small></article>
        <article><Thermometer /><span>Room temperature</span><strong>27.4°C</strong><small>Training environment</small></article>
        <article><Activity /><span>Wi-Fi signal</span><strong>-52 dBm</strong><small>Strong connection</small></article>
        <article><Cpu /><span>Edge battery</span><strong>86%</strong><small>Estimated 11 hrs</small></article>
      </section>

      <section className="panel edge-explain">
        <div>
          <p className="eyebrow">WHY HARDWARE MATTERS</p>
          <h2>Physical evidence, not manual estimates.</h2>
          <p>Kinetiq Edge verifies motion and records the session locally. When the internet drops, it buffers readings on ESP32 flash and synchronizes them without losing data.</p>
        </div>
        <ul>
          <li><b>Motion verification</b><span>Acceleration patterns confirm a detected rep.</span></li>
          <li><b>Offline-first</b><span>LittleFS stores readings during network outages.</span></li>
          <li><b>Coach control</b><span>The coach reviews, edits, or overrides every hardware entry.</span></li>
        </ul>
      </section>
    </div>
  );
}

function AthleteDrawer({ onClose }: { onClose: () => void }) {
  return (
    <aside className="drawer">
      <div className="drawer-header">
        <div className="athlete-profile">
          <Avatar initials="MR" color="#d7ff52" size="lg" />
          <div><p className="eyebrow">ATHLETE PROFILE</p><h2>Marcus Reed</h2><span>Strength Phase 3 · Week 6</span></div>
        </div>
        <button className="icon-button" onClick={onClose}><X size={19} /></button>
      </div>
      <div className="readiness-score">
        <div className="score-ring"><b>61</b><span>/100</span></div>
        <div><span className="risk-pill">MODERATE RISK</span><h3>Readiness needs attention</h3><p>Three factors indicate a higher fatigue load today.</p></div>
      </div>
      <div className="factor-list">
        <h3>Why this score?</h3>
        <div><span>Sleep duration</span><b className="negative">-1.4 hr</b></div>
        <div><span>Reported soreness</span><b className="negative">5 / 10</b></div>
        <div><span>Weekly workload</span><b className="negative">+18%</b></div>
        <div><span>Recent intensity</span><b>High × 2</b></div>
      </div>
      <div className="recommendation">
        <Sparkles size={18} />
        <div><b>Suggested adjustment</b><p>Reduce today’s volume by 20%. Keep intensity moderate and recheck readiness tomorrow.</p></div>
      </div>
      <div className="drawer-actions">
        <button className="primary-button">Review workout</button>
        <button className="secondary-button"><MessageSquare size={16} /> Send message</button>
      </div>
      <p className="disclaimer">Decision-support suggestion. Kinetiq does not provide medical diagnosis.</p>
    </aside>
  );
}

export default function App() {
  const [view, setView] = useState<View>('Dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const today = useMemo(() => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date()), []);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-top"><Logo /><button className="mobile-close" onClick={() => setMobileNavOpen(false)}><X /></button></div>
        <nav>
          <p className="nav-label">WORKSPACE</p>
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={view === label ? 'nav-active' : ''} onClick={() => { setView(label); setMobileNavOpen(false); }}>
              <Icon size={18} /><span>{label}</span>{label === 'Athletes' && <b>24</b>}
            </button>
          ))}
          <p className="nav-label nav-label-space">MANAGE</p>
          <button><CalendarDays size={18} /><span>Schedule</span></button>
          <button><MessageSquare size={18} /><span>Messages</span><i /></button>
        </nav>
        <div className="sidebar-footer">
          <button><Settings size={18} /><span>Settings</span></button>
          <div className="coach-card">
            <Avatar initials="AM" color="#d7ff52" size="sm" />
            <span><b>Alex Morgan</b><small>Head Coach</small></span>
            <MoreHorizontal size={16} />
          </div>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileNavOpen(true)}><Menu /></button>
          <div className="topbar-context"><span>Northstar Performance</span><ChevronDown size={14} /></div>
          <div className="topbar-actions">
            <label className="search-box"><Search size={16} /><input placeholder="Search athletes…" /></label>
            <button className="icon-button notification-button" onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={18} /><i /></button>
            {notificationsOpen && <div className="notification-popover"><b>Notifications</b><p>Marcus Reed readiness dropped below 65.</p><p>New weekly report is ready.</p></div>}
            <Avatar initials="AM" color="#d7ff52" size="sm" />
          </div>
        </header>
        <div className="content">
          {view === 'Dashboard' && <Dashboard onOpenAthlete={() => setDrawerOpen(true)} />}
          {view === 'Edge' && <EdgeView />}
          {view !== 'Dashboard' && view !== 'Edge' && <PlaceholderView title={view} />}
        </div>
      </main>

      {drawerOpen && <><button className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-label="Close athlete profile" /><AthleteDrawer onClose={() => setDrawerOpen(false)} /></>}
      {mobileNavOpen && <button className="nav-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
      <div className="ambient-label">{today} · SYSTEM ONLINE</div>
    </div>
  );
}
