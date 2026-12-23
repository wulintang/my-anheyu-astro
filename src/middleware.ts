import { defineMiddleware } from 'astro:middleware';
import { runWithConfigScope } from './lib/anheyu';

export const onRequest = defineMiddleware((_context, next) => runWithConfigScope(() => next()));
