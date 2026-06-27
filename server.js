const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function createInitialDb() {
  const now = new Date().toISOString();
  const admin = createPasswordHash("giridharan123");
  return {
    users: [
      {
        id: crypto.randomUUID(),
        name: "Giridharan",
        email: "giridharan@example.com",
        passwordHash: admin.hash,
        passwordSalt: admin.salt,
        createdAt: now
      }
    ],
    posts: [
      {
        id: crypto.randomUUID(),
        title: "Welcome to Giridharan's Blog Platform",
        content:
          "This project demonstrates user authentication, RESTful APIs, blog post management, comments, and JSON database integration using only Node.js built-in modules.",
        authorId: null,
        authorName: "Giridharan",
        createdAt: now,
        updatedAt: now
      }
    ],
    comments: []
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(createInitialDb(), null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function createPasswordHash(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const attempted = createPasswordHash(password, user.passwordSalt).hash;
  return crypto.timingSafeEqual(Buffer.from(attempted), Buffer.from(user.passwordHash));
}

function encodeToken(payload) {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeToken(token) {
  try {
    return JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function signToken(user) {
  const payload = {
    userId: user.id,
    email: user.email,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const body = encodeToken(payload);
  const secret = process.env.SESSION_SECRET || "local-development-secret";
  const signature = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

function getTokenUser(req, db) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const secret = process.env.SESSION_SECRET || "local-development-secret";
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;

  const payload = decodeToken(body);
  if (!payload || payload.exp < Date.now()) return null;
  return db.users.find((user) => user.id === payload.userId) || null;
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}

function postWithComments(post, db) {
  return {
    ...post,
    comments: db.comments
      .filter((comment) => comment.postId === post.id)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  };
}

function requireFields(body, fields) {
  return fields.filter((field) => !String(body[field] || "").trim());
}

async function handleApi(req, res, pathname) {
  const db = readDb();
  const user = getTokenUser(req, db);

  try {
    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, { status: "ok", project: "Blog Platform with Comments" });
    }

    if (req.method === "POST" && pathname === "/api/auth/register") {
      const body = await parseBody(req);
      const missing = requireFields(body, ["name", "email", "password"]);
      if (missing.length) return sendJson(res, 400, { error: `Missing: ${missing.join(", ")}` });
      if (String(body.password).length < 6) {
        return sendJson(res, 400, { error: "Password must be at least 6 characters." });
      }

      const email = String(body.email).trim().toLowerCase();
      if (db.users.some((existing) => existing.email === email)) {
        return sendJson(res, 409, { error: "An account with this email already exists." });
      }

      const password = createPasswordHash(String(body.password));
      const newUser = {
        id: crypto.randomUUID(),
        name: String(body.name).trim(),
        email,
        passwordHash: password.hash,
        passwordSalt: password.salt,
        createdAt: new Date().toISOString()
      };
      db.users.push(newUser);
      writeDb(db);
      return sendJson(res, 201, { user: publicUser(newUser), token: signToken(newUser) });
    }

    if (req.method === "POST" && pathname === "/api/auth/login") {
      const body = await parseBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const found = db.users.find((existing) => existing.email === email);
      if (!found || !verifyPassword(String(body.password || ""), found)) {
        return sendJson(res, 401, { error: "Invalid email or password." });
      }
      return sendJson(res, 200, { user: publicUser(found), token: signToken(found) });
    }

    if (req.method === "GET" && pathname === "/api/auth/me") {
      if (!user) return sendJson(res, 401, { error: "Authentication required." });
      return sendJson(res, 200, { user: publicUser(user) });
    }

    if (req.method === "GET" && pathname === "/api/posts") {
      const posts = db.posts
        .map((post) => postWithComments(post, db))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return sendJson(res, 200, { posts });
    }

    if (req.method === "POST" && pathname === "/api/posts") {
      if (!user) return sendJson(res, 401, { error: "Authentication required." });
      const body = await parseBody(req);
      const missing = requireFields(body, ["title", "content"]);
      if (missing.length) return sendJson(res, 400, { error: `Missing: ${missing.join(", ")}` });

      const now = new Date().toISOString();
      const post = {
        id: crypto.randomUUID(),
        title: String(body.title).trim(),
        content: String(body.content).trim(),
        authorId: user.id,
        authorName: user.name,
        createdAt: now,
        updatedAt: now
      };
      db.posts.push(post);
      writeDb(db);
      return sendJson(res, 201, { post: postWithComments(post, db) });
    }

    const postMatch = pathname.match(/^\/api\/posts\/([^/]+)$/);
    if (postMatch && (req.method === "PUT" || req.method === "DELETE")) {
      if (!user) return sendJson(res, 401, { error: "Authentication required." });
      const post = db.posts.find((item) => item.id === postMatch[1]);
      if (!post) return sendJson(res, 404, { error: "Post not found." });
      if (post.authorId !== user.id) {
        return sendJson(res, 403, { error: "You can only change your own posts." });
      }

      if (req.method === "DELETE") {
        db.posts = db.posts.filter((item) => item.id !== post.id);
        db.comments = db.comments.filter((comment) => comment.postId !== post.id);
        writeDb(db);
        return sendJson(res, 200, { deleted: true });
      }

      const body = await parseBody(req);
      const missing = requireFields(body, ["title", "content"]);
      if (missing.length) return sendJson(res, 400, { error: `Missing: ${missing.join(", ")}` });
      post.title = String(body.title).trim();
      post.content = String(body.content).trim();
      post.updatedAt = new Date().toISOString();
      writeDb(db);
      return sendJson(res, 200, { post: postWithComments(post, db) });
    }

    const commentMatch = pathname.match(/^\/api\/posts\/([^/]+)\/comments$/);
    if (commentMatch && req.method === "POST") {
      if (!user) return sendJson(res, 401, { error: "Authentication required." });
      const post = db.posts.find((item) => item.id === commentMatch[1]);
      if (!post) return sendJson(res, 404, { error: "Post not found." });

      const body = await parseBody(req);
      const missing = requireFields(body, ["content"]);
      if (missing.length) return sendJson(res, 400, { error: `Missing: ${missing.join(", ")}` });

      const comment = {
        id: crypto.randomUUID(),
        postId: post.id,
        content: String(body.content).trim(),
        authorId: user.id,
        authorName: user.name,
        createdAt: new Date().toISOString()
      };
      db.comments.push(comment);
      writeDb(db);
      return sendJson(res, 201, { comment });
    }

    return sendJson(res, 404, { error: "API route not found." });
  } catch (error) {
    return sendJson(res, 400, { error: error.message || "Request failed." });
  }
}

function serveStatic(req, res, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      return res.end("<h1>404</h1><p>Page not found.</p>");
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    return handleApi(req, res, url.pathname);
  }
  return serveStatic(req, res, url.pathname);
});

ensureDb();
server.listen(PORT, () => {
  console.log(`Blog Platform running at http://localhost:${PORT}`);
  console.log("Demo login: giridharan@example.com / giridharan123");
});
