import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { corsOrigin } from './lib/origins';
import cookieParser from 'cookie-parser';
import authRoutes from './modules/auth/auth.routes';
import boardRoutes from './modules/boards/boards.routes';
import columnRoutes from './modules/columns/columns.routes';
import taskRoutes from './modules/tasks/tasks.routes';
import memberRoutes from './modules/members/members.routes';
import { sendError } from './lib/http';
import rateLimit from 'express-rate-limit';
import { prisma } from './lib/prisma';
import workspaceRoutes from './modules/workspace.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import reportRoutes from './modules/reports/reports.routes';
import searchRoutes from './modules/search/search.routes';
import aiRoutes from './modules/ai/ai.routes';
import supportRoutes from './modules/support/support.routes';
import integrationRoutes from './modules/integrations/integrations.routes';
import automationRoutes from './modules/automations/automations.routes';

export const app = express();
// Behind Render's proxy, trust the first hop so express-rate-limit and secure
// cookies see the real client IP / protocol.
app.set('trust proxy', 1);
app.use(helmet());
// Origins come from CORS_ORIGIN (comma-separated, `*` wildcards allowed); see
// lib/origins.ts. The caller's origin is reflected only when it matches, and
// requests with no Origin header (curl, health checks) are allowed.
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, skip: (req) => req.path === '/health' || req.path === '/livez' }));

// Liveness: the process is up and serving HTTP. Used by Render's health check
// and the Docker HEALTHCHECK so a database outage never takes the API offline
// (an offline API is what the browser reports as "Cannot reach the FlowBoard API").
app.get('/livez', (_req, res) => {
  res.json({ data: { status: 'ok', timestamp: new Date().toISOString() } });
});

// Readiness: the API AND its database are working. Returns 503 while the
// database is unreachable, with a message the frontend can show.
app.get('/health', async (_req, res) => {
  try {
    // Quick database check
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      data: {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Health check failed - database error:', error);
    return sendError(res, 503, 'DB_ERROR', 'Database connection failed.');
  }
});

app.use('/auth', authRoutes);
app.use('/boards', boardRoutes);
app.use('/', memberRoutes);
app.use('/', columnRoutes);
app.use('/', taskRoutes);
app.use('/', workspaceRoutes);
app.use('/', notificationRoutes);
app.use('/', reportRoutes);
app.use('/', searchRoutes);
app.use('/', aiRoutes);
app.use('/', supportRoutes);
app.use('/', integrationRoutes);
app.use('/', automationRoutes);


// Catch-all error handler
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Request error:', error);

  // Check if it's a Prisma error
  if (error instanceof Error) {
    if (error.message.includes('Connection refused') || error.message.includes('getaddrinfo')) {
      return sendError(res, 503, 'DB_ERROR', 'Database connection failed. Check your database status.');
    }
    if (error.message.includes('too many connections')) {
      return sendError(res, 503, 'DB_POOL_ERROR', 'Database connection pool exhausted. Try again soon.');
    }
  }

  sendError(res, 500, 'INTERNAL_ERROR', process.env.NODE_ENV === 'production' ? 'Something went wrong.' : String(error));
});