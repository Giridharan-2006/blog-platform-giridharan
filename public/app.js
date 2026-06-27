const state = {
  token: localStorage.getItem("blogToken") || "",
  user: JSON.parse(localStorage.getItem("blogUser") || "null"),
  posts: [],
  editingPostId: null
};

const postsEl = document.querySelector("#posts");
const sessionLabel = document.querySelector("#sessionLabel");
const logoutBtn = document.querySelector("#logoutBtn");
const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const authMessage = document.querySelector("#authMessage");
const postForm = document.querySelector("#postForm");
const postMessage = document.querySelector("#postMessage");
const editorTitle = document.querySelector("#editorTitle");
const cancelEditBtn = document.querySelector("#cancelEditBtn");
const refreshBtn = document.querySelector("#refreshBtn");

function setMessage(element, text, type = "") {
  element.textContent = text;
  element.className = `message ${type}`.trim();
}

function authHeaders() {
  return state.token ? { Authorization: `Bearer ${state.token}` } : {};
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function saveSession(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem("blogUser", JSON.stringify(user));
  localStorage.setItem("blogToken", token);
  updateSessionUi();
}

function clearSession() {
  state.user = null;
  state.token = "";
  localStorage.removeItem("blogUser");
  localStorage.removeItem("blogToken");
  updateSessionUi();
}

function updateSessionUi() {
  if (state.user) {
    sessionLabel.textContent = state.user.name;
    logoutBtn.classList.remove("hidden");
    postForm.querySelector("button").disabled = false;
  } else {
    sessionLabel.textContent = "Guest";
    logoutBtn.classList.add("hidden");
    postForm.querySelector("button").disabled = true;
  }
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function renderPosts() {
  if (!state.posts.length) {
    postsEl.innerHTML = '<div class="empty">No posts yet. Login and publish the first one.</div>';
    return;
  }

  postsEl.innerHTML = state.posts
    .map((post) => {
      const ownPost = state.user && post.authorId === state.user.id;
      const comments = post.comments
        .map(
          (comment) => `
            <div class="comment">
              <p>${escapeHtml(comment.content)}</p>
              <small>${escapeHtml(comment.authorName)} - ${formatDate(comment.createdAt)}</small>
            </div>
          `
        )
        .join("");

      return `
        <article class="post" data-post-id="${post.id}">
          <div class="post-body">
            <div class="post-top">
              <div>
                <h3>${escapeHtml(post.title)}</h3>
                <p class="post-meta">By ${escapeHtml(post.authorName)} - ${formatDate(post.createdAt)}</p>
              </div>
              ${
                ownPost
                  ? `<div class="actions">
                      <button class="ghost" data-action="edit" type="button">Edit</button>
                      <button class="ghost danger" data-action="delete" type="button">Delete</button>
                    </div>`
                  : ""
              }
            </div>
            <p class="post-content">${escapeHtml(post.content)}</p>
          </div>
          <div class="comments">
            <h4>Comments (${post.comments.length})</h4>
            <div class="comment-list">${comments || "<p class=\"post-meta\">No comments yet.</p>"}</div>
            <form class="comment-form" data-post-id="${post.id}">
              <input name="content" placeholder="Add a comment" ${state.user ? "" : "disabled"} required />
              <button type="submit" ${state.user ? "" : "disabled"}>Comment</button>
            </form>
          </div>
        </article>
      `;
    })
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadPosts() {
  const data = await api("/api/posts");
  state.posts = data.posts;
  renderPosts();
}

function resetEditor() {
  state.editingPostId = null;
  editorTitle.textContent = "New Blog Post";
  postForm.reset();
  postForm.querySelector("button").textContent = "Publish Post";
  cancelEditBtn.classList.add("hidden");
}

document.querySelectorAll("[data-auth-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => tab.classList.remove("active"));
    button.classList.add("active");
    const mode = button.dataset.authTab;
    loginForm.classList.toggle("hidden", mode !== "login");
    registerForm.classList.toggle("hidden", mode !== "register");
    setMessage(authMessage, "");
  });
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(formValues(loginForm))
    });
    saveSession(data.user, data.token);
    setMessage(authMessage, "Logged in successfully.", "success");
    await loadPosts();
  } catch (error) {
    setMessage(authMessage, error.message, "error");
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const data = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(formValues(registerForm))
    });
    saveSession(data.user, data.token);
    registerForm.reset();
    setMessage(authMessage, "Account created and logged in.", "success");
    await loadPosts();
  } catch (error) {
    setMessage(authMessage, error.message, "error");
  }
});

logoutBtn.addEventListener("click", () => {
  clearSession();
  resetEditor();
  setMessage(authMessage, "Logged out.", "success");
  renderPosts();
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.user) {
    setMessage(postMessage, "Please login before publishing.", "error");
    return;
  }

  const values = formValues(postForm);
  const path = state.editingPostId ? `/api/posts/${state.editingPostId}` : "/api/posts";
  const method = state.editingPostId ? "PUT" : "POST";

  try {
    await api(path, { method, body: JSON.stringify(values) });
    setMessage(postMessage, state.editingPostId ? "Post updated." : "Post published.", "success");
    resetEditor();
    await loadPosts();
  } catch (error) {
    setMessage(postMessage, error.message, "error");
  }
});

postsEl.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const postEl = button.closest(".post");
  const post = state.posts.find((item) => item.id === postEl.dataset.postId);
  if (!post) return;

  if (button.dataset.action === "edit") {
    state.editingPostId = post.id;
    editorTitle.textContent = "Edit Blog Post";
    postForm.title.value = post.title;
    postForm.content.value = post.content;
    postForm.querySelector("button").textContent = "Update Post";
    cancelEditBtn.classList.remove("hidden");
    postForm.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (button.dataset.action === "delete") {
    const confirmed = confirm(`Delete "${post.title}"?`);
    if (!confirmed) return;
    try {
      await api(`/api/posts/${post.id}`, { method: "DELETE" });
      await loadPosts();
    } catch (error) {
      alert(error.message);
    }
  }
});

postsEl.addEventListener("submit", async (event) => {
  const form = event.target.closest(".comment-form");
  if (!form) return;
  event.preventDefault();

  try {
    await api(`/api/posts/${form.dataset.postId}/comments`, {
      method: "POST",
      body: JSON.stringify(formValues(form))
    });
    form.reset();
    await loadPosts();
  } catch (error) {
    alert(error.message);
  }
});

cancelEditBtn.addEventListener("click", resetEditor);
refreshBtn.addEventListener("click", loadPosts);

updateSessionUi();
loadPosts().catch((error) => {
  postsEl.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
});
