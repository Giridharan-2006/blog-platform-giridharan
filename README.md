# Blog Platform with Comments

Built for **Giridharan**, Computer Science and Engineering student.

## Features

- User registration, login, and token-based authentication
- Create, edit, and delete blog posts
- Comment section for user interaction
- RESTful API endpoints
- JSON file database integration
- Responsive frontend UI

## Run the Project

```bash
npm start
```

Open:

```text
http://localhost:3000
```

Demo account:

```text
Email: giridharan@example.com
Password: giridharan123
```

## API Routes

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login and receive a token |
| GET | `/api/auth/me` | Get current authenticated user |
| GET | `/api/posts` | List blog posts with comments |
| POST | `/api/posts` | Create a post |
| PUT | `/api/posts/:id` | Edit your own post |
| DELETE | `/api/posts/:id` | Delete your own post |
| POST | `/api/posts/:id/comments` | Add a comment |

## Project Structure

```text
blog-platform-giridharan/
  server.js
  package.json
  data/db.json
  public/
    index.html
    styles.css
    app.js
```

The database file is created automatically when the server starts.
