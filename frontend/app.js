const API_URL = "http://192.168.0.44:5000/api";
let currentUser = JSON.parse(localStorage.getItem("ucms_user")) || null;

// Initialize UI
window.onload = () => {
  if (currentUser) showDashboard();
};

// Register
document.getElementById("register-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    student_id: document.getElementById("reg-id").value,
    full_name: document.getElementById("reg-name").value,
    email: document.getElementById("reg-email").value,
    department: document.getElementById("reg-dept").value,
    password: document.getElementById("reg-pass").value
  };
  const res = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  alert(data.message || data.error);
  if (res.ok) e.target.reset();
};

// Login
document.getElementById("login-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    email: document.getElementById("login-email").value,
    password: document.getElementById("login-password").value
  };
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    currentUser = data.user;
    localStorage.setItem("ucms_user", JSON.stringify(currentUser));
    showDashboard();
  } else {
    alert(data.error);
  }
};

function logout() {
  localStorage.removeItem("ucms_user");
  location.reload();
}

async function showDashboard() {
  document.getElementById("auth-section").classList.add("hidden");
  document.getElementById("dashboard-section").classList.remove("hidden");
  document.getElementById("user-nav").classList.remove("hidden");
  document.getElementById("nav-user-name").innerText = `${currentUser.full_name} (${currentUser.student_id})`;

  await loadClubsAndMemberships();
  await loadNotices();
  await loadEvents();
}

async function loadClubsAndMemberships() {
  const [clubsRes, myMemRes, allMemRes] = await Promise.all([
    fetch(`${API_URL}/clubs`),
    fetch(`${API_URL}/clubs/memberships?user_id=${currentUser.id}`),
    fetch(`${API_URL}/clubs/memberships`)
  ]);
  const clubs = await clubsRes.json();
  const myMems = await myMemRes.json();
  const allMems = await allMemRes.json();

  // Populate club dropdowns for Executive forms
  const options = clubs.map(c => `<option value="${c._id}">${c.club_name}</option>`).join("");
  document.getElementById("notice-club").innerHTML = options;
  document.getElementById("event-club").innerHTML = options;

  // Render Clubs Grid
  document.getElementById("clubs-grid").innerHTML = clubs.map(c => {
    const mem = myMems.find(m => m.club_id._id === c._id);
    const btn = mem
      ? `<span class="inline-block mt-2 px-3 py-1 text-xs font-bold rounded bg-amber-100 text-amber-800">Status: ${mem.status}</span>`
      : `<button onclick="applyClub('${c._id}')" class="mt-3 bg-indigo-600 text-white px-3 py-1.5 rounded text-sm">Apply to Join</button>`;
    return `
      <div class="border p-4 rounded-lg bg-slate-50">
        <span class="text-xs font-semibold text-indigo-600">${c.category}</span>
        <h3 class="font-bold text-base">${c.club_name}</h3>
        <p class="text-xs text-slate-600 mt-1">${c.description}</p>
        ${btn}
      </div>`;
  }).join("");

  // Render Pending Applications for Executive Review
  const pending = allMems.filter(m => m.status === "PENDING");
  document.getElementById("pending-apps").innerHTML = pending.length === 0
    ? `<p class="text-sm text-slate-500">No pending applications.</p>`
    : pending.map(m => `
      <div class="flex justify-between items-center border p-3 rounded">
        <span class="text-sm"><strong>${m.user_id.full_name}</strong> (${m.user_id.student_id}) applied to <strong>${m.club_id.club_name}</strong></span>
        <div class="space-x-2">
          <button onclick="decideApp('${m._id}', 'APPROVED')" class="bg-emerald-600 text-white px-3 py-1 rounded text-xs">Approve</button>
          <button onclick="decideApp('${m._id}', 'REJECTED')" class="bg-rose-600 text-white px-3 py-1 rounded text-xs">Reject</button>
        </div>
      </div>`).join("");
}

