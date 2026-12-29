import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 15000,
    });

    const EXPECTED_IDLE_CODES = new Set([
      '57P01', // admin_shutdown (Cloud SQL scale-to-zero / maintenance)
      '57P02', // crash_shutdown
      '57P03', // cannot_connect_now
      '08006', // connection_failure
      '08003', // connection_does_not_exist
      'ECONNRESET',
      'EPIPE',
      'ETIMEDOUT',
    ]);

    const EXPECTED_IDLE_MESSAGES = [
      'terminating connection due to administrator command',
      'connection terminated unexpectedly',
      'connection terminated due to connection timeout',
      'server closed the connection unexpectedly',
      'client has encountered a connection error',
      'socket hang up',
    ];

    global._postgresPool.on('error', (err) => {
      const pgErr = err as Error & { code?: string };
      const message = (pgErr?.message || '').toLowerCase();
      if (
        (pgErr?.code && EXPECTED_IDLE_CODES.has(pgErr.code)) ||
        EXPECTED_IDLE_MESSAGES.some((pattern) => message.includes(pattern))
      ) {
        // pg.Pool automatically discards the terminated idle client and reconnects on next query.
        return;
      }
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
