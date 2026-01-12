import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged, 
  signInWithCustomToken 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  query, 
  serverTimestamp 
} from 'firebase/firestore';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  LogOut, 
  ChevronLeft, 
  ChevronRight, 
  History, 
  Shield,
  Plus, 
  Edit2, 
  Trash2,
  CheckCircle,
  XCircle,
  User,
  MapPin,
  Users,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Globe
} from 'lucide-react';

// --- Firebase Config ---
const firebaseConfig = {
  apiKey: "AIzaSyCetk_x78AeBkGVQzUjQSiBKaOccDOlzlQ",
  authDomain: "protocol-enforcing-scheduler.firebaseapp.com",
  projectId: "protocol-enforcing-scheduler",
  storageBucket: "protocol-enforcing-scheduler.firebasestorage.app",
  messagingSenderId: "312578265428",
  appId: "1:312578265428:web:88e68ad0710b07b68638c1",
  measurementId: "G-CTZBXSYMFD"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Helper Functions (Timezone Aware) ---

const TIMEZONE = 'Asia/Kuala_Lumpur';

// Get a Date object representing 00:00:00 (Local System Time) 
// BUT corresponding to the current Date in Malaysia.
// This ensures the Calendar highlights the correct "Today" even if user is in US/UK.
const getTodayInMYT = () => {
  const now = new Date();
  // Get YYYY-MM-DD string of Now in MYT
  const mytDateString = now.toLocaleDateString('en-CA', { timeZone: TIMEZONE });
  const [y, m, d] = mytDateString.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// Robust date formatting (YYYY-MM-DD) using local getters 
// to prevent UTC shifts when dealing with "00:00" dates.
const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Check if a slot is in the past relative to MYT
const isSlotPastMYT = (dateStr, timeStr) => {
  // Construct an ISO string with explicit +08:00 offset
  // dateStr is "YYYY-MM-DD", timeStr is "HH:mm"
  const slotIso = `${dateStr}T${timeStr}:00+08:00`;
  const slotDate = new Date(slotIso);
  const now = new Date();
  return slotDate < now;
};

const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay(); // 0 = Sun

// ISO Work Week Calculator
const getWeekNumber = (d) => {
  // Copy date so don't modify original
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  // Set to nearest Thursday: current date + 4 - current day number
  // Make Sunday's day number 7
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  // Get first day of year
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  // Calculate full weeks to nearest Thursday
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return weekNo;
};

const LOCATIONS = ['L1', 'L2', 'L3'];
const TIME_SLOTS = [];
// 8am to 9pm (21:00)
for (let h = 8; h < 21; h++) {
  TIME_SLOTS.push(`${h.toString().padStart(2, '0')}:00`);
  TIME_SLOTS.push(`${h.toString().padStart(2, '0')}:30`);
}

// --- Components ---

// 1. Mini Custom Calendar Component
const MiniCalendar = ({ selectedDate, onSelectDate }) => {
  const [currentMonth, setCurrentMonth] = useState(new Date(selectedDate));
  // Calculate "Today" in MYT once for highlighting
  const todayMYT = getTodayInMYT();

  useEffect(() => {
    setCurrentMonth(new Date(selectedDate));
  }, [selectedDate]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const days = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(new Date(year, month, i));

  const changeMonth = (delta) => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(newDate.getMonth() + delta);
    setCurrentMonth(newDate);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
      <div className="flex justify-between items-center mb-4">
        <button onClick={() => changeMonth(-1)} className="p-1 hover:bg-gray-100 rounded-full"><ChevronLeft size={16} /></button>
        <div className="font-semibold text-gray-800 text-sm">
          {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
        </div>
        <button onClick={() => changeMonth(1)} className="p-1 hover:bg-gray-100 rounded-full"><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2 text-gray-400 font-medium">
        <div>Su</div><div>Mo</div><div>Tu</div><div>We</div><div>Th</div><div>Fr</div><div>Sa</div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date, idx) => {
          if (!date) return <div key={idx} />;
          const isSelected = formatDate(date) === formatDate(selectedDate);
          const isToday = formatDate(date) === formatDate(todayMYT);
          return (
            <button
              key={idx}
              onClick={() => onSelectDate(date)}
              className={`
                h-8 w-8 rounded-full flex items-center justify-center text-sm transition-all
                ${isSelected ? 'bg-green-600 text-white shadow-md' : 'hover:bg-green-50 text-gray-700'}
                ${isToday && !isSelected ? 'border border-green-400 font-semibold text-green-600' : ''}
              `}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// --- Main App Component ---
export default function MF3Scheduler() {
  // State
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null); // { name, email }
  // Initialize viewDate to Today in MYT
  const [viewDate, setViewDate] = useState(getTodayInMYT());
  const [bookings, setBookings] = useState([]);
  const [logs, setLogs] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar', 'history', 'summary'
  const [selectedSlot, setSelectedSlot] = useState(null); // { date, time, location, booking }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Summary View State
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'asc' });

  // 1. Auth & Data Init
  useEffect(() => {
    const init = async () => {
    // REMOVE the check for __initial_auth_token
    await signInAnonymously(auth);
  };
  init();

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        const stored = localStorage.getItem(`mf3_user_${u.uid}`);
        if (stored) setProfile(JSON.parse(stored));
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // 2. Fetch Bookings (Real-time)
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'bookings'));
    return onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setBookings(data);
    });
  }, [user]);

  // 3. Fetch Logs (Real-time)
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'logs'));
    return onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      data.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
      setLogs(data);
    });
  }, [user]);

  // --- Handlers ---

  const handleLogin = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const p = { name: fd.get('name'), email: fd.get('email').toLowerCase() };
    setProfile(p);
    localStorage.setItem(`mf3_user_${user.uid}`, JSON.stringify(p));
  };

  const logAction = async (action, details) => {
    await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'logs'), {
      action, details, user: profile.name, email: profile.email, timestamp: serverTimestamp()
    });
  };

  const handleBooking = async (type) => { // 'create', 'update', 'delete'
    if (!selectedSlot) return;
    setError('');

    const dateStr = formatDate(viewDate);
    const { time, location, booking } = selectedSlot;
    const isAdmin = profile.email === 'admin@mf3.com';

    try {
      if (type === 'delete' && booking) {
        await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'bookings', booking.id));
        await logAction('DELETE', `Removed booking: ${dateStr} ${time} @ ${location}`);
      } else {
        // Validation for Create/Update
        const isConflict = bookings.find(b => 
          b.date === dateStr && b.startTime === time && b.location === location && b.id !== booking?.id
        );
        if (isConflict) {
          setError('Slot already taken. Please refresh.');
          return;
        }

        const payload = {
          date: dateStr,
          startTime: time,
          location,
          userId: user.uid,
          userName: profile.name,
          userEmail: profile.email,
          updatedAt: new Date().toISOString() // We keep UTC ISO for machine processing
        };

        if (type === 'update' && booking) {
          await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'bookings', booking.id), payload);
          await logAction('UPDATE', `Modified booking: ${dateStr} ${time} @ ${location}`);
        } else {
          await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'bookings'), {
            ...payload, createdAt: new Date().toISOString()
          });
          await logAction('CREATE', `New booking: ${dateStr} ${time} @ ${location}`);
        }
      }
      setModalOpen(false);
    } catch (err) {
      console.error(err);
      setError('Operation failed. Try again.');
    }
  };

  const openSlot = (time, location, existing) => {
    const dateStr = formatDate(viewDate);
    // Timezone-aware Past Check
    const isPast = isSlotPastMYT(dateStr, time);
    const isAdmin = profile?.email === 'admin@mf3.com';
    
    setSelectedSlot({ 
      time, 
      location, 
      booking: existing, 
      isPast, 
      isOwner: existing ? existing.userEmail === profile.email : true,
      isAdmin,
      // For display in modal:
      date: dateStr 
    });
    setError('');
    setModalOpen(true);
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // --- Render Views ---

  const renderContent = () => {
    if (viewMode === 'history') {
      return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
            <h2 className="text-lg font-bold text-gray-900 flex items-center">
              <History className="mr-2 text-gray-500" /> System Change Log
            </h2>
            <div className="flex items-center space-x-3">
               <span className="text-xs text-gray-400 flex items-center bg-white px-2 py-1 rounded border border-gray-200">
                 <Globe size={12} className="mr-1" /> Malaysia Time
               </span>
               <button onClick={() => setViewMode('calendar')} className="text-green-600 hover:underline text-sm font-medium">Back to Calendar</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-xs uppercase text-gray-500 font-semibold border-b border-gray-200">
                  <th className="px-6 py-4">Time (MYT)</th>
                  <th className="px-6 py-4">User</th>
                  <th className="px-6 py-4">Action</th>
                  <th className="px-6 py-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                      {log.timestamp ? new Date(log.timestamp.seconds * 1000).toLocaleString('en-GB', {
                        timeZone: TIMEZONE,
                        year: 'numeric', month: '2-digit', day: '2-digit',
                        hour: '2-digit', minute: '2-digit', hour12: true
                      }) : '-'}
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {log.user}
                      <div className="text-xs text-gray-400 font-normal">{log.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                        ${log.action === 'CREATE' ? 'bg-green-100 text-green-800' : 
                          log.action === 'DELETE' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{log.details}</td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan="4" className="p-8 text-center text-gray-400">No history available</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (viewMode === 'summary') {
      // 1. Prepare Data with Work Weeks
      const enhancedBookings = bookings.map(b => {
        // Parse YYYY-MM-DD explicitly to ensure local date consistency for WW calc
        const [y, m, d] = b.date.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        return {
          ...b,
          ww: getWeekNumber(dateObj)
        };
      });

      // 2. Filter Data
      const lowerTerm = searchTerm.toLowerCase();
      const filteredBookings = enhancedBookings.filter(b => {
        const nameMatch = b.userName.toLowerCase().includes(lowerTerm);
        // Allow filtering by "3", "ww3", or "ww 3"
        const wwMatch = b.ww.toString().includes(lowerTerm) || 
                        `ww${b.ww}`.includes(lowerTerm) || 
                        `ww ${b.ww}`.includes(lowerTerm);
        return nameMatch || wwMatch;
      });

      // 3. Sort Data
      filteredBookings.sort((a, b) => {
        if (a[sortConfig.key] < b[sortConfig.key]) return sortConfig.direction === 'asc' ? -1 : 1;
        if (a[sortConfig.key] > b[sortConfig.key]) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });

      const SortIcon = ({ colKey }) => {
        if (sortConfig.key !== colKey) return <ArrowUpDown size={14} className="ml-1 text-gray-300" />;
        return sortConfig.direction === 'asc' ? <ArrowUp size={14} className="ml-1 text-green-600" /> : <ArrowDown size={14} className="ml-1 text-green-600" />;
      };

      return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col h-full">
          {/* Summary Header & Filter */}
          <div className="p-6 border-b border-gray-100 bg-gray-50 flex flex-col sm:flex-row justify-between items-center gap-4">
            <h2 className="text-lg font-bold text-gray-900 flex items-center">
              <Users className="mr-2 text-gray-500" /> Who vs Event Summary
            </h2>
            
            <div className="flex items-center w-full sm:w-auto gap-4">
              <div className="relative">
                <input 
                  type="text" 
                  placeholder="Filter by Name or WW..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none w-full sm:w-64"
                />
                <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              </div>
              <button onClick={() => setViewMode('calendar')} className="text-green-600 hover:underline text-sm font-medium whitespace-nowrap">
                Back to Calendar
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-xs uppercase text-gray-500 font-semibold border-b border-gray-200">
                  <th 
                    className="px-6 py-4 cursor-pointer hover:bg-gray-100 transition-colors select-none"
                    onClick={() => handleSort('userName')}
                  >
                    <div className="flex items-center">Committee Member <SortIcon colKey="userName" /></div>
                  </th>
                  <th 
                    className="px-6 py-4 cursor-pointer hover:bg-gray-100 transition-colors select-none"
                    onClick={() => handleSort('ww')}
                  >
                     <div className="flex items-center">Work Week (WW) <SortIcon colKey="ww" /></div>
                  </th>
                  <th 
                    className="px-6 py-4 cursor-pointer hover:bg-gray-100 transition-colors select-none"
                    onClick={() => handleSort('date')}
                  >
                     <div className="flex items-center">Date <SortIcon colKey="date" /></div>
                  </th>
                  <th className="px-6 py-4">Time Slot</th>
                  <th className="px-6 py-4">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredBookings.map(b => (
                  <tr key={b.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-bold text-gray-900">{b.userName}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800">
                        WW {b.ww}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      {new Date(b.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-500">{b.startTime}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 border border-green-200">
                        {b.location}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan="5" className="p-8 text-center text-gray-400">
                      {searchTerm ? 'No matches found for filter' : 'No scheduled events found'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // Default Calendar View
    return (
      <div className="flex flex-col lg:flex-row gap-8">
        
        {/* Left Sidebar: Navigation & Info */}
        <div className="lg:w-80 flex-shrink-0 space-y-6">
          <MiniCalendar selectedDate={viewDate} onSelectDate={setViewDate} />
          
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center">
              <div className="w-1 h-4 bg-green-500 rounded-full mr-2"></div>
              Legend
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-lg bg-green-100 border border-green-200 mr-3 flex items-center justify-center text-green-700 font-bold">You</div>
                <span className="text-gray-600">Your Bookings</span>
              </div>
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-lg bg-orange-100 border border-orange-200 mr-3 flex items-center justify-center text-orange-700 font-bold">JD</div>
                <span className="text-gray-600">Others (Initials)</span>
              </div>
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 mr-3 flex items-center justify-center text-gray-400">
                  <Plus size={16} />
                </div>
                <span className="text-gray-600">Available Slot</span>
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-gray-100">
              <div className="text-xs text-gray-400 flex items-center justify-center">
                <Globe size={12} className="mr-1.5" />
                System Timezone: Kuala Lumpur (GMT+8)
              </div>
            </div>
          </div>
        </div>

        {/* Main Grid: Daily Schedule */}
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden">
          {/* Grid Header */}
          <div className="p-6 border-b border-gray-200 flex justify-between items-center bg-gray-50">
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center">
                {viewDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
                <span className="ml-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium bg-green-100 text-green-800">
                  WW {getWeekNumber(viewDate)}
                </span>
              </h2>
              <p className="text-sm text-gray-500">Protocol Enforcement Schedule</p>
            </div>
            <button 
              onClick={() => setViewDate(getTodayInMYT())} 
              className="text-sm bg-white border border-gray-300 px-3 py-1 rounded-md hover:bg-gray-50 text-gray-600 shadow-sm"
            >
              Jump to Today (MYT)
            </button>
          </div>

          {/* The Grid */}
          <div className="flex-1 overflow-auto">
            <div className="min-w-[600px]"> {/* Ensure generic scrolling on very small screens */}
              {/* Locations Header */}
              <div className="grid grid-cols-[80px_1fr_1fr_1fr] border-b border-gray-200 bg-white sticky top-0 z-10 shadow-sm">
                <div className="p-4 text-xs font-semibold text-gray-400 text-center uppercase">Time</div>
                {LOCATIONS.map(loc => (
                  <div key={loc} className="p-4 text-center border-l border-gray-100">
                    <div className="flex items-center justify-center space-x-2">
                      <MapPin size={16} className="text-green-500" />
                      <span className="font-bold text-gray-800">{loc}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Slots */}
              <div>
                {TIME_SLOTS.map((time, idx) => (
                  <div key={time} className={`grid grid-cols-[80px_1fr_1fr_1fr] group hover:bg-gray-50 ${idx % 2 === 1 ? 'border-b border-gray-100' : ''}`}>
                    <div className="p-3 text-xs text-gray-500 font-mono flex items-center justify-center border-r border-gray-100 bg-gray-50/50">
                      {time}
                    </div>
                    {LOCATIONS.map(loc => {
                      const dateStr = formatDate(viewDate);
                      const booking = bookings.find(b => b.date === dateStr && b.startTime === time && b.location === loc);
                      const isMine = booking?.userEmail === profile.email;
                      const initials = booking ? booking.userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '';

                      return (
                        <div key={loc} className="p-1 border-l border-gray-100 relative h-16">
                          {booking ? (
                            <button
                              onClick={() => openSlot(time, loc, booking)}
                              className={`w-full h-full rounded-lg text-left px-3 flex flex-col justify-center transition-all shadow-sm border
                                ${isMine 
                                  ? 'bg-green-100 border-green-200 text-green-900 hover:bg-green-200' 
                                  : 'bg-orange-50 border-orange-200 text-orange-900 hover:bg-orange-100'}`}
                            >
                              <div className="font-bold text-xs truncate flex items-center">
                                {isMine && <User size={12} className="mr-1" />}
                                {booking.userName}
                              </div>
                              <div className="text-[10px] opacity-75 truncate">{booking.userEmail}</div>
                            </button>
                          ) : (
                            <button
                              onClick={() => openSlot(time, loc, null)}
                              className="w-full h-full rounded-lg border border-dashed border-gray-200 flex items-center justify-center text-gray-300 hover:text-green-500 hover:border-green-300 hover:bg-green-50 transition-all opacity-0 group-hover:opacity-100"
                            >
                              <Plus size={20} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- Render (Main) ---

  if (loading) return <div className="h-screen flex items-center justify-center text-green-600 font-medium">Loading Scheduler...</div>;

  // Login Screen
  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center px-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
          <div className="flex justify-center mb-6">
            <div className="bg-green-600 p-4 rounded-2xl shadow-lg transform rotate-3">
              <Shield className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-center text-gray-900 mb-2">MF3 Cleanroom Scheduler</h1>
          <p className="text-center text-gray-500 mb-8">Protocol Enforcing Login</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input name="name" required className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition-all" placeholder="e.g. Dr. Jane Smith" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
              <input name="email" type="email" required className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition-all" placeholder="name@mf3.com" />
            </div>
            <button className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-md transition-colors">
              Enter Scheduler
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main App
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setViewMode('calendar')}>
            <div className="bg-green-100 p-2 rounded-lg">
              <Shield className="w-5 h-5 text-green-700" />
            </div>
            <span className="font-bold text-gray-900 tracking-tight hidden sm:inline">MF3 Scheduler</span>
          </div>
          
          <div className="flex items-center space-x-4">
            <nav className="flex space-x-1 bg-gray-100 p-1 rounded-lg">
              <button 
                onClick={() => setViewMode('calendar')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${viewMode === 'calendar' ? 'bg-white text-green-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Calendar
              </button>
              <button 
                onClick={() => setViewMode('summary')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${viewMode === 'summary' ? 'bg-white text-green-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Summary
              </button>
              <button 
                onClick={() => setViewMode('history')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${viewMode === 'history' ? 'bg-white text-green-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Logs
              </button>
            </nav>

            <div className="h-6 w-px bg-gray-200"></div>
            
            <div className="flex items-center space-x-3">
              <div className="text-right hidden sm:block">
                <div className="text-sm font-semibold text-gray-900">{profile.name}</div>
              </div>
              <button onClick={() => { setProfile(null); localStorage.removeItem(`mf3_user_${user.uid}`); }} className="text-gray-400 hover:text-red-600 transition-colors">
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Content Area */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        {renderContent()}
      </div>

      {/* Booking Modal */}
      {modalOpen && selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity" onClick={() => setModalOpen(false)} />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md transform transition-all relative z-10 overflow-hidden">
            
            {/* Modal Header */}
            <div className={`p-6 text-white ${selectedSlot.booking ? 'bg-green-600' : 'bg-gray-800'}`}>
              <h3 className="text-xl font-bold flex items-center">
                {selectedSlot.booking ? <Edit2 className="mr-2" size={20} /> : <CalendarIcon className="mr-2" size={20} />}
                {selectedSlot.booking ? 'Edit Schedule' : 'Book Slot'}
              </h3>
              <p className="text-green-100 text-sm mt-1">
                {new Date(selectedSlot.date || formatDate(viewDate)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} • {selectedSlot.time}
              </p>
            </div>

            <div className="p-6">
              {/* Location Badge */}
              <div className="flex items-center justify-center mb-6">
                <div className="bg-gray-100 rounded-full px-6 py-2 flex items-center">
                  <MapPin className="text-gray-500 mr-2" size={16} />
                  <span className="font-bold text-gray-800 text-lg">Cleanroom {selectedSlot.location}</span>
                </div>
              </div>

              {/* Status/Details */}
              {selectedSlot.booking ? (
                <div className="bg-gray-50 rounded-lg p-4 mb-4 border border-gray-100">
                  <div className="text-xs text-gray-500 uppercase font-semibold mb-1">Assigned To</div>
                  <div className="font-medium text-gray-900">{selectedSlot.booking.userName}</div>
                  <div className="text-sm text-gray-500">{selectedSlot.booking.userEmail}</div>
                </div>
              ) : (
                <div className="text-center text-gray-600 mb-6">
                  Confirm booking for 30 minutes of protocol enforcement?
                </div>
              )}

              {/* Error Message */}
              {error && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4 flex items-center">
                  <XCircle size={16} className="mr-2" /> {error}
                </div>
              )}

              {/* Actions */}
              <div className="space-y-3">
                {/* 1. If it's the Future OR Admin */}
                {(!selectedSlot.isPast || selectedSlot.isAdmin) ? (
                  <>
                    {/* Create or Update Button */}
                    {(!selectedSlot.booking || selectedSlot.isOwner || selectedSlot.isAdmin) && (
                      <button 
                        onClick={() => handleBooking(selectedSlot.booking ? 'update' : 'create')}
                        className="w-full py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold shadow-lg shadow-green-200 transition-all flex items-center justify-center"
                      >
                        <CheckCircle size={18} className="mr-2" />
                        {selectedSlot.booking ? 'Update Schedule' : 'Confirm Booking'}
                      </button>
                    )}

                    {/* Delete Button (Only if exists) */}
                    {selectedSlot.booking && (selectedSlot.isOwner || selectedSlot.isAdmin) && (
                      <button 
                        onClick={() => handleBooking('delete')}
                        className="w-full py-3 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-xl font-semibold transition-all flex items-center justify-center"
                      >
                        <Trash2 size={18} className="mr-2" />
                        Cancel Slot
                      </button>
                    )}
                  </>
                ) : (
                  <div className="text-center text-gray-400 text-sm italic py-2">
                    Past events cannot be modified.
                  </div>
                )}

                {/* Warning for non-owners */}
                {selectedSlot.booking && !selectedSlot.isOwner && !selectedSlot.isAdmin && (
                  <p className="text-xs text-center text-gray-400">
                    You can only modify your own bookings.
                  </p>
                )}

                <button onClick={() => setModalOpen(false)} className="w-full py-3 text-gray-500 hover:text-gray-800 font-medium transition-colors">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}