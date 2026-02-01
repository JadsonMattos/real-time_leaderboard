import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { AllExceptionsFilter } from "../src/common/filters/http-exception.filter";

describe("Leaderboard API (e2e)", () => {
  let app: INestApplication;
  let accessToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix("api");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe("Health", () => {
    it("GET /api/health returns status", () => {
      return request(app.getHttpServer())
        .get("/api/health")
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty("status");
          expect(res.body).toHaveProperty("redis");
          expect(res.body).toHaveProperty("database");
        });
    });
  });

  describe("Auth", () => {
    const email = `e2e-${Date.now()}@example.com`;
    const username = `user${Date.now()}`;
    const password = "SecurePass123!";

    it("POST /api/auth/register creates user and returns token", () => {
      return request(app.getHttpServer())
        .post("/api/auth/register")
        .send({ username, email, password })
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty("accessToken");
          expect(res.body.user).toMatchObject({ username, email });
          accessToken = res.body.accessToken;
        });
    });

    it("POST /api/auth/login returns token", () => {
      return request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email, password })
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty("accessToken");
          expect(res.body.user.email).toBe(email);
        });
    });

    it("GET /api/auth/me returns current user when authenticated", () => {
      return request(app.getHttpServer())
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.email).toBe(email);
          expect(res.body.username).toBe(username);
        });
    });
  });

  describe("Scores", () => {
    const gameId = "e2e-game";
    const score = 1500;

    it("POST /api/scores requires auth", () => {
      return request(app.getHttpServer())
        .post("/api/scores")
        .send({ gameId, score })
        .expect(401);
    });

    it("POST /api/scores submits score when authenticated", () => {
      return request(app.getHttpServer())
        .post("/api/scores")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ gameId, score })
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty("accepted");
          expect(res.body.gameId).toBe(gameId);
          expect(res.body.score).toBe(score);
        });
    });
  });

  describe("Leaderboard", () => {
    it("GET /api/leaderboard/global returns list", () => {
      return request(app.getHttpServer())
        .get("/api/leaderboard/global?limit=5")
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });

    it("GET /api/leaderboard/:gameId returns list", () => {
      return request(app.getHttpServer())
        .get("/api/leaderboard/e2e-game?limit=5")
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });
  });

  describe("Reports", () => {
    it("GET /api/reports/top-players returns list", () => {
      return request(app.getHttpServer())
        .get("/api/reports/top-players?limit=5")
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });
  });
});
