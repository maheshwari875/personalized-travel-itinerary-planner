import { useEffect, useMemo, useState } from 'react'
import { supabase, supabaseReady } from './supabase'
import { MapPin, CalendarDays, Wallet, Users, Sparkles, Compass, Bookmark, LogIn, LogOut, Trash2, Plane, Clock3, ArrowRight, Menu, X } from 'lucide-react'

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')
const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname)
// On a deployed site the localhost fallback can never work, so say what is actually wrong.
const apiProblem = () => (!import.meta.env.VITE_API_URL && !isLocalHost)
  ? 'The backend URL is not configured. In Vercel, set VITE_API_URL to your Render backend URL (https://…) and redeploy.'
  : ''
// FastAPI returns detail as a string, or as an array of objects for validation errors.
const detailText = (d, fallback) => Array.isArray(d)
  ? d.map(x => x.msg || String(x)).join('; ')
  : (typeof d === 'string' && d) || fallback
const fallbackPhotos = [
  'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1000',
  'https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=1000',
  'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=1000'
]
const interestsList = ['Food', 'Sightseeing', 'Adventure', 'Culture', 'Nature', 'Shopping', 'Relaxation', 'Nightlife']

function App() {
  const [session, setSession] = useState(null)
  const [authMode, setAuthMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [tab, setTab] = useState('planner')
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [budget, setBudget] = useState('15000')
  const [travelers, setTravelers] = useState('1')
  const [style, setStyle] = useState('Balanced')
  const [pace, setPace] = useState('Moderate')
  const [interests, setInterests] = useState(['Food', 'Sightseeing'])
  const [notes, setNotes] = useState('')
  const [itinerary, setItinerary] = useState([])
  const [source, setSource] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [savedTrips, setSavedTrips] = useState([])
  const [error, setError] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!supabaseReady) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (session?.access_token) loadTrips()
    else setSavedTrips([])
  }, [session])

  const totalEstimate = useMemo(() => itinerary.flatMap(d => d.activities || []).reduce((sum, a) => sum + Number(a.estimated_cost || 0), 0), [itinerary])

  async function authSubmit(e) {
    e.preventDefault(); setAuthMessage('')
    if (!supabaseReady) { setAuthMessage('Add your Supabase URL and anon key to frontend/.env to enable accounts.'); return }
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setAuthMessage(result.error?.message || (authMode === 'signup' ? 'Account created. Check your email if confirmation is enabled.' : 'Signed in successfully.'))
  }

  async function loadTrips() {
    if (apiProblem()) { setError(apiProblem()); return }
    try {
      const r = await fetch(`${API}/api/trips`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      if (!r.ok) throw new Error('Could not load saved trips.')
      setSavedTrips(await r.json())
    } catch (e) { setError(e.message) }
  }

  function toggleInterest(item) {
    setInterests(old => old.includes(item) ? old.filter(x => x !== item) : [...old, item])
  }

  async function generate(e) {
    e.preventDefault(); setError(''); setNotice(''); setItinerary([])
    if (!destination.trim()) { setError('Please enter a destination.'); return }
    if (apiProblem()) { setError(apiProblem()); return }
    setLoading(true)
    try {
      const response = await fetch(`${API}/api/itinerary`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination, start_date: startDate || null, end_date: endDate || null,
          budget: budget ? Number(budget) : null, travelers: Number(travelers), travel_style: style,
          interests, pace, notes })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(detailText(data.detail, 'Unable to generate itinerary.'))
      setItinerary(data.itinerary || []); setSource(data.source || 'demo'); setNotice(data.notice || '')
      setTab('itinerary')
    } catch (e) { setError(`${e.message} Check that the backend is running and VITE_API_URL is correct.`) }
    finally { setLoading(false) }
  }

  async function saveTrip() {
    if (!session?.access_token) { setError('Sign in with Supabase to save trips to your account.'); return }
    if (apiProblem()) { setError(apiProblem()); return }
    try {
      const response = await fetch(`${API}/api/trips`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ title: `${destination} getaway`, destination, start_date: startDate || null,
          end_date: endDate || null, budget: budget ? Number(budget) : null,
          travel_style: style, preferences: { travelers, interests, pace, notes }, itinerary })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(detailText(data.detail, 'Could not save trip.'))
      await loadTrips(); setNotice('Trip saved to your Supabase account.')
    } catch (e) { setError(e.message) }
  }

  async function deleteTrip(id) {
    if (!session?.access_token) return
    try {
      const r = await fetch(`${API}/api/trips/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` } })
      if (!r.ok) throw new Error('Could not delete trip.')
      await loadTrips()
    } catch (e) { setError(e.message) }
  }

  async function signOut() { await supabase?.auth.signOut(); setSession(null) }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Compass size={21}/></div><span>Wanderwise</span><button className="close-menu" onClick={() => setMobileOpen(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <button className={`nav-item ${tab === 'planner' ? 'active' : ''}`} onClick={() => {setTab('planner');setMobileOpen(false)}}><Sparkles size={18}/> Trip builder</button>
      <button className={`nav-item ${tab === 'itinerary' ? 'active' : ''}`} onClick={() => {setTab('itinerary');setMobileOpen(false)}}><CalendarDays size={18}/> My itinerary</button>
      <button className={`nav-item ${tab === 'saved' ? 'active' : ''}`} onClick={() => {setTab('saved');setMobileOpen(false)}}><Bookmark size={18}/> Saved trips <span className="nav-count">{savedTrips.length}</span></button>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><Plane size={17}/></div><b>Your next adventure</b><p>Thoughtful plans, made around you.</p></div>
        <div className="profile">{session ? <><div className="avatar">{emailInitial(session.user.email)}</div><div className="profile-text"><b>{session.user.email}</b><small>Signed in</small></div><button title="Sign out" onClick={signOut}><LogOut size={17}/></button></> : <><div className="avatar">G</div><div className="profile-text"><b>Guest traveller</b><small>{supabaseReady ? 'Sign in to sync trips' : 'Demo mode'}</small></div></>}</div>
      </div>
    </aside>
    {mobileOpen && <button className="scrim" onClick={() => setMobileOpen(false)} aria-label="Close menu"/>}
    <main className="main">
      <header className="topbar"><button className="menu-button" onClick={() => setMobileOpen(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{tab === 'planner' ? 'Trip builder' : tab === 'saved' ? 'Saved trips' : 'My itinerary'}</b></div><div className="top-actions"><span className={`status-dot ${supabaseReady ? 'connected' : ''}`}></span><span>{supabaseReady ? 'Supabase ready' : 'Preview mode'}</span></div></header>
      <div className="content">
        <section className="welcome"><div><div className="eyebrow">TRAVEL, THOUGHTFULLY PLANNED</div><h1>Make room for <em>wonder.</em></h1><p>Your preferences, your pace, your kind of trip. Let’s plan something memorable.</p></div><div className="welcome-stamp"><Compass size={34}/><span>GO<br/>EXPLORE</span></div></section>
        {error && <div className="alert error">{error}<button onClick={() => setError('')}>×</button></div>}
        {notice && <div className="alert success">{notice}<button onClick={() => setNotice('')}>×</button></div>}
        {tab === 'planner' && <div className="planner-grid">
          <section className="panel form-panel"><div className="panel-heading"><div><span className="step-label">01 / YOUR TRIP</span><h2>Let’s get the details</h2><p>A few details help us shape a trip that feels like yours.</p></div><div className="panel-icon"><MapPin/></div></div>
            <form onSubmit={generate}>
              <label>Where do you want to go?<div className="input-wrap"><MapPin size={18}/><input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="e.g. Kyoto, Japan" required/></div></label>
              <div className="two-col"><label>Departure date<div className="input-wrap"><CalendarDays size={17}/><input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></div></label><label>Return date<div className="input-wrap"><CalendarDays size={17}/><input type="date" min={startDate || undefined} value={endDate} onChange={e=>setEndDate(e.target.value)}/></div></label></div>
              <div className="two-col"><label>Approx. budget (₹)<div className="input-wrap"><Wallet size={17}/><input type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="15000"/></div></label><label>Travellers<div className="input-wrap"><Users size={17}/><select value={travelers} onChange={e=>setTravelers(e.target.value)}>{[1,2,3,4,5,6,7,8,9,10].map(n=><option key={n} value={n}>{n} {n===1?'person':'people'}</option>)}</select></div></label></div>
              <div className="two-col"><label>Travel style<select className="plain-select" value={style} onChange={e=>setStyle(e.target.value)}>{['Balanced','Budget-friendly','Luxury','Adventure','Cultural','Romantic','Family'].map(x=><option key={x}>{x}</option>)}</select></label><label>Preferred pace<select className="plain-select" value={pace} onChange={e=>setPace(e.target.value)}>{['Relaxed','Moderate','Packed'].map(x=><option key={x}>{x}</option>)}</select></label></div>
              <label>What are you interested in?</label><div className="chips">{interestsList.map(item=><button type="button" key={item} className={`chip ${interests.includes(item)?'selected':''}`} onClick={()=>toggleInterest(item)}>{item}</button>)}</div>
              <label>Anything else we should know?<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Accessibility needs, must-see places, food preferences…"/></label>
              <button className="primary-button" disabled={loading}>{loading ? 'Creating your itinerary…' : <><Sparkles size={18}/> Generate my itinerary <ArrowRight size={17}/></>}</button>
            </form>
          </section>
          <section className="side-column"><div className="photo-card"><img src={fallbackPhotos[0]} alt="Mountain lake travel inspiration"/><div className="photo-overlay"><span>FIND YOUR ELSEWHERE</span><h3>The best trips<br/>feel like you.</h3></div></div><div className="tip-card"><div className="tip-icon"><Sparkles size={18}/></div><div><b>A little travel wisdom</b><p>Leave a little room in your schedule for the unexpected. The best memories rarely need a timetable.</p></div></div><div className="mini-stats"><div><b>01</b><span>Tell us what you love</span></div><div><b>02</b><span>Get a day-by-day plan</span></div><div><b>03</b><span>Make it your own</span></div></div></section>
        </div>}
        {tab === 'itinerary' && <section className="panel itinerary-panel"><div className="itinerary-head"><div><span className="step-label">YOUR PERSONAL PLAN</span><h2>{destination ? `${destination}, your way` : 'Your itinerary'}</h2><p>{source === 'groq' ? 'AI-generated with Groq' : 'Preview itinerary — add a Groq key for AI-powered plans'}</p></div>{itinerary.length>0 && <button className="primary-button compact" onClick={saveTrip}><Bookmark size={16}/> Save trip</button>}</div>
          {itinerary.length===0 ? <div className="empty-state"><Compass size={40}/><h3>Your next adventure starts here</h3><p>Build a trip to see your personalized day-by-day plan.</p><button className="secondary-button" onClick={()=>setTab('planner')}>Build a trip</button></div> : <><div className="summary-strip"><span><MapPin size={16}/>{destination}</span><span><CalendarDays size={16}/>{startDate || 'Dates flexible'}</span><span><Wallet size={16}/>Est. activity cost ₹{totalEstimate.toLocaleString('en-IN')}</span></div>{itinerary.map(day=><div className="day-card" key={day.day}><div className="day-title"><div className="day-number">{String(day.day).padStart(2, '0')}</div><div><span>DAY {day.day}</span><h3>{day.theme}</h3></div></div><div className="activities">{(day.activities||[]).map((a,i)=><div className="activity" key={i}><div className="activity-time"><Clock3 size={14}/>{a.time}</div><div className="activity-main"><b>{a.name}</b><p>{a.description}</p><small>{a.type}</small></div><div className="activity-cost">₹{Number(a.estimated_cost||0).toLocaleString('en-IN')}</div></div>)}</div></div>)}</>}</section>}
        {tab === 'saved' && <section className="panel"><div className="panel-heading"><div><span className="step-label">YOUR COLLECTION</span><h2>Saved adventures</h2><p>Trips saved to your Supabase account.</p></div><Bookmark className="panel-icon"/></div>{!session ? <div className="auth-box"><h3>Sign in to see your saved trips</h3><AuthForm {...{authMode,setAuthMode,email,setEmail,password,setPassword,authMessage,authSubmit}}/></div> : savedTrips.length===0 ? <div className="empty-state"><Bookmark size={38}/><h3>No saved trips yet</h3><p>Generate an itinerary and save it to your collection.</p><button className="secondary-button" onClick={()=>setTab('planner')}>Plan a trip</button></div> : <div className="saved-grid">{savedTrips.map(trip=><article className="saved-card" key={trip.id}><img src={fallbackPhotos[1]} alt="Travel destination"/><div><span className="step-label">SAVED TRIP</span><h3>{trip.title}</h3><p><MapPin size={14}/>{trip.destination}</p><button className="delete-button" onClick={()=>deleteTrip(trip.id)}><Trash2 size={15}/> Delete</button></div></article>)}</div>}</section>}
        <footer>WANDERWISE <span>•</span> Thoughtful journeys start here.</footer>
      </div>
    </main>
  </div>
}

function emailInitial(email='G') { return email?.[0]?.toUpperCase() || 'G' }
function AuthForm({authMode,setAuthMode,email,setEmail,password,setPassword,authMessage,authSubmit}) {
  return <form className="auth-form" onSubmit={authSubmit}><input type="email" required placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" minLength="6" required placeholder="Password (at least 6 characters)" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary-button">{authMode==='signup'?'Create account':'Sign in'} <LogIn size={16}/></button><button type="button" className="text-button" onClick={()=>setAuthMode(authMode==='signup'?'signin':'signup')}>{authMode==='signup'?'Already have an account? Sign in':'New here? Create an account'}</button>{authMessage&&<p className="auth-message">{authMessage}</p>}</form>
}
export default App
