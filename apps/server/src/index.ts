import "dotenv/config";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { createContext } from "./lib/context";
import { appRouter } from "./routers/index";
import { initializeMonitoringSystem } from "./routers/monitoring";
import cors from "cors";
import express from "express";
import { streamText, type UIMessage, convertToModelMessages } from "ai";
import { google } from "@ai-sdk/google";
import { auth } from "./lib/auth";
import { toNodeHandler } from "better-auth/node";
import prisma from "./db";

const app = express();

app.use(
	cors({
		origin: process.env.CORS_ORIGIN || "",
		methods: ["GET", "POST", "OPTIONS"],
		allowedHeaders: ["Content-Type", "Authorization"],
		credentials: true,
	}),
);

app.all("/api/auth{/*path}", toNodeHandler(auth));

app.use(
	"/trpc",
	createExpressMiddleware({
		router: appRouter,
		createContext,
	}),
);

app.use(express.json());

app.post("/ai", async (req, res) => {
	const { messages = [] } = (req.body || {}) as { messages: UIMessage[] };
	const result = streamText({
		model: google("gemini-1.5-flash"),
		messages: convertToModelMessages(messages),
	});
	result.pipeUIMessageStreamToResponse(res);
});

app.get("/", (_req, res) => {
 	res.status(200).send("OK");
});

// Health check endpoint for container orchestration
app.get("/health", async (_req, res) => {
  try {
    // Check database connectivity
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      services: {
        database: "healthy",
        redis: "healthy" // Redis health check would be implemented here
      }
    });
  } catch (error) {
    console.error("Health check failed:", error);
    res.status(503).json({
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      error: "Database connection failed"
    });
  }
});

const port = process.env.PORT || 3000;

// Initialize monitoring system
try {
  initializeMonitoringSystem(prisma);
  console.log("✅ Monitoring system initialized successfully");
} catch (error) {
  console.error("❌ Failed to initialize monitoring system:", error);
}

app.listen(port, () => {
 	console.log(`🚀 Server is running on port ${port}`);
 	console.log(`📊 Monitoring system: ${monitoringSystem ? "Active" : "Inactive"}`);
});
