import type { Express } from "express";
import { MemoryStore } from "express-session";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, handleErrors } from "../server/app";
import { DbStorage } from "../server/db";
import { MemStorage, type IStorage } from "../server/storage";

// The same tests run against both storages, so they can't drift apart.
// PostgreSQL is included when TEST_DATABASE_URL points at a database that may be wiped.
const databaseUrl = process.env.TEST_DATABASE_URL;
let pool: pg.Pool | undefined;

async function emptyDatabase(): Promise<IStorage> {
  pool ??= new pg.Pool({ connectionString: databaseUrl });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  return DbStorage.connect(pool);
}

const storages: [string, () => Promise<IStorage>][] = [["memory", async () => new MemStorage()]];
if (databaseUrl) storages.push(["PostgreSQL", emptyDatabase]);

afterAll(() => pool?.end());

function start(storage: IStorage, authAttempts = 1000): Express {
  const app = createApp({ storage, sessionStore: new MemoryStore(), sessionSecret: "test", authAttempts });
  app.use(handleErrors);
  return app;
}

const signUp = (username: string, more = {}) => ({
  username,
  email: `${username}@example.com`,
  firstName: username,
  password: "correct horse",
  confirmPassword: "correct horse",
  ...more,
});

const question = {
  title: "How does quicksort pick a pivot?",
  description: "I understand the partition step but not how to choose the pivot well.",
  subjectId: 1,
};

