#!/usr/bin/env node

import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { invokeCapability } from '../logic/boundary/capabilities/index.js';
import { createJson1Tool } from '../logic/core/local/json1-tool.js';

/** @returns {McpServer} Server exposing only the read-only JSON1 tool. */
function createServer() {
  const server = new McpServer({ name: 'dadeto-json1', version: '1.0.0' });
  server.registerTool(
    'dadeto_canonicalize_json',
    {
      description:
        'Canonicalize valid JSON by recursively sorting object keys while preserving array order.',
      inputSchema: z
        .object({ input: z.string().describe('JSON text to canonicalize.') })
        .strict(),
      annotations: { readOnlyHint: true },
    },
    createJson1Tool(invokeCapability)
  );
  return server;
}

/** @returns {ReturnType<typeof serveStdio>} Stdio server startup. */
export function handle() {
  return serveStdio(createServer);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) handle();
