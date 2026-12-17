// Set this to your deployed Cloudflare Worker URL, e.g. https://hr-policy-buddy.<your-subdomain>.workers.dev
const API_BASE = "https://hr-policy-buddy-api.nasreen90-khan.workers.dev";

const $ = (id) => document.getElementById(id);
const messages = $("messages");
let adminToken = null;

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

function addMessage(text, who = "bot", sources = []) {
  const wrap = document.createElement("div");
  wrap.className = `message ${who}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  wrap.appendChild(bubble);
  if (sources.length) {
    const source = document.createElement("div");
    source.className = "sources";
    source.innerHTML = "<strong>Policy source:</strong> ";
    source.appendChild(document.createTextNode(sources.join(" · ")));
    wrap.appendChild(source);
  }
  messages.appendChild(wrap);
  messages.scrollTop = messages.scrollHeight;
}

function apiUrl(path) {
  if (!API_BASE || API_BASE.includes("YOUR_CLOUDFLARE")) throw new Error("The website isn't connected yet. Please add your Cloudflare Worker URL in app.js.");
  return API_BASE.replace(/\/$/, "") + path;
}
async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(apiUrl(path), { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

$("chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  $("question").value = "";
  addMessage(question, "user");
  const send = document.querySelector(".send-button");
  send.disabled = true;
  const waiting = document.createElement("div");
  waiting.className = "message bot";
  waiting.innerHTML = '<div class="bubble">One sec, let me check the approved policies…</div>';
  messages.appendChild(waiting);
  messages.scrollTop = messages.scrollHeight;
  try {
    const result = await api("/api/chat", { method: "POST", body: JSON.stringify({ question }) });
    waiting.remove();
    addMessage(result.answer || "I couldn't find that in the approved policies. Please ask your amazing HR team. 😊", "bot", result.sources || []);
  } catch (error) {
    waiting.remove();
    addMessage(error.message.includes("isn't connected") ? error.message : "Sorry, I couldn't reach the policy service just now. Please try again in a moment, or ask your amazing HR team. 💛", "bot");
    console.error(error);
  } finally {
    send.disabled = false;
    $("question").focus();
  }
});
document.querySelectorAll(".suggestion").forEach(button => button.addEventListener("click", () => {
  $("question").value = button.textContent;
  $("question").focus();
}));

$("adminOpen").addEventListener("click", () => {
  $("adminModal").classList.remove("hidden");
  $("loginError").textContent = "";
});
$("adminClose").addEventListener("click", closeAdmin);
$("adminModal").addEventListener("click", e => { if (e.target === $("adminModal")) closeAdmin(); });
function closeAdmin() { $("adminModal").classList.add("hidden"); }

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginError").textContent = "";
  try {
    const result = await api("/api/login", { method: "POST", body: JSON.stringify({ password: $("adminPassword").value }) });
    adminToken = result.token;
    $("adminPassword").value = "";
    $("loginForm").classList.add("hidden");
    $("adminPanel").classList.remove("hidden");
    await loadPolicies();
  } catch (error) { $("loginError").textContent = error.message || "Couldn't sign in."; }
});

async function extractText(file) {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "pdf") {
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    let text = "";
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      text += content.items.map(item => item.str).join(" ") + "\n";
    }
    return text;
  }
  if (ext === "docx") {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return result.value;
  }
  throw new Error("Please upload a PDF or DOCX file.");
}

$("uploadForm").addEventListener("submit", async e => {
  e.preventDefault();
  const file = $("policyFile").files[0];
  const name = $("policyName").value.trim();
  const version = $("policyVersion").value.trim();
  const status = $("uploadStatus");
  status.textContent = "Reading your document…";
  try {
    if (!file) throw new Error("Choose a policy file first.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Please keep each file under 8 MB.");
    const text = await extractText(file);
    if (text.trim().length < 80) throw new Error("I couldn't extract enough text. If this is a scanned PDF, please OCR it first and upload a text-searchable PDF.");
    if (text.length > 180000) throw new Error("This policy is too long for Version 1 (maximum extracted text is 180,000 characters). Split it into smaller policy documents.");
    status.textContent = "Uploading and saving…";
    await api("/api/policies", { method: "POST", body: JSON.stringify({ name, version, filename: file.name, text }) });
    status.textContent = "Policy uploaded successfully. It is now available to the chatbot.";
    $("uploadForm").reset();
    await loadPolicies();
  } catch (error) {
    status.textContent = error.message;
    status.style.color = "#c43b52";
  }
});

async function loadPolicies() {
  const list = $("policyList");
  list.innerHTML = '<p class="muted small">Loading policies…</p>';
  try {
    const result = await api("/api/policies");
    if (!result.policies.length) {
      list.innerHTML = '<p class="muted small">No policies uploaded yet. Add your first approved policy above.</p>';
      return;
    }
    list.replaceChildren();
    result.policies.forEach(policy => {
      const row = document.createElement("div");
      row.className = "policy-row";
      const icon = document.createElement("div"); icon.className = "policy-icon"; icon.textContent = "▤";
      const meta = document.createElement("div"); meta.className = "policy-meta";
      const title = document.createElement("strong"); title.textContent = policy.name;
      const detail = document.createElement("small"); detail.textContent = `${policy.filename} · ${policy.version || "No version"} · ${new Date(policy.updatedAt).toLocaleDateString()}`;
      meta.append(title, detail);
      const del = document.createElement("button"); del.className = "delete-button"; del.textContent = "Remove";
      del.addEventListener("click", async () => {
        if (!confirm(`Remove "${policy.name}" from the approved policy library?`)) return;
        try { await api(`/api/policies/${encodeURIComponent(policy.id)}`, { method: "DELETE" }); await loadPolicies(); }
        catch (error) { alert(error.message); }
      });
      row.append(icon, meta, del); list.appendChild(row);
    });
  } catch (error) { list.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
$("refreshPolicies").addEventListener("click", loadPolicies);
$("logout").addEventListener("click", () => {
  adminToken = null;
  $("adminPanel").classList.add("hidden");
  $("loginForm").classList.remove("hidden");
  $("loginError").textContent = "You have signed out.";
});