describe.each(storages)("API with %s storage", (_name, open) => {
  let app: Express;
  const people: Record<string, ReturnType<typeof request.agent>> = {};
  const points = async (name: string) => (await people[name].get("/api/user")).body.rewardPoints;

  beforeAll(async () => {
    app = start(await open());
    for (const name of ["asha", "ben", "chen"]) {
      people[name] = request.agent(app);
      await people[name].post("/api/register").send(signUp(name)).expect(201);
    }
  });

  describe("accounts", () => {
    it("never returns the password hash", async () => {
      const login = await request(app).post("/api/login").send({ username: "asha", password: "correct horse" });
      expect(login.status).toBe(200);
      expect(login.body.username).toBe("asha");
      expect(login.body).not.toHaveProperty("password");
      expect((await people.asha.get("/api/user")).body).not.toHaveProperty("password");
    });

    it("rejects a wrong password and an unknown user with the same message", async () => {
      const wrong = await request(app).post("/api/login").send({ username: "asha", password: "nope" });
      const unknown = await request(app).post("/api/login").send({ username: "nobody", password: "nope" });
      expect([wrong.status, unknown.status]).toEqual([401, 401]);
      expect(wrong.body).toEqual(unknown.body);
    });

    it("treats usernames and emails that differ only in case as taken", async () => {
      await request(app).post("/api/register").send(signUp("ASHA", { email: "new@example.com" })).expect(409);
      await request(app).post("/api/register").send(signUp("asha2", { email: "Asha@Example.com" })).expect(409);
    });

    it.each([
      ["a short password", { password: "short", confirmPassword: "short" }],
      ["passwords that differ", { confirmPassword: "something else" }],
      ["a broken email", { email: "not-an-email" }],
      ["a username with spaces", { username: "two words" }],
    ])("rejects %s", async (_case, change) => {
      const response = await request(app).post("/api/register").send(signUp("dora", change));
      expect(response.status).toBe(400);
      expect(response.body.message).toEqual(expect.any(String));
    });

    it("ignores fields people may not set themselves", async () => {
      const response = await request(app).post("/api/register").send(signUp("eve", { rewardPoints: 9999, id: 1 }));
      expect(response.status).toBe(201);
      expect(response.body.rewardPoints).toBe(0);
    });

    it("lets people edit their profile", async () => {
      const response = await people.asha.patch("/api/user").send({ firstName: "Asha", college: "TIU", rewardPoints: 50 });
      expect(response.body).toMatchObject({ firstName: "Asha", college: "TIU", rewardPoints: 0 });
    });

    it("signs out", async () => {
      const visitor = request.agent(app);
      await visitor.post("/api/login").send({ username: "asha", password: "correct horse" }).expect(200);
      await visitor.post("/api/logout").expect(200);
      expect((await visitor.get("/api/user")).body).toBeNull();
      await visitor.get("/api/dashboard").expect(401);
    });
  });

  describe("questions", () => {
    let id: number;
    let answerId: number;

    it("needs an account to ask", async () => {
      await request(app).post("/api/questions").send(question).expect(401);
    });

    it("explains what is wrong with a question", async () => {
      const short = await people.asha.post("/api/questions").send({ ...question, title: "Why?" });
      expect(short.status).toBe(400);
      expect(short.body.message).toBe("Title must be at least 10 characters");
      await people.asha.post("/api/questions").send({ ...question, subjectId: 999 }).expect(400);
    });

    it("saves a question and counts it", async () => {
      const created = await people.asha.post("/api/questions").send({ ...question, isResolved: true, userId: 2 });
      expect(created.status).toBe(201);
      expect(created.body.isResolved).toBe(false);
      id = created.body.id;
      const page = await request(app).get(`/api/questions/${id}`);
      expect(page.body).toMatchObject({
        title: question.title,
        answers: [],
        author: { username: "asha" },
        subject: { name: "Computer Science" },
      });
      expect(page.body.author).not.toHaveProperty("email");
      expect((await people.asha.get("/api/user")).body.totalQuestions).toBe(1);
    });

    it("finds questions by text and by subject", async () => {
      await people.ben
        .post("/api/questions")
        .send({ title: "What is 50% of a mole?", description: "Working through a chemistry worksheet.", subjectId: 3 })
        .expect(201);
      const titles = async (query: object) =>
        (await request(app).get("/api/questions").query(query)).body.map((q: { title: string }) => q.title);
      expect(await titles({})).toEqual(["What is 50% of a mole?", question.title]);
      expect(await titles({ search: "QUICKSORT" })).toEqual([question.title]);
      expect(await titles({ search: "%" })).toEqual(["What is 50% of a mole?"]);
      expect(await titles({ subject: 3 })).toEqual(["What is 50% of a mole?"]);
      expect(await titles({ limit: 1, offset: 1 })).toEqual([question.title]);
      expect(await titles({ limit: "lots" })).toHaveLength(2);
    });

    it("counts one view per reader, and none for the author", async () => {
      await people.asha.get(`/api/questions/${id}`);
      await people.ben.get(`/api/questions/${id}`);
      const again = await people.ben.get(`/api/questions/${id}`);
      expect(again.body.viewCount).toBe(1);
    });

    it("gives points for helping others, not for answering yourself", async () => {
      await people.asha.post(`/api/questions/${id}/answers`).send({ content: "I'll try the middle one." }).expect(201);
      expect(await points("asha")).toBe(0);
      const answer = await people.ben
        .post(`/api/questions/${id}/answers`)
        .send({ content: "Take the median of the first, middle and last." });
      expect(answer.status).toBe(201);
      answerId = answer.body.id;
      expect(await points("ben")).toBe(10);
      expect((await request(app).get(`/api/questions/${id}`)).body.answersCount).toBe(2);
    });

    it("lets only the author accept an answer, once", async () => {
      await people.ben.post(`/api/questions/${id}/accept`).send({ answerId }).expect(403);
      await people.asha.post(`/api/questions/${id}/accept`).send({ answerId: 999 }).expect(409);
      await people.asha.post(`/api/questions/${id}/accept`).send({ answerId }).expect(200);
      await people.asha.post(`/api/questions/${id}/accept`).send({ answerId }).expect(409);
      expect(await points("ben")).toBe(25);
      const page = await request(app).get(`/api/questions/${id}`);
      expect(page.body.isResolved).toBe(true);
      expect(page.body.answers[0]).toMatchObject({ id: answerId, isAccepted: true, author: { username: "ben" } });
    });

    it("lists your own questions and answers", async () => {
      expect((await people.asha.get("/api/me/questions")).body).toHaveLength(1);
      const answers = await people.ben.get("/api/me/answers");
      expect(answers.body).toMatchObject([{ question: { id, title: question.title } }]);
    });

    it("answers 404 for questions that don't exist", async () => {
      for (const missing of ["999", "abc", "99999999999999"]) {
        await request(app).get(`/api/questions/${missing}`).expect(404);
      }
      await people.ben.post("/api/questions/999/answers").send({ content: "Hello, anyone there?" }).expect(404);
    });
  });

  describe("live help", () => {
    const meetingUrl = "https://meet.example.com/abc";
    let id: number;

    it("shows the meeting link only to the two people in the session", async () => {
      const created = await people.asha
        .post("/api/live-help")
        .send({ title: "Stuck on recursion", subjectId: 1, isUrgent: true });
      expect(created.status).toBe(201);
      id = created.body.id;
      await people.asha.post(`/api/live-help/${id}/offer`).send({ meetingUrl }).expect(403);
      await people.ben.post(`/api/live-help/${id}/offer`).send({ meetingUrl: "javascript:alert(1)" }).expect(400);
      await people.ben.post(`/api/live-help/${id}/offer`).send({ meetingUrl }).expect(200);
      await people.chen.post(`/api/live-help/${id}/offer`).send({ meetingUrl }).expect(409);

      const linkFor = async (name: string) => (await people[name].get("/api/live-help")).body[0].meetingUrl;
      expect(await linkFor("asha")).toBe(meetingUrl);
      expect(await linkFor("ben")).toBe(meetingUrl);
      expect(await linkFor("chen")).toBeNull();
      await request(app).get("/api/live-help").expect(401);
    });

    it("rewards the helper once, when the person who asked closes it", async () => {
      await people.ben.post(`/api/live-help/${id}/close`).expect(403);
      expect((await people.asha.post(`/api/live-help/${id}/close`)).body.status).toBe("completed");
      await people.asha.post(`/api/live-help/${id}/close`).expect(409);
      expect((await people.ben.get("/api/user")).body).toMatchObject({ totalSessions: 1, rewardPoints: 45 });
    });

    it("cancels a request nobody took", async () => {
      const created = await people.chen.post("/api/live-help").send({ title: "Essay feedback", subjectId: 5 });
      expect((await people.chen.post(`/api/live-help/${created.body.id}/close`)).body.status).toBe("cancelled");
    });
  });

  it("sums up the community", async () => {
    const stats = (await request(app).get("/api/stats")).body;
    expect(stats).toMatchObject({ questions: 2, resolved: 1, members: 4 });
    expect(stats.topHelpers).toMatchObject([{ username: "ben", rewardPoints: 45 }]);
    const { onlineUsers, recentQuestions } = (await people.asha.get("/api/dashboard")).body;
    expect(onlineUsers).toHaveLength(4);
    expect(onlineUsers[0]).not.toHaveProperty("email");
    expect(recentQuestions).toHaveLength(2);
    const [latest] = (await request(app).get("/api/activities")).body;
    expect(latest).toMatchObject({ user: { username: "chen" }, description: "asked for live help with “Essay feedback”" });
  });
});

describe("the server", () => {
  it("stops password guessing", async () => {
    const app = start(new MemStorage(), 3);
    const guess = () => request(app).post("/api/login").send({ username: "asha", password: "guess" });
    for (let i = 0; i < 3; i++) expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(429);
  });

  it("answers unknown API paths and broken JSON as an API", async () => {
    const app = start(new MemStorage());
    expect((await request(app).get("/api/nothing")).body).toEqual({ message: "Not found" });
    const broken = await request(app).post("/api/login").type("json").send("{oops");
    expect(broken.status).toBe(400);
    expect(broken.body.message).toEqual(expect.any(String));
  });

  it("does not leak the details of an internal error", async () => {
    const storage = new MemStorage();
    storage.getSubjects = async () => {
      throw new Error("password=hunter2");
    };
    const response = await request(start(storage)).get("/api/subjects");
    expect(response.status).toBe(500);
    expect(response.body.message).not.toContain("hunter2");
  });
});