async function applyClub(club_id) {
  const res = await fetch(`${API_URL}/clubs/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, club_id })
  });
  const data = await res.json();
  alert(data.message || data.error);
  loadClubsAndMemberships();
}

async function decideApp(id, status) {
  await fetch(`${API_URL}/clubs/memberships/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  loadClubsAndMemberships();
  loadNotices();
}

async function loadNotices() {
  const res = await fetch(`${API_URL}/clubs/notices?user_id=${currentUser.id}`);
  const notices = await res.json();
  document.getElementById("notices-list").innerHTML = notices.length === 0
    ? `<p class="text-sm text-slate-500">No notices available yet.</p>`
    : notices.map(n => `
      <div class="border-l-4 ${n.is_member_only ? 'border-amber-500 bg-amber-50' : 'border-indigo-500 bg-slate-50'} p-3 rounded">
        <div class="flex justify-between text-xs font-semibold">
          <span>${n.club_id.club_name}</span>
          <span>${n.is_member_only ? 'MEMBER-ONLY' : 'PUBLIC'}</span>
        </div>
        <h4 class="font-bold text-sm mt-1">${n.title}</h4>
        <p class="text-sm text-slate-700">${n.content}</p>
      </div>`).join("");
}

document.getElementById("notice-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    club_id: document.getElementById("notice-club").value,
    title: document.getElementById("notice-title").value,
    content: document.getElementById("notice-content").value,
    is_member_only: document.getElementById("notice-member-only").checked,
    posted_by: currentUser.id
  };
  const res = await fetch(`${API_URL}/clubs/notices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (res.ok) {
    e.target.reset();
    loadNotices();
  }
};

async function loadEvents() {
  const res = await fetch(`${API_URL}/events`);
  const events = await res.json();
  document.getElementById("events-list").innerHTML = events.length === 0
    ? `<p class="text-sm text-slate-500">No upcoming events.</p>`
    : events.map(ev => {
      const myRec = ev.registration_records.find(r => r.user_id === currentUser.id);
      return `
        <div class="border p-4 rounded-lg flex flex-wrap justify-between items-center gap-3">
          <div>
            <span class="text-xs font-bold text-indigo-600">${ev.club_id.club_name}</span>
            <h4 class="font-bold">${ev.title}</h4>
            <p class="text-xs text-slate-600">${new Date(ev.date_time).toLocaleString()} • Venue: ${ev.venue} • Registered: ${ev.registration_records.length}/${ev.capacity}</p>
          </div>
          <div class="space-x-2">
            ${!myRec
              ? `<button onclick="rsvpEvent('${ev._id}')" class="bg-indigo-600 text-white px-3 py-1.5 rounded text-xs">Register / RSVP</button>`
              : `<span class="text-xs font-semibold text-emerald-700">Registered (${myRec.attended_status ? 'Attended' : 'Pending Check-in'})</span>
                 ${!myRec.attended_status ? `<button onclick="markAttended('${ev._id}')" class="bg-slate-700 text-white px-2.5 py-1 rounded text-xs">Exec: Mark Attended</button>` : ''}`
            }
          </div>
        </div>`;
    }).join("");
}

document.getElementById("event-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    club_id: document.getElementById("event-club").value,
    title: document.getElementById("event-title").value,
    date_time: document.getElementById("event-date").value,
    venue: document.getElementById("event-venue").value,
    capacity: Number(document.getElementById("event-capacity").value)
  };
  const res = await fetch(`${API_URL}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (res.ok) {
    e.target.reset();
    loadEvents();
  }
};

async function rsvpEvent(id) {
  const res = await fetch(`${API_URL}/events/${id}/rsvp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  alert(data.message || data.error);
  loadEvents();
}

async function markAttended(id) {
  await fetch(`${API_URL}/events/${id}/attendance`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, attended_status: true, role: "Active Participant" })
  });
  loadEvents();
}

function downloadPDF() {
  window.open(`${API_URL}/events/portfolio/${currentUser.id}`, "_blank");
}