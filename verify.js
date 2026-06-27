const { spawn } = require("child_process");

const base = "http://localhost:3100";
const server = spawn(process.execPath, ["server.js"], {
  cwd: __dirname,
  env: { ...process.env, PORT: "3100" },
  stdio: ["ignore", "pipe", "pipe"]
});

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `${response.status} ${response.statusText}`);
  return data;
}

async function main() {
  await wait(900);
  const health = await request("/api/health");
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "giridharan@example.com", password: "giridharan123" })
  });
  const auth = { Authorization: `Bearer ${login.token}` };
  const stamp = new Date().toISOString();
  const post = await request("/api/posts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      title: `Verification Post ${stamp}`,
      content: "Created through the REST API verification script."
    })
  });
  const comment = await request(`/api/posts/${post.post.id}/comments`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ content: "Comment endpoint verified." })
  });
  const feed = await request("/api/posts");

  console.log(
    JSON.stringify(
      {
        health: health.status,
        login: Boolean(login.token),
        createdPost: post.post.title,
        createdComment: comment.comment.content,
        postCount: feed.posts.length
      },
      null,
      2
    )
  );
}

main()
  .then(() => {
    server.kill();
  })
  .catch((error) => {
    server.kill();
    console.error(error.message);
    process.exit(1);
  });
